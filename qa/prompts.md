# 이미지 생성 작업 지시서 (6건 · 2026-07-18)

**에이전트 지시**: 아래 각 섹션의 프롬프트로 이미지를 1장씩 생성해 `qa/ingest-inbox/`에 저장하라.
- 파일명은 반드시 섹션 제목의 slug 그대로: `<slug>.png` (예: `beef-rice-porridge.png`)
- 정사각형(1:1), 사진 위 텍스트·워터마크 금지, 프롬프트 문구를 수정하지 말 것
- 전부 저장하면 완료 보고만. 업로드·검수는 별도 파이프라인이 한다.

**사람(위스키) 다음 단계**: ① **별도 대화의 Antigravity 에이전트**에게 qa/qc-prompts.md로 적대 QC 지시 ② `node scripts/gen-thumbs.cjs --ingest qa/ingest-inbox` → 판정 통과분 자동 업로드.

## oatmeal-porridge-base — 오트밀죽 베이스

```
Professional overhead food photography for a Korean baby-food recipe app.
Dish: "오트밀죽 베이스" — frozen baby-food cubes — small uniform cubes in or beside a silicone freezing tray, or a cube placed on top of plain porridge (topping-style baby food).
Made ONLY with these ingredients: 오트밀(압착귀리), 물. There is NO rice and NO porridge base in this dish — do not add any.
Cooking steps that define the final appearance:
1. 오트밀을 믹서에 곱게 갈아 가루로 만듭니다.
2. 오트밀 양의 10배 물 비율(10배죽)로 물 300ml에 풀어 시작하고, 적응하면 물을 줄여 되기를 올립니다.
3. 냄비에서 저어 가며 끓이다가 끓어오르면 약한 불로 줄여 5분간 푹 익힙니다.
4. 체에 한 번 걸러 매끈한 농도로 맞춥니다.
5. 한 번에 2~3일치를 만들어 한 끼 분량씩 나눈 뒤 냉장은 1~2일, 그 이상은 냉동 보관합니다.
6. 먹일 때 데운 베이스 죽 위에 토핑 큐브를 얹어 줍니다.
Texture/size guide for this age stage: completely smooth and thin — this stage eats silky purees only.
Served in a small mint-pastel ceramic baby bowl sitting on a warm cream linen cloth, a tiny beige silicone baby spoon beside the bowl.
Soft natural window light from the left, gentle shadows, minimalist clean styling, realistic, appetizing, high resolution.
Strict top-down 90 degree camera angle, square composition, the bowl centered.
No text, no watermark, no hands, no people, no metal chopsticks, no adult tableware.
```

## apple-cube — 사과 큐브

```
Professional overhead food photography for a Korean baby-food recipe app.
Dish: "사과 큐브" — frozen baby-food cubes — small uniform cubes in or beside a silicone freezing tray, or a cube placed on top of plain porridge (topping-style baby food).
Made ONLY with these ingredients: 사과, 물. There is NO rice and NO porridge base in this dish — do not add any.
Cooking steps that define the final appearance:
1. 사과는 껍질을 벗기고 씨와 심을 제거한 뒤 얇게 썹니다.
2. 김이 오른 찜기에서 완전히 무를 때까지 8~10분간 푹 찝니다.
3. 찐 사과를 숟가락 뒷면으로 곱게 으깨 초기 질감으로 만듭니다.
4. 큐브 틀(15~30ml)에 한 칸씩 담아 냉동합니다.
5. 냉동 보관은 1~2주 이내로 하고, 먹일 때 중탕이나 전자레인지로 해동한 뒤 온도를 꼭 확인합니다.
6. 베이스 죽에 1큐브를 얹어 먹이고, 새 재료는 하루 1큐브부터 시작해 3일간 반응을 관찰합니다.
Texture/size guide for this age stage: completely smooth and thin — this stage eats silky purees only.
Served in a small mint-pastel ceramic baby bowl sitting on a warm cream linen cloth, a tiny beige silicone baby spoon beside the bowl.
Soft natural window light from the left, gentle shadows, minimalist clean styling, realistic, appetizing, high resolution.
Strict top-down 90 degree camera angle, square composition, the bowl centered.
No text, no watermark, no hands, no people, no metal chopsticks, no adult tableware.
```

## beef-cube — 소고기 큐브

```
Professional overhead food photography for a Korean baby-food recipe app.
Dish: "소고기 큐브" — frozen baby-food cubes — small uniform cubes in or beside a silicone freezing tray, or a cube placed on top of plain porridge (topping-style baby food).
Made ONLY with these ingredients: 소고기(우둔살 또는 안심), 물. There is NO rice and NO porridge base in this dish — do not add any.
Cooking steps that define the final appearance:
1. 소고기는 기름기와 힘줄을 떼어 내고 찬물에 15분 정도 담가 핏물을 뺍니다.
2. 냄비에 물과 함께 넣어 속까지 완전히 익도록 15~20분간 푹 삶습니다.
3. 삶은 고기를 삶은 물 조금과 함께 믹서에 곱게 갈거나 칼로 곱게 다져 초기 질감으로 만듭니다.
4. 큐브 틀(15~30ml)에 한 칸씩 눌러 담아 냉동합니다.
5. 냉동 보관은 1~2주 이내로 하고, 먹일 때 중탕이나 전자레인지로 해동한 뒤 온도를 꼭 확인합니다.
6. 베이스 죽에 1큐브를 얹어 먹이고, 새 재료는 하루 1큐브부터 시작해 3일간 반응을 관찰합니다.
Texture/size guide for this age stage: completely smooth and thin — this stage eats silky purees only.
Served in a small mint-pastel ceramic baby bowl sitting on a warm cream linen cloth, a tiny beige silicone baby spoon beside the bowl.
Soft natural window light from the left, gentle shadows, minimalist clean styling, realistic, appetizing, high resolution.
Strict top-down 90 degree camera angle, square composition, the bowl centered.
No text, no watermark, no hands, no people, no metal chopsticks, no adult tableware.
```

## chicken-cube — 닭고기 큐브

```
Professional overhead food photography for a Korean baby-food recipe app.
Dish: "닭고기 큐브" — frozen baby-food cubes — small uniform cubes in or beside a silicone freezing tray, or a cube placed on top of plain porridge (topping-style baby food).
Made ONLY with these ingredients: 닭안심, 물. There is NO rice and NO porridge base in this dish — do not add any.
Cooking steps that define the final appearance:
1. 닭안심은 힘줄과 막을 제거하고 흐르는 물에 깨끗이 씻습니다.
2. 냄비에 물과 함께 넣어 속까지 완전히 익도록 12~15분간 푹 삶습니다.
3. 삶은 닭고기를 삶은 물 조금과 함께 믹서에 곱게 갈거나 결대로 찢어 곱게 다집니다.
4. 큐브 틀(15~30ml)에 한 칸씩 눌러 담아 냉동합니다.
5. 냉동 보관은 1~2주 이내로 하고, 먹일 때 중탕이나 전자레인지로 해동한 뒤 온도를 꼭 확인합니다.
6. 베이스 죽에 1큐브를 얹어 먹이고, 새 재료는 하루 1큐브부터 시작해 3일간 반응을 관찰합니다.
Texture/size guide for this age stage: completely smooth and thin — this stage eats silky purees only.
Served in a small mint-pastel ceramic baby bowl sitting on a warm cream linen cloth, a tiny beige silicone baby spoon beside the bowl.
Soft natural window light from the left, gentle shadows, minimalist clean styling, realistic, appetizing, high resolution.
Strict top-down 90 degree camera angle, square composition, the bowl centered.
No text, no watermark, no hands, no people, no metal chopsticks, no adult tableware.
```

## sweet-pumpkin-cube — 단호박 큐브

```
Professional overhead food photography for a Korean baby-food recipe app.
Dish: "단호박 큐브" — frozen baby-food cubes — small uniform cubes in or beside a silicone freezing tray, or a cube placed on top of plain porridge (topping-style baby food).
Made ONLY with these ingredients: 단호박, 물. There is NO rice and NO porridge base in this dish — do not add any.
Cooking steps that define the final appearance:
1. 단호박은 씨와 속을 긁어 내고 껍질을 벗겨 적당한 크기로 썹니다.
2. 김이 오른 찜기에서 완전히 무를 때까지 12~15분간 푹 찝니다.
3. 찐 단호박을 뜨거울 때 숟가락이나 매셔로 곱게 으깨 초기 질감으로 만듭니다.
4. 큐브 틀(15~30ml)에 한 칸씩 눌러 담아 냉동합니다.
5. 냉동 보관은 1~2주 이내로 하고, 먹일 때 중탕이나 전자레인지로 해동한 뒤 온도를 꼭 확인합니다.
6. 베이스 죽에 1큐브를 얹어 먹이고, 새 재료는 하루 1큐브부터 시작해 3일간 반응을 관찰합니다.
Texture/size guide for this age stage: completely smooth and thin — this stage eats silky purees only.
Served in a small mint-pastel ceramic baby bowl sitting on a warm cream linen cloth, a tiny beige silicone baby spoon beside the bowl.
Soft natural window light from the left, gentle shadows, minimalist clean styling, realistic, appetizing, high resolution.
Strict top-down 90 degree camera angle, square composition, the bowl centered.
No text, no watermark, no hands, no people, no metal chopsticks, no adult tableware.
```

## banana-cube — 바나나 큐브

```
Professional overhead food photography for a Korean baby-food recipe app.
Dish: "바나나 큐브" — frozen baby-food cubes — small uniform cubes in or beside a silicone freezing tray, or a cube placed on top of plain porridge (topping-style baby food).
Made ONLY with these ingredients: 바나나(잘 익은 것), 끓여 식힌 물. There is NO rice and NO porridge base in this dish — do not add any.
Cooking steps that define the final appearance:
1. 바나나는 껍질을 벗기고 양 끝의 단단한 부분을 잘라 낸 뒤 갈변된 부분이 있으면 제거합니다.
2. 숟가락 뒷면이나 매셔로 곱게 으깨고, 되직하면 끓여 식힌 물을 조금 섞어 부드럽게 만듭니다.
3. 큐브 틀(15~30ml)에 한 칸씩 담아 바로 냉동합니다. 냉동 중 표면이 살짝 갈변할 수 있는데 자연스러운 현상이므로 품질에는 문제가 없습니다.
4. 냉동 보관은 1~2주 이내로 하고, 먹일 때 중탕이나 전자레인지로 해동한 뒤 온도를 꼭 확인합니다.
5. 베이스 죽에 1큐브를 얹어 먹이고, 새 재료는 하루 1큐브부터 시작해 3일간 반응을 관찰합니다.
Texture/size guide for this age stage: completely smooth and thin — this stage eats silky purees only.
Served in a small mint-pastel ceramic baby bowl sitting on a warm cream linen cloth, a tiny beige silicone baby spoon beside the bowl.
Soft natural window light from the left, gentle shadows, minimalist clean styling, realistic, appetizing, high resolution.
Strict top-down 90 degree camera angle, square composition, the bowl centered.
No text, no watermark, no hands, no people, no metal chopsticks, no adult tableware.
```
