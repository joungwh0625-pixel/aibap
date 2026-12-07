-- 아이밥 R2 축2 — 알러지 도입 로드맵 추적. G0 적대검증 14건 triage 반영.
-- 정본: docs/roadmap-g0.md. 커리큘럼은 정적 카탈로그(src/data/allergyRoadmap.ts), DB는 상태만.
-- 원칙: owner RLS + child 소유검증. one-at-a-time = DB 부분유니크(#4). allergies 갱신은 원자적 RPC(#3).

create table if not exists public.child_food_status (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null references public.profiles(id) on delete cascade,
  child_id        uuid not null references public.children(id) on delete cascade,
  food_key        text not null,                                   -- 카탈로그 불변 ID(#12)
  status          text not null check (status in ('testing','safe','allergic')),
  test_start_date date,                                            -- testing 시작(KST date, #9)
  decided_at      timestamptz,
  note            text,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  unique (child_id, food_key)
);
-- #4 한 번에 한 재료: 아이당 testing 행 최대 1개(TOCTOU 레이스 DB 강제)
create unique index if not exists cfs_one_testing_per_child
  on public.child_food_status(child_id) where status = 'testing';
create index if not exists cfs_user_child on public.child_food_status(user_id, child_id);

alter table public.child_food_status enable row level security;
drop policy if exists cfs_read on public.child_food_status;
create policy cfs_read on public.child_food_status
  for select using (user_id = auth.uid());
drop policy if exists cfs_write on public.child_food_status;
create policy cfs_write on public.child_food_status
  for all
  using (user_id = auth.uid())
  with check (
    user_id = auth.uid()
    and exists (select 1 from public.children c where c.id = child_id and c.user_id = auth.uid())
  );

-- #3 children.allergies 원자적 add/remove(read-modify-write lost-update 차단).
-- SECURITY DEFINER → 함수 내부에서 소유 검증(auth.uid()).
create or replace function public.add_child_allergen(p_child_id uuid, p_allergen text)
returns void language plpgsql security definer set search_path = public as $$
begin
  update public.children
     set allergies = (select array(select distinct e from unnest(allergies || array[p_allergen]) e))
   where id = p_child_id and user_id = auth.uid();
end $$;

create or replace function public.remove_child_allergen(p_child_id uuid, p_allergen text)
returns void language plpgsql security definer set search_path = public as $$
begin
  update public.children
     set allergies = array_remove(allergies, p_allergen)
   where id = p_child_id and user_id = auth.uid();
end $$;

revoke all on function public.add_child_allergen(uuid, text) from public;
revoke all on function public.remove_child_allergen(uuid, text) from public;
grant execute on function public.add_child_allergen(uuid, text) to authenticated;
grant execute on function public.remove_child_allergen(uuid, text) to authenticated;

-- 파생(테이블 없음): 3일 테스트 배지 = test_start_date ≤ KST날짜 < +3 (식단표·오늘의식단 오버레이, #14 D14).
-- 충돌 배지 = 슬롯 레시피 allergen_flags ∩ children.allergies (getWeekPlan에 allergen_flags 포함, #1).
-- 미판정 testing은 stage 무관 로드맵 최상단 상시(#6·#8). D+3 후에도 status 유지 → "판정하기".
-- 비-8대 재료(오징어·조개·고구마) allergic은 자동제외 불가 — 기록·표시만(#2·#5), 판정 시트 고지.
