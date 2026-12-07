-- R4 다이어리 — 식사량·배변·영양제·메모 (G0 12건 triage 반영). RLS = owner + child EXISTS 기존 패턴.

-- 식사량 [#1: 기록 시점 레시피 스냅샷 — 슬롯 교체돼도 기록 불변]
create table if not exists public.meal_logs (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references public.profiles(id) on delete cascade,
  child_id     uuid not null references public.children(id) on delete cascade,
  date         date not null,
  meal_type    meal_type not null,
  eaten        text not null check (eaten in ('all','half','little','none')),
  recipe_id    uuid references public.recipes(id) on delete set null, -- 스냅샷(참조 소실 시 title 유지)
  recipe_title text,
  note         text check (note is null or char_length(note) <= 500),
  created_at   timestamptz not null default now(),
  unique (child_id, date, meal_type)
);
create index if not exists meal_logs_range on public.meal_logs(child_id, date);

-- 배변(하루 N회) [#12: at_time으로 다건 식별·행별 삭제]
create table if not exists public.poop_logs (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references public.profiles(id) on delete cascade,
  child_id   uuid not null references public.children(id) on delete cascade,
  date       date not null,
  at_time    time,
  status     text not null check (status in ('normal','loose','hard')),
  note       text check (note is null or char_length(note) <= 300),
  created_at timestamptz not null default now()
);
create index if not exists poop_logs_range on public.poop_logs(child_id, date);

-- 영양제(아이별 등록) — 삭제=비활성, 체크 존재 시 실삭제 금지 [#11]
create table if not exists public.supplements (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references public.profiles(id) on delete cascade,
  child_id   uuid not null references public.children(id) on delete cascade,
  name       text not null check (char_length(name) <= 50),
  timing     text check (timing is null or char_length(timing) <= 30),
  sort       int not null default 0,
  is_active  boolean not null default true,
  created_at timestamptz not null default now()
);
create table if not exists public.supplement_checks (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references public.profiles(id) on delete cascade,
  child_id      uuid not null references public.children(id) on delete cascade,
  supplement_id uuid not null references public.supplements(id) on delete restrict,
  date          date not null,
  created_at    timestamptz not null default now(),
  unique (supplement_id, date)
);
create index if not exists sup_checks_range on public.supplement_checks(child_id, date);

create or replace function public.supplements_guard()
returns trigger language plpgsql as $$
begin
  if exists (select 1 from public.supplement_checks c where c.supplement_id = old.id) then
    raise exception '체크 기록이 있는 영양제는 삭제할 수 없습니다. 비활성화하세요';
  end if;
  return old;
end $$;
drop trigger if exists trg_supplements_guard on public.supplements;
create trigger trg_supplements_guard before delete on public.supplements
  for each row execute function public.supplements_guard();

-- 메모(하루 1건)
create table if not exists public.day_notes (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references public.profiles(id) on delete cascade,
  child_id   uuid not null references public.children(id) on delete cascade,
  date       date not null,
  body       text not null check (char_length(body) <= 1000),
  created_at timestamptz not null default now(),
  unique (child_id, date)
);

-- RLS 일괄(owner + child 소유 EXISTS)
do $$ declare t text;
begin
  foreach t in array array['meal_logs','poop_logs','supplements','supplement_checks','day_notes'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists %I_read on public.%I', t, t);
    execute format('create policy %I_read on public.%I for select using (user_id = auth.uid())', t, t);
    execute format('drop policy if exists %I_write on public.%I', t, t);
    execute format($f$create policy %I_write on public.%I for all
      using (user_id = auth.uid())
      with check (user_id = auth.uid()
        and exists (select 1 from public.children c where c.id = child_id and c.user_id = auth.uid()))$f$, t, t);
  end loop;
end $$;

-- [#11] supplement_checks는 영양제-아이 결합까지 검사(교차 오염 차단) — 전용 정책으로 교체
drop policy if exists supplement_checks_write on public.supplement_checks;
create policy supplement_checks_write on public.supplement_checks
  for all
  using (user_id = auth.uid())
  with check (
    user_id = auth.uid()
    and exists (select 1 from public.children c where c.id = child_id and c.user_id = auth.uid())
    and exists (select 1 from public.supplements s where s.id = supplement_id and s.child_id = supplement_checks.child_id and s.user_id = auth.uid())
  );
