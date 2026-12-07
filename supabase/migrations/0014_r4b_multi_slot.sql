-- R4b — 멀티 레시피 슬롯(D29) + 영양 낱개 무게(D30). 위스키 GH: 큐브 조합 한 끼 여러 레시피.

-- D29: 슬롯당 1개(교체형) 유니크 → (끼니, 레시피) 유니크로 교체. 기존 행(끼니당 1개)은 자연 호환.
alter table public.meal_plan_items
  drop constraint if exists meal_plan_items_user_id_child_id_date_meal_type_key;
create unique index if not exists mpi_meal_recipe
  on public.meal_plan_items(user_id, child_id, date, meal_type, recipe_id);

-- 끼니당 레시피 상한(폭주 방지) — 트리거로 8개 제한
-- [G0 #4] ON CONFLICT로 skip될 중복 행(동일 slot+recipe)은 통과 — copyWeek/autoFill 전체 롤백 방지.
--         errcode 23514(check_violation)로 클라이언트가 메시지 문자열 아닌 코드로 판별.
create or replace function public.mpi_slot_cap()
returns trigger language plpgsql as $$
begin
  if exists (select 1 from public.meal_plan_items
      where child_id = new.child_id and date = new.date and meal_type = new.meal_type and recipe_id = new.recipe_id) then
    return new; -- conflict로 skip될 행
  end if;
  if (select count(*) from public.meal_plan_items
      where child_id = new.child_id and date = new.date and meal_type = new.meal_type) >= 8 then
    raise exception '한 끼에는 레시피를 8개까지 담을 수 있어요' using errcode = '23514';
  end if;
  return new;
end $$;
drop trigger if exists trg_mpi_slot_cap on public.meal_plan_items;
create trigger trg_mpi_slot_cap before insert on public.meal_plan_items
  for each row execute function public.mpi_slot_cap();

-- D30: 낱개 무게(장·개 등) — "1/2장" 환산용
alter table public.nutrition_foods add column if not exists unit_grams jsonb not null default '{}';
update public.nutrition_foods set unit_grams = '{"장":18}' where name = '아기치즈';
update public.nutrition_foods set unit_grams = '{"개":50,"알":50}' where name = '달걀';
update public.nutrition_foods set unit_grams = '{"장":2}'  where name = '김';
update public.nutrition_foods set unit_grams = '{"모":300}' where name = '두부';
