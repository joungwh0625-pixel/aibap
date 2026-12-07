-- 아이밥 R1 코어 스키마 — G0 기획게이트(적대 2렌즈 19건) 하드닝 반영
-- 정본 설계: docs/decisions.md (D4·D7·D11·D12) / docs/spec.html §4
-- 대상: Supabase(Postgres). 적용 순서 0001 → 0002_seed.

-- ─────────────────────────────────────────────────────────────
-- 0. 확장 · enum
-- ─────────────────────────────────────────────────────────────
create extension if not exists pgcrypto;

do $$ begin
  create type month_stage as enum ('early','mid','late','complete','toddler');
exception when duplicate_object then null; end $$;

-- ─────────────────────────────────────────────────────────────
-- 1. profiles (auth.users 1-1)  [C1: role 권한상승 차단]
-- ─────────────────────────────────────────────────────────────
create table if not exists public.profiles (
  id           uuid primary key references auth.users(id) on delete cascade,
  email        text,
  display_name text,
  role         text not null default 'user' check (role in ('user','admin')),
  created_at   timestamptz not null default now()
);
alter table public.profiles enable row level security;

-- 신규 auth.users → profiles 자동 생성
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  -- [G1-C9] 가입 닉네임(user_metadata)을 profiles.display_name에 기록(길이 제한) → profile 단일 권위
  insert into public.profiles (id, email, display_name)
  values (new.id, new.email, nullif(left(new.raw_user_meta_data->>'display_name', 20), ''))
  on conflict (id) do nothing;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- [G1-C1] admin 판정 = SECURITY DEFINER 함수로 분리(RLS 우회) → profiles 정책이 profiles를 다시
-- 조회하는 무한 재귀 차단. 모든 admin 경계가 이 함수를 사용.
create or replace function public.is_admin()
returns boolean language sql security definer stable set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'admin');
$$;
revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to anon, authenticated;

-- RLS: 본인 read/update, admin 전체 read
drop policy if exists profiles_select_own on public.profiles;
create policy profiles_select_own on public.profiles
  for select using (id = auth.uid() or public.is_admin());
drop policy if exists profiles_update_own on public.profiles;
create policy profiles_update_own on public.profiles
  for update using (id = auth.uid()) with check (id = auth.uid());

-- [C1 핵심] 컬럼 권한으로 role/email/id 변경 차단 — authenticated는 display_name만 UPDATE 가능.
revoke update on public.profiles from authenticated;
grant  update (display_name) on public.profiles to authenticated;

-- ─────────────────────────────────────────────────────────────
-- 2. children (profiles 1-N)  [D4: 활성 1명 partial UNIQUE / C6: owner WITH CHECK]
-- ─────────────────────────────────────────────────────────────
create table if not exists public.children (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references public.profiles(id) on delete cascade,
  name       text,
  birth_date date not null,
  allergies  text[] not null default '{}',   -- [C5] NOT NULL: NULL 삼값논리로 위험식품 새는 것 차단
  is_active  boolean not null default true,
  created_at timestamptz not null default now()
);
-- 활성 아이는 user당 1명
create unique index if not exists children_one_active_per_user
  on public.children(user_id) where is_active;

alter table public.children enable row level security;
drop policy if exists children_owner_all on public.children;
create policy children_owner_all on public.children
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

-- [G1-C9] 미래 생년월일 차단(프론트 검증 REST 우회 대비). CHECK는 now() 비허용 → 트리거.
create or replace function public.reject_future_birthdate()
returns trigger language plpgsql as $$
begin
  if new.birth_date > (now() at time zone 'Asia/Seoul')::date then
    raise exception '생년월일은 미래일 수 없습니다';
  end if;
  return new;
end $$;
drop trigger if exists children_birthdate_guard on public.children;
create trigger children_birthdate_guard before insert or update on public.children
  for each row execute function public.reject_future_birthdate();

-- ─────────────────────────────────────────────────────────────
-- 3. recipes (운영 큐레이션)  [C3: published read / GIN·정렬 인덱스]
-- ─────────────────────────────────────────────────────────────
create table if not exists public.recipes (
  id            uuid primary key default gen_random_uuid(),
  slug          text not null unique,
  title         text not null,
  thumbnail_url text,
  hero_url      text,
  month_stage   month_stage not null,
  category      text,
  servings      text,
  cook_minutes  int,
  difficulty    int check (difficulty between 1 and 3),
  summary       text,
  nutrition     jsonb not null default '{}',
  allergen_flags text[] not null default '{}',  -- [C5]
  is_published  boolean not null default false,
  view_count    int not null default 0,
  created_by    uuid references public.profiles(id),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index if not exists recipes_stage_created on public.recipes(month_stage, created_at desc) where is_published;
create index if not exists recipes_popular       on public.recipes(view_count desc)             where is_published;
create index if not exists recipes_allergen_gin  on public.recipes using gin (allergen_flags);

alter table public.recipes enable row level security;
drop policy if exists recipes_read_published on public.recipes;
create policy recipes_read_published on public.recipes
  for select using (is_published or public.is_admin());
drop policy if exists recipes_admin_write on public.recipes;
create policy recipes_admin_write on public.recipes
  for all using (public.is_admin()) with check (public.is_admin());

-- ─────────────────────────────────────────────────────────────
-- 4. 자식 테이블  [C3: 부모 RLS 비상속 → 각자 EXISTS(published) 명시]
-- ─────────────────────────────────────────────────────────────
create table if not exists public.recipe_ingredients (
  id         uuid primary key default gen_random_uuid(),
  recipe_id  uuid not null references public.recipes(id) on delete cascade,
  name       text not null,
  amount     text,
  -- [C9/D6] 허용 도메인 검증된 쿠팡 URL만 저장 (또는 NULL)
  coupang_url text check (coupang_url is null or coupang_url ~ '^https://(www\.)?(coupang\.com|link\.coupang\.com)/'),
  sort       int not null default 0
);
create index if not exists ingredients_recipe on public.recipe_ingredients(recipe_id);

create table if not exists public.recipe_steps (
  id        uuid primary key default gen_random_uuid(),
  recipe_id uuid not null references public.recipes(id) on delete cascade,
  step_no   int not null,
  body      text not null,
  image_url text
);
create index if not exists steps_recipe on public.recipe_steps(recipe_id);

create table if not exists public.recipe_reviews (
  id          uuid primary key default gen_random_uuid(),
  recipe_id   uuid not null references public.recipes(id) on delete cascade,
  author_type text not null default 'admin',
  rating      int check (rating between 1 and 5),
  body        text,
  created_at  timestamptz not null default now()
);
create index if not exists reviews_recipe on public.recipe_reviews(recipe_id);

-- 공통: 부모 공개 시 read, admin write
do $$
declare t text;
begin
  foreach t in array array['recipe_ingredients','recipe_steps','recipe_reviews'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists %I on public.%I', t||'_read', t);
    execute format($f$create policy %I on public.%I for select using (
        exists (select 1 from public.recipes r where r.id = recipe_id
                and (r.is_published or public.is_admin())))$f$,
        t||'_read', t);
    execute format('drop policy if exists %I on public.%I', t||'_admin_write', t);
    execute format($f$create policy %I on public.%I for all
        using (public.is_admin()) with check (public.is_admin())$f$,
        t||'_admin_write', t);
  end loop;
end $$;

-- ─────────────────────────────────────────────────────────────
-- 5. scraps (profiles 1-N)  [C6: owner WITH CHECK / folder_id R1 미사용]
-- ─────────────────────────────────────────────────────────────
create table if not exists public.scraps (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references public.profiles(id) on delete cascade,
  recipe_id  uuid not null references public.recipes(id) on delete cascade,
  folder_id  uuid,                 -- R2에서 scrap_folders (id,user_id) 복합 FK 부여
  created_at timestamptz not null default now(),
  unique (user_id, recipe_id)
);
create index if not exists scraps_user on public.scraps(user_id);

alter table public.scraps enable row level security;
drop policy if exists scraps_owner_all on public.scraps;
create policy scraps_owner_all on public.scraps
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

-- ─────────────────────────────────────────────────────────────
-- 6. 함수 · RPC
-- ─────────────────────────────────────────────────────────────
-- [C4/D12] 월령 단계 단일 권위 (Asia/Seoul 기준일)
create or replace function public.month_stage_of(p_birth date, p_ref date default (now() at time zone 'Asia/Seoul')::date)
returns month_stage language sql immutable as $$
  select case
    when m < 7  then 'early'
    when m < 10 then 'mid'
    when m < 13 then 'late'
    when m < 19 then 'complete'
    else 'toddler'
  end::month_stage
  from (select
    (extract(year from age(p_ref, p_birth))*12 + extract(month from age(p_ref, p_birth)))::int as m
  ) q;
$$;
-- 4개월 미만도 early로 클램프(case 첫 분기), 표시단에서 "이유식 시작 전" 안내.

-- [C2] 조회수: anon read-only 유지, 증가는 SECURITY DEFINER RPC로만
create or replace function public.increment_recipe_view(p_recipe_id uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  update public.recipes set view_count = view_count + 1
   where id = p_recipe_id and is_published;
end $$;
revoke all on function public.increment_recipe_view(uuid) from public;
grant execute on function public.increment_recipe_view(uuid) to anon, authenticated;

commit;
