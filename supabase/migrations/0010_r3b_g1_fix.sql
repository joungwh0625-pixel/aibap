-- R3b G1 반려 반영 — #2 방문 봉인·#3 동의 서버기록·#10 문의 제약

-- #2 daily_visits: 직접 INSERT 봉인(RPC 단일 경로 — record_visit이 KST today 강제)
drop policy if exists dv_insert_member on public.daily_visits;
drop policy if exists dv_insert_anon on public.daily_visits;
revoke insert on public.daily_visits from anon, authenticated;

-- #3 가입 동의 서버 기록 — user_metadata(가입 트랜잭션)에 담겨 트리거가 profiles에 저장
alter table public.profiles add column if not exists consented_at timestamptz;
alter table public.profiles add column if not exists consent_version text;

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email, display_name, consented_at, consent_version)
  values (new.id, new.email, nullif(left(new.raw_user_meta_data->>'display_name', 20), ''),
          case when new.raw_user_meta_data->>'consent_version' is not null then now() end,
          new.raw_user_meta_data->>'consent_version')
  on conflict (id) do nothing;
  return new;
end $$;

-- #5 아이 분포(연령 stage·알러지 빈도) — G0 S3 "아이 리스트" 충족(분포 요약)
create or replace function public.admin_child_stats()
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception '권한이 없습니다'; end if;
  return jsonb_build_object(
    'by_stage', (select coalesce(jsonb_agg(t), '[]'::jsonb) from (
      select public.month_stage_of(birth_date)::text stage, count(*) n
      from public.children group by 1 order by 2 desc) t),
    'top_allergies', (select coalesce(jsonb_agg(t), '[]'::jsonb) from (
      select a.key, count(*) n from public.children c, unnest(c.allergies) a(key)
      group by a.key order by n desc limit 6) t)
  );
end $$;
revoke all on function public.admin_child_stats() from public;
grant execute on function public.admin_child_stats() to authenticated;

-- #10 문의 입력 제약(서버측)
alter table public.inquiries drop constraint if exists inq_len;
alter table public.inquiries add constraint inq_len
  check (char_length(title) <= 200 and char_length(body) <= 5000);
