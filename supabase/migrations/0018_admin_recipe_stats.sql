-- 대시보드 드릴다운 (위스키 GH 7/17) — 레시피별 스크랩·식단담김 전체 통계
create or replace function public.admin_recipe_stats()
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception '권한이 없습니다'; end if;
  return (select coalesce(jsonb_agg(r), '[]'::jsonb) from (
    select rc.id, rc.title, rc.is_published,
           (select count(*) from public.scraps s where s.recipe_id = rc.id) as scraps,
           (select count(*) from public.meal_plan_items m where m.recipe_id = rc.id) as plans
    from public.recipes rc
    order by rc.created_at desc) r);
end $$;
revoke all on function public.admin_recipe_stats() from public;
grant execute on function public.admin_recipe_stats() to authenticated;

-- TOP5에 id 포함(행 클릭 → 레시피 편집 딥링크)
create or replace function public.admin_top_recipes()
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception '권한이 없습니다'; end if;
  return jsonb_build_object(
    'scrapped', (select coalesce(jsonb_agg(r), '[]'::jsonb) from (
      select rc.id, rc.title, count(*) n from public.scraps s join public.recipes rc on rc.id = s.recipe_id
      group by rc.id, rc.title order by n desc limit 5) r),
    'planned', (select coalesce(jsonb_agg(r), '[]'::jsonb) from (
      select rc.id, rc.title, count(*) n from public.meal_plan_items m join public.recipes rc on rc.id = m.recipe_id
      group by rc.id, rc.title order by n desc limit 5) r)
  );
end $$;
