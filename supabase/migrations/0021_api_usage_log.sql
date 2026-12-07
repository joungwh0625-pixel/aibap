-- 0021: AI API 사용량 일자별 트래킹 (위스키 GH 7/17 — 이미지 생성비 가시화)
-- 모든 생성/QC 호출이 gen-thumbs.cjs를 지나므로 스크립트 자체 기록이 정본에 근사. 구글 청구서가 최종 정본.
create table if not exists public.api_usage_log (
  day          date not null,
  kind         text not null check (kind in ('image-gen', 'image-qc', 'text')),
  model        text not null,
  calls        int not null default 0,
  est_cost_krw numeric(10, 2) not null default 0,
  updated_at   timestamptz not null default now(),
  primary key (day, kind, model)
);
alter table public.api_usage_log enable row level security;
drop policy if exists api_usage_admin on public.api_usage_log;
create policy api_usage_admin on public.api_usage_log for all
  using (public.is_admin()) with check (public.is_admin());

-- 원자 증분(스크립트가 런 종료 시 합산 flush). day=KST 기준(current_date는 UTC라 자정 경계 틀어짐)
create or replace function public.admin_log_api_usage(p_kind text, p_model text, p_calls int, p_cost numeric)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception '권한이 없습니다'; end if;
  if p_calls is null or p_calls <= 0 then raise exception '호출 수가 잘못됐습니다'; end if;
  insert into public.api_usage_log (day, kind, model, calls, est_cost_krw)
  values ((now() at time zone 'Asia/Seoul')::date, p_kind, p_model, p_calls, coalesce(p_cost, 0))
  on conflict (day, kind, model) do update set
    calls = api_usage_log.calls + excluded.calls,
    est_cost_krw = api_usage_log.est_cost_krw + excluded.est_cost_krw,
    updated_at = now();
end $$;
revoke all on function public.admin_log_api_usage(text, text, int, numeric) from public;
grant execute on function public.admin_log_api_usage(text, text, int, numeric) to authenticated;
