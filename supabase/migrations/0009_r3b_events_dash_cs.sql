-- R3b S2(이벤트)·S3(방문지표·리스트)·S5(공지)·S6(FAQ·1:1문의). G0 triage #2·#5·#8·#9·#12·#15 반영.

-- ── S2 이벤트 페이지 ──
create table if not exists public.events (
  id             uuid primary key default gen_random_uuid(),
  slug           text not null unique,
  title          text not null,
  hero_image_url text,
  blocks         jsonb not null default '[]',   -- [{type:'image',url}|{type:'text',body}] — type 화이트리스트(#15)
  starts_at      timestamptz,
  ends_at        timestamptz,
  is_published   boolean not null default false,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);
alter table public.events enable row level security;
drop policy if exists events_read on public.events;
create policy events_read on public.events
  for select using (is_published or public.is_admin()); -- 기간외는 화면에서 "종료된 이벤트" 렌더(#15 — 배너 데싱크 흡수)
drop policy if exists events_admin_write on public.events;
create policy events_admin_write on public.events
  for all using (public.is_admin()) with check (public.is_admin());

-- blocks 검증: type 화이트리스트 + image url은 https(자사 Storage 권장) [#15]
create or replace function public.events_guard()
returns trigger language plpgsql as $$
declare b jsonb;
begin
  for b in select * from jsonb_array_elements(coalesce(new.blocks, '[]'::jsonb)) loop
    if b->>'type' not in ('image', 'text') then
      raise exception '허용되지 않는 블록 타입: %', b->>'type';
    end if;
    if b->>'type' = 'image' and (b->>'url' is null or b->>'url' !~ '^https://') then
      raise exception '이미지 블록은 https URL이 필요합니다';
    end if;
  end loop;
  return new;
end $$;
drop trigger if exists trg_events_guard on public.events;
create trigger trg_events_guard before insert or update on public.events
  for each row execute function public.events_guard();

-- ── S3 방문 지표(daily_visits) [#2·#12: KST 자정 경계·회원/anon 분리 부분유니크·insert 전용] ──
create table if not exists public.daily_visits (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid references public.profiles(id) on delete cascade,
  anon_id    text,
  visited_on date not null,
  created_at timestamptz not null default now(),
  check (user_id is not null or anon_id is not null)
);
create unique index if not exists dv_user_day on public.daily_visits(user_id, visited_on) where user_id is not null;
create unique index if not exists dv_anon_day on public.daily_visits(anon_id, visited_on) where user_id is null;
alter table public.daily_visits enable row level security;
drop policy if exists dv_insert_member on public.daily_visits;
create policy dv_insert_member on public.daily_visits
  for insert to authenticated with check (user_id = auth.uid());
drop policy if exists dv_insert_anon on public.daily_visits;
create policy dv_insert_anon on public.daily_visits
  for insert to anon with check (user_id is null and anon_id is not null and length(anon_id) between 8 and 64);
-- select 정책 없음(집계는 admin RPC로만) — 방문기록 비공개

-- 기록 = RPC(on conflict do nothing) — 중복 방문이 에러 없이 무시됨(콘솔 409 노이즈 제거)
create or replace function public.record_visit(p_anon text default null)
returns void language plpgsql security definer set search_path = public as $$
declare today date := (now() at time zone 'Asia/Seoul')::date;
begin
  if auth.uid() is not null then
    insert into public.daily_visits (user_id, visited_on) values (auth.uid(), today)
    on conflict (user_id, visited_on) where user_id is not null do nothing;
  elsif p_anon is not null and length(p_anon) between 8 and 64 then
    insert into public.daily_visits (anon_id, visited_on) values (p_anon, today)
    on conflict (anon_id, visited_on) where user_id is null do nothing;
  end if;
end $$;
revoke all on function public.record_visit(text) from public;
grant execute on function public.record_visit(text) to anon, authenticated;

-- DAU/WAU/MAU 집계 [#2: distinct coalesce(회원 전환 이중카운트 완화·anon 오염은 참고치]
create or replace function public.admin_visit_stats()
returns jsonb language plpgsql security definer set search_path = public as $$
declare today date := (now() at time zone 'Asia/Seoul')::date;
begin
  if not public.is_admin() then raise exception '권한이 없습니다'; end if;
  return jsonb_build_object(
    'dau', (select count(distinct coalesce(user_id::text, anon_id)) from public.daily_visits where visited_on = today),
    'wau', (select count(distinct coalesce(user_id::text, anon_id)) from public.daily_visits where visited_on > today - 7),
    'mau', (select count(distinct coalesce(user_id::text, anon_id)) from public.daily_visits where visited_on > today - 30),
    'dau_members', (select count(distinct user_id) from public.daily_visits where visited_on = today and user_id is not null),
    'trend', (select coalesce(jsonb_agg(t order by d), '[]'::jsonb) from (
      select visited_on d, jsonb_build_object('date', visited_on, 'n', count(distinct coalesce(user_id::text, anon_id))) t
      from public.daily_visits where visited_on > today - 14 group by visited_on) s)
  );
end $$;
revoke all on function public.admin_visit_stats() from public;
grant execute on function public.admin_visit_stats() to authenticated;

-- 회원 리스트(페이지네이션 시그니처 고정 #5, 이메일 전체표시=위스키 확정, 아이는 개수만)
create or replace function public.admin_list_members(p_limit int default 20, p_offset int default 0)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception '권한이 없습니다'; end if;
  return jsonb_build_object(
    'total', (select count(*) from public.profiles),
    'rows', (select coalesce(jsonb_agg(r), '[]'::jsonb) from (
      select p.id, p.display_name, u.email, p.created_at,
             (select count(*) from public.children c where c.user_id = p.id) as child_count,
             (select count(*) from public.scraps s where s.user_id = p.id) as scrap_count,
             (select max(visited_on) from public.daily_visits v where v.user_id = p.id) as last_visit
      from public.profiles p
      left join auth.users u on u.id = p.id
      order by p.created_at desc
      limit p_limit offset p_offset) r)
  );
end $$;
revoke all on function public.admin_list_members(int, int) from public;
grant execute on function public.admin_list_members(int, int) to authenticated;

-- 콘텐츠 TOP(스크랩·식단 담김)
create or replace function public.admin_top_recipes()
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception '권한이 없습니다'; end if;
  return jsonb_build_object(
    'scrapped', (select coalesce(jsonb_agg(r), '[]'::jsonb) from (
      select rc.title, count(*) n from public.scraps s join public.recipes rc on rc.id = s.recipe_id
      group by rc.title order by n desc limit 5) r),
    'planned', (select coalesce(jsonb_agg(r), '[]'::jsonb) from (
      select rc.title, count(*) n from public.meal_plan_items m join public.recipes rc on rc.id = m.recipe_id
      group by rc.title order by n desc limit 5) r)
  );
end $$;
revoke all on function public.admin_top_recipes() from public;
grant execute on function public.admin_top_recipes() to authenticated;

-- ── S5 공지 ──
create table if not exists public.notices (
  id           uuid primary key default gen_random_uuid(),
  title        text not null,
  body         text not null,
  is_pinned    boolean not null default false,
  published_at timestamptz,
  created_at   timestamptz not null default now()
);
alter table public.notices enable row level security;
drop policy if exists notices_read on public.notices;
create policy notices_read on public.notices
  for select using (published_at is not null and published_at <= now() or public.is_admin());
drop policy if exists notices_admin_write on public.notices;
create policy notices_admin_write on public.notices
  for all using (public.is_admin()) with check (public.is_admin());

-- ── S6 고객센터: FAQ + 1:1 문의 ──
create table if not exists public.faqs (
  id         uuid primary key default gen_random_uuid(),
  question   text not null,
  answer     text not null,
  sort       int not null default 0,
  is_active  boolean not null default true,
  created_at timestamptz not null default now()
);
alter table public.faqs enable row level security;
drop policy if exists faqs_read on public.faqs;
create policy faqs_read on public.faqs for select using (is_active or public.is_admin());
drop policy if exists faqs_admin_write on public.faqs;
create policy faqs_admin_write on public.faqs
  for all using (public.is_admin()) with check (public.is_admin());

create table if not exists public.inquiries (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.profiles(id) on delete cascade,
  title       text not null,
  body        text not null,
  answer      text,
  answered_at timestamptz,
  read_at     timestamptz,          -- 유저 답변 열람(#8 미열람 뱃지)
  created_at  timestamptz not null default now()
);
alter table public.inquiries enable row level security;
drop policy if exists inq_owner_select on public.inquiries;
create policy inq_owner_select on public.inquiries
  for select using (user_id = auth.uid() or public.is_admin());
drop policy if exists inq_owner_insert on public.inquiries;
create policy inq_owner_insert on public.inquiries
  for insert to authenticated with check (user_id = auth.uid() and answer is null and answered_at is null);
drop policy if exists inq_owner_read_mark on public.inquiries;
create policy inq_owner_read_mark on public.inquiries
  for update using (user_id = auth.uid() or public.is_admin())
  with check (user_id = auth.uid() or public.is_admin());
-- 유저 update는 read_at 마킹 용도(컬럼 제한은 GRANT로)
revoke update on public.inquiries from authenticated;
grant update (read_at) on public.inquiries to authenticated;
-- 어드민 답변은 RPC로(컬럼 GRANT 우회하지 않도록 SECURITY DEFINER)
create or replace function public.admin_answer_inquiry(p_id uuid, p_answer text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception '권한이 없습니다'; end if;
  update public.inquiries set answer = p_answer, answered_at = now(), read_at = null where id = p_id;
end $$;
revoke all on function public.admin_answer_inquiry(uuid, text) from public;
grant execute on function public.admin_answer_inquiry(uuid, text) to authenticated;
