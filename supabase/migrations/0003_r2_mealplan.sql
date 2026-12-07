-- 아이밥 R2 식단표 스키마 — G0 적대검토(기술+기획 18건) 반영
-- 정본: docs/decisions.md R2. 슬롯=1레시피(교체형, 다중/sort 폐기 — 기획 P9).
-- 원칙: owner RLS + child 소유검증 + 공개레시피 검증(codex 상).

do $$ begin
  create type meal_type as enum ('breakfast','lunch','dinner');
exception when duplicate_object then null; end $$;

-- (아이, 날짜, 끼니) 슬롯당 레시피 1개. 담기=upsert로 교체.
create table if not exists public.meal_plan_items (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references public.profiles(id) on delete cascade,
  child_id   uuid not null references public.children(id) on delete cascade,
  date       date not null,
  meal_type  meal_type not null,
  recipe_id  uuid not null references public.recipes(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (user_id, child_id, date, meal_type)          -- 슬롯당 1개(교체형)
);
create index if not exists mpi_user_child_date on public.meal_plan_items(user_id, child_id, date);

alter table public.meal_plan_items enable row level security;

-- owner + child 소유 + 공개레시피만 담기 [codex 상]. USING/ WITH CHECK 각각(DELETE는 USING).
drop policy if exists mpi_read on public.meal_plan_items;
create policy mpi_read on public.meal_plan_items
  for select using (user_id = auth.uid());
drop policy if exists mpi_write on public.meal_plan_items;
create policy mpi_write on public.meal_plan_items
  for all
  using (user_id = auth.uid())
  with check (
    user_id = auth.uid()
    and exists (select 1 from public.children c where c.id = child_id and c.user_id = auth.uid())
    and exists (select 1 from public.recipes r where r.id = recipe_id and r.is_published)
  );

commit;

-- 장보기: 주간 meal_plan_items → recipes → recipe_ingredients 파생 집계(테이블 없음).
--   재료명별 취합, 수량 = 등장 횟수(N회=N인분 근사, 기획 P8). coupang_url = 재료명당 대표 URL(있으면),
--   없으면 '직접 검색' 처리(기획 P4). CTA = 재료별 개별 링크(팝업1개), "일괄" 철회(기획 P3·codex 중).
--   제휴고지는 쿠팡링크와 분리불가 공통 컴포넌트로 강제 + E2E 단언(codex 상).
-- 미공개/삭제 레시피가 식단에 있으면: 표시엔 "삭제된 레시피" 플레이스홀더, 장보기선 제외+경고(codex 중).
-- 주경계 = KST 월요일 시작 [week_start, week_start+7) 서버·클라 공통(codex 중).
-- 월간뷰·다자녀식단·수량정규합산 = 후속.
