-- 아이밥 R1 시드 — G0 시드 검증 매트릭스(decisions.md Q4) + G1-C8(전 레시피 재료·스텝 완비)
-- 5단계 × 3+ = 15 레시피. 미공개≥1 · 알러지충돌≥2 · coupang_url 혼재.
-- ⚠️ 개발/검증용 더미 콘텐츠. 실제 레시피는 R3 운영 어드민이 공급.

insert into public.recipes (slug, title, month_stage, category, servings, cook_minutes, difficulty, summary, allergen_flags, is_published, view_count) values
  ('rice-porridge-10x',    '10배죽 쌀미음',        'early','미음','1회분',15,1,'초기 이유식의 시작, 부드러운 쌀미음','{}','t',412),
  ('pumpkin-puree',        '단호박 미음',          'early','미음','1회분',20,1,'달큰한 단호박으로 만든 초기 미음','{}','t',301),
  ('broccoli-rice-early',  '브로콜리 쌀미음',      'early','미음','1회분',20,1,'브로콜리를 곱게 갈아 넣은 미음','{}','f',12),
  ('beef-zucchini-mid',    '소고기 애호박 이유식',  'mid','진밥','2회분',30,2,'중기 대표 소고기 애호박','{}','t',980),
  ('egg-tofu-mid',         '계란 두부 무름',        'mid','반찬','2회분',25,2,'단백질 가득 계란 두부','{egg,soy}','t',640),
  ('white-fish-mid',       '대구살 채소죽',         'mid','죽','2회분',30,2,'담백한 대구살 채소죽','{fish}','t',520),
  ('chicken-veg-late',     '닭고기 채소 진밥',      'late','진밥','2회분',35,2,'후기 닭고기 채소 진밥','{}','t',733),
  ('shrimp-porridge-late', '새우 애호박죽',         'late','죽','2회분',30,2,'감칠맛 새우 애호박죽','{crustacean}','t',288),
  ('sweet-potato-late',    '고구마 두부 무름밥',    'late','진밥','2회분',25,1,'포슬포슬 고구마 두부','{soy}','f',8),
  ('bibim-rice-complete',  '아기 비빔밥',           'complete','반찬','2회분',30,2,'완료기 채소 비빔밥','{}','t',855),
  ('cream-pasta-complete', '아기 크림 파스타',      'complete','특식','2회분',30,2,'우유로 만든 순한 크림 파스타','{milk,wheat}','t',470),
  ('tofu-steak-complete',  '두부 스테이크',         'complete','반찬','3회분',25,2,'손으로 집어먹는 두부 스테이크','{soy}','t',390),
  ('kimbap-mini-toddler',  '아기 미니 김밥',        'toddler','반찬','2회분',30,2,'유아식 미니 김밥','{egg}','t',610),
  ('curry-rice-toddler',   '순한 채소 카레라이스',  'toddler','반찬','3회분',35,2,'맵지 않은 채소 카레','{wheat}','t',520),
  ('walnut-muffin-toddler','바나나 호두 머핀',      'toddler','간식','6개',40,3,'간식용 바나나 호두 머핀','{nut,egg,wheat,milk}','t',705);

-- 재료 (coupang_url = 파트너스 도메인 CHECK 통과 형식, 혼재)
insert into public.recipe_ingredients (recipe_id, name, amount, coupang_url, sort)
select r.id, i.name, i.amount, i.url, i.sort from public.recipes r join (values
  ('rice-porridge-10x','불린 쌀','20g','https://www.coupang.com/vp/products/rice',0),
  ('rice-porridge-10x','물','200ml',null,1),
  ('pumpkin-puree','단호박','30g',null,0),
  ('pumpkin-puree','물','150ml',null,1),
  ('broccoli-rice-early','브로콜리','10g',null,0),
  ('broccoli-rice-early','불린 쌀','20g','https://www.coupang.com/vp/products/rice',1),
  ('beef-zucchini-mid','다진 소고기','30g','https://link.coupang.com/a/beef',0),
  ('beef-zucchini-mid','애호박','20g',null,1),
  ('beef-zucchini-mid','불린 쌀','40g','https://www.coupang.com/vp/products/rice',2),
  ('egg-tofu-mid','계란 노른자','1개',null,0),
  ('egg-tofu-mid','두부','30g','https://www.coupang.com/vp/products/tofu',1),
  ('white-fish-mid','대구살','30g',null,0),
  ('white-fish-mid','애호박','15g',null,1),
  ('white-fish-mid','불린 쌀','40g','https://www.coupang.com/vp/products/rice',2),
  ('chicken-veg-late','닭안심','40g','https://link.coupang.com/a/chicken',0),
  ('chicken-veg-late','당근','15g',null,1),
  ('shrimp-porridge-late','새우살','20g',null,0),
  ('shrimp-porridge-late','애호박','15g',null,1),
  ('sweet-potato-late','고구마','30g',null,0),
  ('sweet-potato-late','두부','20g','https://www.coupang.com/vp/products/tofu',1),
  ('bibim-rice-complete','진밥','100g',null,0),
  ('bibim-rice-complete','시금치','20g','https://www.coupang.com/vp/products/spinach',1),
  ('cream-pasta-complete','아기 파스타면','40g','https://www.coupang.com/vp/products/pasta',0),
  ('cream-pasta-complete','아기 치즈/우유','50ml',null,1),
  ('tofu-steak-complete','두부','80g','https://www.coupang.com/vp/products/tofu',0),
  ('tofu-steak-complete','당근','10g',null,1),
  ('kimbap-mini-toddler','밥','100g',null,0),
  ('kimbap-mini-toddler','계란','1개',null,1),
  ('kimbap-mini-toddler','당근','15g',null,2),
  ('curry-rice-toddler','아기 카레','1큰술',null,0),
  ('curry-rice-toddler','감자·당근','50g',null,1),
  ('walnut-muffin-toddler','바나나','1개',null,0),
  ('walnut-muffin-toddler','호두 분태','10g','https://link.coupang.com/a/walnut',1)
) as i(slug,name,amount,url,sort) on i.slug = r.slug;

-- 조리 스텝 (전 레시피)
insert into public.recipe_steps (recipe_id, step_no, body)
select r.id, s.step_no, s.body from public.recipes r join (values
  ('rice-porridge-10x',1,'불린 쌀을 곱게 갈아준다.'),
  ('rice-porridge-10x',2,'물을 붓고 약불에서 저어가며 끓인다.'),
  ('rice-porridge-10x',3,'고운 체에 내려 미음만 담는다.'),
  ('pumpkin-puree',1,'단호박을 찐 뒤 껍질을 제거한다.'),
  ('pumpkin-puree',2,'물과 함께 곱게 갈아 데운다.'),
  ('broccoli-rice-early',1,'브로콜리 꽃 부분만 데쳐 곱게 다진다.'),
  ('broccoli-rice-early',2,'쌀미음에 섞어 한 번 더 끓인다.'),
  ('beef-zucchini-mid',1,'소고기를 삶아 곱게 다진다.'),
  ('beef-zucchini-mid',2,'애호박을 잘게 다져 함께 볶는다.'),
  ('beef-zucchini-mid',3,'불린 쌀과 물을 넣고 진밥으로 끓인다.'),
  ('egg-tofu-mid',1,'두부를 데쳐 으깬다.'),
  ('egg-tofu-mid',2,'노른자와 섞어 약불에 익힌다.'),
  ('white-fish-mid',1,'대구살을 삶아 가시를 제거하고 다진다.'),
  ('white-fish-mid',2,'채소·쌀과 함께 죽으로 끓인다.'),
  ('chicken-veg-late',1,'닭안심을 삶아 잘게 찢는다.'),
  ('chicken-veg-late',2,'당근을 다져 함께 진밥에 넣는다.'),
  ('shrimp-porridge-late',1,'새우살을 손질해 다진다.'),
  ('shrimp-porridge-late',2,'애호박·쌀과 함께 죽으로 끓인다.'),
  ('sweet-potato-late',1,'고구마를 쪄서 으깬다.'),
  ('sweet-potato-late',2,'두부·진밥과 섞는다.'),
  ('bibim-rice-complete',1,'채소를 데쳐 잘게 썬다.'),
  ('bibim-rice-complete',2,'진밥 위에 채소를 올린다.'),
  ('bibim-rice-complete',3,'참기름 한 방울 넣고 섞는다.'),
  ('cream-pasta-complete',1,'파스타면을 푹 삶는다.'),
  ('cream-pasta-complete',2,'우유·치즈로 소스를 만들어 버무린다.'),
  ('tofu-steak-complete',1,'두부 물기를 빼고 으깬다.'),
  ('tofu-steak-complete',2,'다진 채소와 반죽해 팬에 굽는다.'),
  ('kimbap-mini-toddler',1,'지단과 채소를 얇게 준비한다.'),
  ('kimbap-mini-toddler',2,'김에 밥과 속을 올려 말고 작게 썬다.'),
  ('curry-rice-toddler',1,'채소를 작게 썰어 볶는다.'),
  ('curry-rice-toddler',2,'물과 아기 카레를 넣고 끓여 밥에 올린다.'),
  ('walnut-muffin-toddler',1,'바나나를 으깨 반죽 재료와 섞는다.'),
  ('walnut-muffin-toddler',2,'틀에 담아 오븐에 굽는다.')
) as s(slug,step_no,body) on s.slug = r.slug;

-- 운영 후기(표시용)
insert into public.recipe_reviews (recipe_id, rating, body)
select r.id, v.rating, v.body from public.recipes r join (values
  ('beef-zucchini-mid',5,'아기가 정말 잘 먹었어요. 중기 필수 메뉴!'),
  ('chicken-veg-late',4,'닭고기가 부드러워 소화도 잘 됐습니다.')
) as v(slug,rating,body) on v.slug = r.slug;

-- 참고: admin 계정은 auth 가입 후 수동 승격:
--   update public.profiles set role='admin' where email='<운영자 이메일>';
commit;
