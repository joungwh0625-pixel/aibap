-- 0027: recipes.category 텍스트 ↔ category_id 자동 동기 [C안 재편 G1 P2]
-- admin_save_recipe v3가 FK만 쓰고 텍스트를 안 써 갈라지던 결함 — 트리거로 전 쓰기 경로 커버.
-- (ToppingGuide의 category:'큐브' 조회·어드민 목록·이모지 폴백이 텍스트 의존)

create or replace function public.sync_recipe_category_text()
returns trigger language plpgsql as $$
begin
  if new.category_id is not null then
    select name into new.category from public.categories where id = new.category_id;
  end if;
  return new;
end $$;

drop trigger if exists trg_recipe_category_text on public.recipes;
create trigger trg_recipe_category_text
  before insert or update of category_id on public.recipes
  for each row execute function public.sync_recipe_category_text();

-- 1차 개명 시 소속 레시피 텍스트 일괄 추종
create or replace function public.sync_recipes_on_category_rename()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.name is distinct from old.name then
    update public.recipes set category = new.name where category_id = new.id;
  end if;
  return new;
end $$;

drop trigger if exists trg_category_rename_sync on public.categories;
create trigger trg_category_rename_sync
  after update of name on public.categories
  for each row execute function public.sync_recipes_on_category_rename();
