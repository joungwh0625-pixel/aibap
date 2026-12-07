-- 0025: 초기 식단표 생성 파라미터 [토핑 생성기, topping-plan-g0 #7]
-- child당 1행(최신 생성만 유지) — NEW 뱃지·일괄 삭제·재생성의 파생 근거
create table if not exists public.meal_plan_gen (
  child_id   uuid primary key references public.children(id) on delete cascade,
  user_id    uuid not null references public.profiles(id) on delete cascade,
  start_date date not null,
  food_keys  text[] not null,             -- 선택된 로드맵 food_key(순서 보존). 첫 항목이 activeTest 잔여였는지는 start_date로 파생
  created_at timestamptz not null default now()
);
alter table public.meal_plan_gen enable row level security;
drop policy if exists mpg_owner on public.meal_plan_gen;
create policy mpg_owner on public.meal_plan_gen for all
  using (user_id = auth.uid()) with check (user_id = auth.uid()
    and exists (select 1 from public.children c where c.id = child_id and c.user_id = auth.uid()));
