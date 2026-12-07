-- 아이밥 R3 어드민 — 카테고리 1·2차·배너·추천핀·원자 저장 RPC. G0 적대검증 12건 반영.
-- 정본: docs/admin-g0.md (D17~D22 + triage).

-- ── D17 카테고리 (셀프참조 1테이블, 2단 제한) ──
create table if not exists public.categories (
  id         uuid primary key default gen_random_uuid(),
  parent_id  uuid references public.categories(id),
  name       text not null,
  emoji      text,
  sort       int not null default 0,
  is_active  boolean not null default true,
  created_at timestamptz not null default now(),
  unique (parent_id, name)
);
create index if not exists categories_parent on public.categories(parent_id, sort);
-- 1차(parent NULL)는 unique(parent_id,name)가 안 잡음(NULL≠NULL) → 부분 유니크로 멱등 보장
create unique index if not exists categories_root_name on public.categories(name) where parent_id is null;

-- 2단 제한 + 자기참조 + 자식보유 재부모화 거부 [#2]
create or replace function public.categories_guard()
returns trigger language plpgsql as $$
begin
  if new.parent_id is not null then
    if new.parent_id = new.id then
      raise exception '카테고리는 자기 자신을 부모로 둘 수 없습니다';
    end if;
    if (select parent_id from public.categories where id = new.parent_id) is not null then
      raise exception '2단(1차→2차)까지만 허용됩니다';
    end if;
    if exists (select 1 from public.categories c where c.parent_id = new.id) then
      raise exception '하위 카테고리가 있는 행은 2차로 강등할 수 없습니다';
    end if;
  end if;
  return new;
end $$;
drop trigger if exists trg_categories_guard on public.categories;
create trigger trg_categories_guard before insert or update on public.categories
  for each row execute function public.categories_guard();

alter table public.categories enable row level security;
drop policy if exists categories_read on public.categories;
create policy categories_read on public.categories
  for select using (is_active or public.is_admin());
drop policy if exists categories_admin_write on public.categories;
create policy categories_admin_write on public.categories
  for all using (public.is_admin()) with check (public.is_admin());

-- ── recipes FK + 추천핀 [D17/D19] ──
alter table public.recipes add column if not exists category_id uuid references public.categories(id) on delete restrict;
alter table public.recipes add column if not exists main_ingredient_id uuid references public.categories(id) on delete restrict;
alter table public.recipes add column if not exists featured_at timestamptz;

-- main_ingredient 계층 검증 + category text 동기화 [#8·#6]
create or replace function public.recipes_category_guard()
returns trigger language plpgsql as $$
declare v_parent uuid; v_name text;
begin
  if new.main_ingredient_id is not null then
    select parent_id into v_parent from public.categories where id = new.main_ingredient_id;
    if v_parent is null then
      raise exception '메인 재료는 2차 카테고리여야 합니다';
    end if;
    if new.category_id is not null and v_parent <> new.category_id then
      raise exception '메인 재료(2차)는 선택한 1차 카테고리 소속이어야 합니다';
    end if;
  end if;
  if new.category_id is not null then
    select name into v_name from public.categories where id = new.category_id;
    if v_name is not null then new.category := v_name; end if;  -- text 동기화(드리프트 차단)
  end if;
  return new;
end $$;
drop trigger if exists trg_recipes_category_guard on public.recipes;
create trigger trg_recipes_category_guard before insert or update on public.recipes
  for each row execute function public.recipes_category_guard();

-- ── D18 배너 ──
create table if not exists public.banners (
  id         uuid primary key default gen_random_uuid(),
  title      text not null,
  subtitle   text,
  link_path  text not null default '/explore',
  sort       int not null default 0,
  is_active  boolean not null default true,
  starts_at  timestamptz,
  ends_at    timestamptz,
  created_at timestamptz not null default now()
);
alter table public.banners enable row level security;
drop policy if exists banners_read on public.banners;
create policy banners_read on public.banners
  for select using (
    (is_active and (starts_at is null or now() >= starts_at) and (ends_at is null or now() < ends_at))
    or public.is_admin()
  );  -- NULL=무기한 [#11], 어드민은 예약/비활성도 [#5]
drop policy if exists banners_admin_write on public.banners;
create policy banners_admin_write on public.banners
  for all using (public.is_admin()) with check (public.is_admin());

-- ── #1 원자 저장 RPC: recipe+ingredients+steps 단일 트랜잭션 ──
create or replace function public.admin_save_recipe(p jsonb)
returns uuid language plpgsql security definer set search_path = public as $$
declare rid uuid; ing jsonb; st jsonb; i int := 0;
begin
  if not public.is_admin() then raise exception '권한이 없습니다'; end if;
  rid := coalesce((p->>'id')::uuid, gen_random_uuid());
  insert into public.recipes (id, slug, title, thumbnail_url, month_stage, category_id, main_ingredient_id,
    servings, cook_minutes, difficulty, summary, nutrition, allergen_flags, is_published, created_by)
  values (rid, p->>'slug', p->>'title', nullif(p->>'thumbnail_url',''), (p->>'month_stage')::month_stage,
    nullif(p->>'category_id','')::uuid, nullif(p->>'main_ingredient_id','')::uuid,
    nullif(p->>'servings',''), nullif(p->>'cook_minutes','')::int, nullif(p->>'difficulty','')::int,
    nullif(p->>'summary',''), coalesce(p->'nutrition','{}'::jsonb),
    coalesce((select array_agg(x) from jsonb_array_elements_text(p->'allergen_flags') x), '{}'),
    coalesce((p->>'is_published')::boolean, false), auth.uid())
  on conflict (id) do update set
    slug = excluded.slug, title = excluded.title, thumbnail_url = excluded.thumbnail_url,
    month_stage = excluded.month_stage, category_id = excluded.category_id,
    main_ingredient_id = excluded.main_ingredient_id, servings = excluded.servings,
    cook_minutes = excluded.cook_minutes, difficulty = excluded.difficulty, summary = excluded.summary,
    nutrition = excluded.nutrition, allergen_flags = excluded.allergen_flags,
    is_published = excluded.is_published, updated_at = now();
  delete from public.recipe_ingredients where recipe_id = rid;
  for ing in select * from jsonb_array_elements(coalesce(p->'ingredients','[]'::jsonb)) loop
    insert into public.recipe_ingredients (recipe_id, name, amount, coupang_url, sort)
    values (rid, ing->>'name', nullif(ing->>'amount',''), nullif(ing->>'coupang_url',''), i);
    i := i + 1;
  end loop;
  i := 1;
  delete from public.recipe_steps where recipe_id = rid;
  for st in select * from jsonb_array_elements(coalesce(p->'steps','[]'::jsonb)) loop
    insert into public.recipe_steps (recipe_id, step_no, body) values (rid, i, st->>'body');
    i := i + 1;
  end loop;
  return rid;
end $$;
revoke all on function public.admin_save_recipe(jsonb) from public;
grant execute on function public.admin_save_recipe(jsonb) to authenticated;

-- ── #4 대시보드 카운트 RPC (owner RLS 우회, admin 전용) ──
create or replace function public.admin_stats()
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception '권한이 없습니다'; end if;
  return jsonb_build_object(
    'recipes_total', (select count(*) from public.recipes),
    'recipes_published', (select count(*) from public.recipes where is_published),
    'members', (select count(*) from public.profiles),
    'children', (select count(*) from public.children),
    'scraps', (select count(*) from public.scraps),
    'meal_slots', (select count(*) from public.meal_plan_items)
  );
end $$;
revoke all on function public.admin_stats() from public;
grant execute on function public.admin_stats() to authenticated;

-- ── 시드: 1차(유형) + 2차(메인 재료) + 기존 레시피 매핑 [#7] ──
insert into public.categories (name, emoji, sort) values
  ('미음·죽', '🍚', 0), ('진밥', '🥣', 1), ('반찬', '🥕', 2), ('간식', '🍠', 3), ('특식', '🐟', 4)
on conflict do nothing;

with p as (select id, name from public.categories where parent_id is null)
insert into public.categories (parent_id, name, sort)
select p.id, v.name, v.sort from p
join (values
  ('미음·죽','곡류',0),('미음·죽','채소',1),('미음·죽','생선',2),('미음·죽','해산물',3),
  ('진밥','소고기',0),('진밥','닭고기',1),('진밥','채소',2),('진밥','고구마·감자',3),
  ('반찬','계란',0),('반찬','두부·콩',1),('반찬','채소',2),('반찬','고기',3),
  ('간식','과일',0),('간식','견과',1),('간식','유제품',2),
  ('특식','생선',0),('특식','면·파스타',1)
) as v(pname, name, sort) on v.pname = p.name
on conflict do nothing;

-- 기존 recipes.category(text) → 1차 FK 매핑 ('미음'/'죽' → '미음·죽' [#7])
update public.recipes r set category_id = c.id
from public.categories c
where c.parent_id is null and r.category_id is null
  and c.name = case r.category when '미음' then '미음·죽' when '죽' then '미음·죽' else r.category end;

-- 시드 레시피 메인 재료(2차) 베스트에포트 매핑
update public.recipes r set main_ingredient_id = s.id from (
  select c2.id, c2.name, c1.name as pname from public.categories c2
  join public.categories c1 on c1.id = c2.parent_id
) s
where r.main_ingredient_id is null and s.pname = (select name from public.categories where id = r.category_id)
  and ((r.slug in ('rice-porridge-10x','broccoli-rice-early') and s.name = '곡류')
    or (r.slug in ('pumpkin-puree') and s.name = '채소')
    or (r.slug in ('white-fish-mid') and s.name = '생선')
    or (r.slug in ('shrimp-porridge-late') and s.name = '해산물')
    or (r.slug in ('beef-zucchini-mid') and s.name = '소고기')
    or (r.slug in ('chicken-veg-late') and s.name = '닭고기')
    or (r.slug in ('sweet-potato-late') and s.name = '고구마·감자')
    or (r.slug in ('egg-tofu-mid') and s.name = '계란')
    or (r.slug in ('tofu-steak-complete') and s.name = '두부·콩')
    or (r.slug in ('bibim-rice-complete','curry-rice-toddler','kimbap-mini-toddler') and s.name = '채소')
    or (r.slug in ('walnut-muffin-toddler') and s.name = '견과')
    or (r.slug in ('cream-pasta-complete') and s.name = '면·파스타'));

-- 배너 시드(기존 하드코딩 캐러셀 대체, 최초 1회만)
insert into public.banners (title, link_path, sort)
select v.* from (values
  ('우리 아이 레시피, 매주 새롭게', '/explore', 0),
  ('이번 달 이유식 재료 기획전 🛒', '/explore', 1),
  ('알러지 도입 로드맵으로 새 재료 안전하게', '/roadmap', 2)
) as v(title, link_path, sort)
where not exists (select 1 from public.banners);
