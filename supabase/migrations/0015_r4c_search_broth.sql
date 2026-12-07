-- R4c (위스키 GH 7/17) — ①육수류 영양 시드(채수 미계산 해소) ②인기 검색어 자동 집계(하드코딩 대체)

-- ① 육수류(수기 근사 — 검수 라벨). 채수/육수는 저열량 수성.
insert into public.nutrition_foods (name, aliases, per100g, source) values
  ('채수',     '{야채육수,채소육수,다시마육수,멸치육수,국물}', '{"kcal":4,"carb":0.8,"protein":0.2,"fat":0}', '국가표준식품성분표 기반 수기(검수 필요)'),
  ('사골육수', '{소고기육수,고기육수}',                        '{"kcal":22,"carb":0.3,"protein":2.5,"fat":1.2}', '국가표준식품성분표 기반 수기(검수 필요)')
on conflict (name) do nothing;

-- ② 검색 로그 — 인기 검색어 = 최근 7일 집계(개인 식별 없음: term만 저장)
create table if not exists public.search_logs (
  id         uuid primary key default gen_random_uuid(),
  term       text not null check (char_length(term) between 1 and 40),
  created_at timestamptz not null default now()
);
create index if not exists search_logs_time on public.search_logs(created_at);
alter table public.search_logs enable row level security;
-- 직접 insert/select 봉인 — RPC 단일 경로(스팸·조작 최소화, daily_visits 패턴)
revoke all on public.search_logs from anon, authenticated;

create or replace function public.record_search(p_term text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if p_term is null or char_length(trim(p_term)) not between 1 and 40 then return; end if;
  insert into public.search_logs (term) values (trim(p_term));
end $$;
revoke all on function public.record_search(text) from public;
grant execute on function public.record_search(text) to anon, authenticated;

-- 인기 검색어: 최근 7일 상위 N(2회 이상만 — 오타 단발 제외)
create or replace function public.popular_search_terms(p_limit int default 5)
returns jsonb language sql security definer set search_path = public stable as $$
  select coalesce(jsonb_agg(t.term), '[]'::jsonb) from (
    select term, count(*) n from public.search_logs
    where created_at > now() - interval '7 days'
    group by term having count(*) >= 2
    order by n desc, max(created_at) desc
    limit p_limit
  ) t
$$;
revoke all on function public.popular_search_terms(int) from public;
grant execute on function public.popular_search_terms(int) to anon, authenticated;
