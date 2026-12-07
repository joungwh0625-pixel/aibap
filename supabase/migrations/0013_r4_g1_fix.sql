-- R4 G1 반려 반영 — #8 meal_logs.recipe_title 길이 제한(스토리지 남용 차단)
alter table public.meal_logs drop constraint if exists ml_title_len;
alter table public.meal_logs add constraint ml_title_len
  check (recipe_title is null or char_length(recipe_title) <= 200);
