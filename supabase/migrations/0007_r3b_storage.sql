-- R3b S1 — 이미지 스토리지. G0 triage #4(스텝이미지 원자 왕복)·#6(서버측 강제·SVG 제외)·#13(경로 규약).
-- 경로 규약: images/{recipes|banners|events}/{id}/{ts}.{ext}

-- 버킷(공개 읽기·5MB·이미지만, SVG 제외 [#6])
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('images', 'images', true, 5242880, array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set public = true, file_size_limit = 5242880,
  allowed_mime_types = array['image/jpeg','image/png','image/webp'];

-- 쓰기 3종 전부 admin만 [#6]
drop policy if exists img_admin_insert on storage.objects;
create policy img_admin_insert on storage.objects
  for insert to authenticated with check (bucket_id = 'images' and public.is_admin());
drop policy if exists img_admin_update on storage.objects;
create policy img_admin_update on storage.objects
  for update to authenticated using (bucket_id = 'images' and public.is_admin());
drop policy if exists img_admin_delete on storage.objects;
create policy img_admin_delete on storage.objects
  for delete to authenticated using (bucket_id = 'images' and public.is_admin());

-- 배너 이미지 [#10 — 이미지 있으면 이미지 배너(2:1 모바일 기준·데스크 cover 크롭), 없으면 문구 배너]
alter table public.banners add column if not exists image_url text;

-- admin_save_recipe v2 — 스텝 image_url 원자 왕복 [#4]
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
    insert into public.recipe_steps (recipe_id, step_no, body, image_url)
    values (rid, i, st->>'body', nullif(st->>'image_url',''));  -- [#4] 이미지 소실 차단
    i := i + 1;
  end loop;
  return rid;
end $$;
