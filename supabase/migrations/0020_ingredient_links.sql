-- 0020: 재료 쿠팡링크 중앙 관리 (위스키 GH 7/17 — 레시피별 개별 세팅 고통 해소)
-- 규칙: 레시피 재료의 빈 URL은 항상 마스터(ingredient_links)를 따른다(개별 해제 없음, 다른 URL 오버라이드는 가능) [G0 #1]
-- 해제(p_url='')는 마스터만 삭제 — 기존 레시피 행 URL은 유지(비파괴) [G0 #6]

create table if not exists public.ingredient_links (
  name        text primary key,
  coupang_url text not null check (coupang_url ~ '^https://(www\.)?(coupang\.com|link\.coupang\.com)/'),
  updated_at  timestamptz not null default now()
);
alter table public.ingredient_links enable row level security;
drop policy if exists ingredient_links_admin on public.ingredient_links;
create policy ingredient_links_admin on public.ingredient_links for all
  using (public.is_admin()) with check (public.is_admin());

-- 목록: recipe_ingredients trim 집계 FULL JOIN 마스터 — 사용수 0(고아) 마스터도 노출 [G0 #2·#4·#8]
-- linked_recipes = 해당 재료의 "모든 행"이 링크된 레시피 수(레시피 내 중복 행 중 하나만 빈 경우 미연결 취급) [G1 #2]
create or replace function public.admin_ingredient_list()
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception '권한이 없습니다'; end if;
  return coalesce((
    with rws as (
      select trim(name) as name, recipe_id, coupang_url
      from public.recipe_ingredients
      where trim(name) <> ''
    ), per_recipe as (
      select name, recipe_id, bool_and(coupang_url is not null) as full_linked
      from rws group by name, recipe_id
    ), agg as (
      select name,
             count(*)::int as recipe_count,
             (count(*) filter (where full_linked))::int as linked_recipes
      from per_recipe group by name
    )
    select jsonb_agg(row_to_json(t)) from (
      select coalesce(agg.name, il.name) as name,
             coalesce(agg.recipe_count, 0) as recipe_count,
             coalesce(agg.linked_recipes, 0) as linked_recipes,
             il.coupang_url as master_url,
             coalesce((select jsonb_agg(distinct r.coupang_url) from rws r
                       where r.name = coalesce(agg.name, il.name) and r.coupang_url is not null), '[]'::jsonb) as urls
      from agg full join public.ingredient_links il on il.name = agg.name
    ) t
  ), '[]'::jsonb);
end $$;
revoke all on function public.admin_ingredient_list() from public;
grant execute on function public.admin_ingredient_list() to authenticated;

-- 저장: 마스터 upsert + 해당 재료명(trim 일치) 전 행 일괄 적용. 반환=적용 행 수. p_url=''는 마스터만 삭제.
create or replace function public.admin_set_ingredient_url(p_name text, p_url text)
returns int language plpgsql security definer set search_path = public as $$
declare nm text := trim(coalesce(p_name, '')); u text := trim(coalesce(p_url, '')); n int; -- p_url도 trim [G1 #8]
begin
  if not public.is_admin() then raise exception '권한이 없습니다'; end if;
  if nm = '' then raise exception '재료명이 비어 있습니다'; end if;
  if u = '' then
    delete from public.ingredient_links where name = nm;
    return 0; -- 기존 행 유지(비파괴 해제) [G0 #6]
  end if;
  insert into public.ingredient_links (name, coupang_url) values (nm, u)
    on conflict (name) do update set coupang_url = excluded.coupang_url, updated_at = now();
  update public.recipe_ingredients set coupang_url = u where trim(name) = nm;
  get diagnostics n = row_count;
  return n;
end $$;
revoke all on function public.admin_set_ingredient_url(text, text) from public;
grant execute on function public.admin_set_ingredient_url(text, text) to authenticated;

-- admin_save_recipe v3 — 0007 v2 전문 베이스(스텝 image_url 왕복 유지 [G0 #7]) + 재료명 trim + 빈 URL 마스터 자동 적용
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
    values (rid, trim(ing->>'name'), nullif(ing->>'amount',''),
      coalesce(nullif(ing->>'coupang_url',''),
        (select l.coupang_url from public.ingredient_links l where l.name = trim(ing->>'name'))), -- 마스터 자동 적용 [G0 #1]
      i);
    i := i + 1;
  end loop;
  i := 1;
  delete from public.recipe_steps where recipe_id = rid;
  for st in select * from jsonb_array_elements(coalesce(p->'steps','[]'::jsonb)) loop
    insert into public.recipe_steps (recipe_id, step_no, body, image_url)
    values (rid, i, st->>'body', nullif(st->>'image_url',''));  -- [#4] 이미지 소실 차단
    i := i + 1;
  end loop;
  return rid;
end $$;
