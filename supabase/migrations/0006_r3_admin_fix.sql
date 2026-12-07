-- R3 G1 반려 반영 — DB 정합 강화 (#4·#9)
-- #4a: recipes.category_id는 반드시 1차(root). #4b: 소속 레시피 있는 1차의 2차 강등 거부. #9: 카테고리 해제 시 text 스냅샷도 비움.

create or replace function public.recipes_category_guard()
returns trigger language plpgsql as $$
declare v_parent uuid; v_name text; v_cat_parent uuid;
begin
  if new.category_id is not null then
    select parent_id, name into v_cat_parent, v_name from public.categories where id = new.category_id;
    if v_cat_parent is not null then
      raise exception '1차 카테고리만 지정할 수 있습니다';   -- [#4a]
    end if;
    if v_name is not null then new.category := v_name; end if;
  else
    new.category := null;                                      -- [#9] 해제 시 스냅샷 드리프트 차단
  end if;
  if new.main_ingredient_id is not null then
    select parent_id into v_parent from public.categories where id = new.main_ingredient_id;
    if v_parent is null then
      raise exception '메인 재료는 2차 카테고리여야 합니다';
    end if;
    if new.category_id is not null and v_parent <> new.category_id then
      raise exception '메인 재료(2차)는 선택한 1차 카테고리 소속이어야 합니다';
    end if;
  end if;
  return new;
end $$;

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
    -- [#4b] 1차→2차 강등 시 이 카테고리를 1차로 쓰는 레시피가 있으면 거부(탐색에서 증발 방지)
    if tg_op = 'UPDATE' and old.parent_id is null
       and exists (select 1 from public.recipes r where r.category_id = new.id) then
      raise exception '이 카테고리를 1차로 쓰는 레시피가 있어 2차로 바꿀 수 없습니다';
    end if;
  end if;
  return new;
end $$;
