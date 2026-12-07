-- R4-3 영양 자동계산 [D26] — 이유식 대표 재료 영양 카탈로그(100g당).
-- ⚠️ 시드 값 = 국가표준식품성분표 공표값 기반 수기 근사 — source 라벨로 명시, 위스키 검수 게이트.
--    본 적재는 공공DB(식약처 식품영양성분DB) CSV 임포트로 대체 예정. 계산 결과는 항상 "근사" 라벨.

create table if not exists public.nutrition_foods (
  id         uuid primary key default gen_random_uuid(),
  name       text not null unique,
  aliases    text[] not null default '{}',
  per100g    jsonb not null,               -- {kcal, carb, protein, fat}
  source     text not null,
  is_active  boolean not null default true,
  created_at timestamptz not null default now()
);
alter table public.nutrition_foods enable row level security;
drop policy if exists nf_read on public.nutrition_foods;
create policy nf_read on public.nutrition_foods for select using (true);
drop policy if exists nf_admin_write on public.nutrition_foods;
create policy nf_admin_write on public.nutrition_foods
  for all using (public.is_admin()) with check (public.is_admin());

insert into public.nutrition_foods (name, aliases, per100g, source) values
  ('쌀밥',     '{밥,진밥,무른밥}',            '{"kcal":130,"carb":28.1,"protein":2.5,"fat":0.3}', '국가표준식품성분표 기반 수기(검수 필요)'),
  ('쌀',       '{백미,불린 쌀,쌀가루}',        '{"kcal":357,"carb":79.5,"protein":6.4,"fat":0.4}', '국가표준식품성분표 기반 수기(검수 필요)'),
  ('찹쌀',     '{}',                          '{"kcal":359,"carb":81.9,"protein":7.4,"fat":0.4}', '국가표준식품성분표 기반 수기(검수 필요)'),
  ('오트밀',   '{귀리}',                      '{"kcal":382,"carb":64.9,"protein":13.2,"fat":8.2}', '국가표준식품성분표 기반 수기(검수 필요)'),
  ('보리',     '{}',                          '{"kcal":343,"carb":75.1,"protein":10.3,"fat":1.8}', '국가표준식품성분표 기반 수기(검수 필요)'),
  ('소고기',   '{다진 소고기,소고기 안심,우둔살,소고기 다짐육}', '{"kcal":148,"carb":0.2,"protein":21.0,"fat":6.5}', '국가표준식품성분표 기반 수기(검수 필요)'),
  ('닭고기',   '{닭안심,닭가슴살,닭 안심}',    '{"kcal":106,"carb":0,"protein":23.3,"fat":0.9}', '국가표준식품성분표 기반 수기(검수 필요)'),
  ('돼지고기', '{돼지 살코기,돼지고기 안심}',  '{"kcal":143,"carb":0.2,"protein":21.1,"fat":5.9}', '국가표준식품성분표 기반 수기(검수 필요)'),
  ('달걀',     '{계란,노른자,흰자,계란물}',    '{"kcal":143,"carb":1.1,"protein":12.4,"fat":9.5}', '국가표준식품성분표 기반 수기(검수 필요)'),
  ('두부',     '{연두부,순두부}',              '{"kcal":79,"carb":2.3,"protein":8.0,"fat":4.6}', '국가표준식품성분표 기반 수기(검수 필요)'),
  ('대구',     '{대구살,흰살생선,가자미,조기}', '{"kcal":80,"carb":0,"protein":17.5,"fat":0.7}', '국가표준식품성분표 기반 수기(검수 필요)'),
  ('연어',     '{}',                          '{"kcal":146,"carb":0,"protein":20.6,"fat":6.6}', '국가표준식품성분표 기반 수기(검수 필요)'),
  ('새우',     '{새우살}',                    '{"kcal":93,"carb":0.9,"protein":18.9,"fat":1.4}', '국가표준식품성분표 기반 수기(검수 필요)'),
  ('애호박',   '{호박}',                      '{"kcal":22,"carb":4.5,"protein":1.3,"fat":0.2}', '국가표준식품성분표 기반 수기(검수 필요)'),
  ('브로콜리', '{}',                          '{"kcal":32,"carb":6.2,"protein":3.1,"fat":0.2}', '국가표준식품성분표 기반 수기(검수 필요)'),
  ('당근',     '{}',                          '{"kcal":37,"carb":8.5,"protein":1.0,"fat":0.2}', '국가표준식품성분표 기반 수기(검수 필요)'),
  ('단호박',   '{}',                          '{"kcal":66,"carb":15.7,"protein":1.5,"fat":0.2}', '국가표준식품성분표 기반 수기(검수 필요)'),
  ('고구마',   '{}',                          '{"kcal":128,"carb":30.4,"protein":1.1,"fat":0.2}', '국가표준식품성분표 기반 수기(검수 필요)'),
  ('감자',     '{}',                          '{"kcal":66,"carb":14.9,"protein":2.0,"fat":0.0}', '국가표준식품성분표 기반 수기(검수 필요)'),
  ('양배추',   '{}',                          '{"kcal":33,"carb":7.5,"protein":1.4,"fat":0.1}', '국가표준식품성분표 기반 수기(검수 필요)'),
  ('시금치',   '{}',                          '{"kcal":29,"carb":4.2,"protein":3.1,"fat":0.5}', '국가표준식품성분표 기반 수기(검수 필요)'),
  ('청경채',   '{}',                          '{"kcal":13,"carb":2.2,"protein":1.5,"fat":0.2}', '국가표준식품성분표 기반 수기(검수 필요)'),
  ('무',       '{}',                          '{"kcal":18,"carb":4.2,"protein":0.7,"fat":0.1}', '국가표준식품성분표 기반 수기(검수 필요)'),
  ('양파',     '{}',                          '{"kcal":37,"carb":8.9,"protein":1.0,"fat":0.1}', '국가표준식품성분표 기반 수기(검수 필요)'),
  ('사과',     '{}',                          '{"kcal":53,"carb":14.4,"protein":0.2,"fat":0.1}', '국가표준식품성분표 기반 수기(검수 필요)'),
  ('배',       '{}',                          '{"kcal":46,"carb":12.4,"protein":0.3,"fat":0.1}', '국가표준식품성분표 기반 수기(검수 필요)'),
  ('바나나',   '{}',                          '{"kcal":84,"carb":21.9,"protein":1.1,"fat":0.2}', '국가표준식품성분표 기반 수기(검수 필요)'),
  ('딸기',     '{}',                          '{"kcal":34,"carb":8.0,"protein":0.8,"fat":0.2}', '국가표준식품성분표 기반 수기(검수 필요)'),
  ('토마토',   '{방울토마토}',                '{"kcal":19,"carb":4.0,"protein":1.0,"fat":0.2}', '국가표준식품성분표 기반 수기(검수 필요)'),
  ('복숭아',   '{}',                          '{"kcal":49,"carb":12.5,"protein":0.9,"fat":0.1}', '국가표준식품성분표 기반 수기(검수 필요)'),
  ('아기치즈', '{치즈,아기 치즈}',            '{"kcal":270,"carb":4.0,"protein":18.0,"fat":20.0}', '국가표준식품성분표 기반 수기(검수 필요)'),
  ('요거트',   '{플레인 요거트,요구르트}',    '{"kcal":62,"carb":4.9,"protein":3.4,"fat":3.2}', '국가표준식품성분표 기반 수기(검수 필요)'),
  ('우유',     '{}',                          '{"kcal":65,"carb":4.7,"protein":3.1,"fat":3.7}', '국가표준식품성분표 기반 수기(검수 필요)'),
  ('밀가루',   '{중력분}',                    '{"kcal":361,"carb":75.8,"protein":10.4,"fat":1.2}', '국가표준식품성분표 기반 수기(검수 필요)'),
  ('땅콩버터', '{}',                          '{"kcal":611,"carb":18.4,"protein":25.6,"fat":50.4}', '국가표준식품성분표 기반 수기(검수 필요)'),
  ('김',       '{조미되지 않은 김}',          '{"kcal":163,"carb":40.5,"protein":38.6,"fat":1.6}', '국가표준식품성분표 기반 수기(검수 필요)'),
  ('미역',     '{}',                          '{"kcal":52,"carb":9.9,"protein":2.3,"fat":0.6}', '국가표준식품성분표 기반 수기(검수 필요)'),
  ('무염버터', '{버터}',                      '{"kcal":761,"carb":0.2,"protein":0.6,"fat":84.1}', '국가표준식품성분표 기반 수기(검수 필요)'),
  ('참기름',   '{들기름}',                    '{"kcal":920,"carb":0,"protein":0,"fat":99.9}', '국가표준식품성분표 기반 수기(검수 필요)'),
  ('브로콜리 새싹', '{}',                     '{"kcal":35,"carb":6.5,"protein":3.5,"fat":0.4}', '국가표준식품성분표 기반 수기(검수 필요)')
on conflict (name) do nothing;
