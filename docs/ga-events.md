# GA4 맞춤 이벤트 (2026-12-07)

측정 ID 는 `VITE_GA_ID`. 보내는 곳은 `src/lib/ga.ts` 의 `track()` 하나다. 운영자 화면(`/admin`)에서는 페이지 조회도 이벤트도 보내지 않는다.
개인을 알아볼 수 있는 값(이메일, 아이 이름·생일, 키·몸무게)은 넣지 않는다.

| 이벤트 | 뜻 | 보내는 때 | 값 | 넣은 곳 |
|---|---|---|---|---|
| `view_item` | 레시피를 봄 | 레시피 내용을 불러왔을 때 | item_id(주소 이름), item_name, item_category(월령 단계) | `screens/RecipeDetail.tsx` |
| `search` | 검색함 | 검색어를 넣어 검색을 돌릴 때 | search_term(60자까지) | `screens/Search.tsx` |
| `login_prompt` | 로그인해야 쓰는 기능을 눌러 로그인 화면으로 감 | 로그인 안 한 사람이 저장·식단표 담기를 누를 때 | reason(scrap, meal_plan) | `screens/RecipeDetail.tsx` |
| `sign_up` | 가입함 | 가입이 받아들여졌을 때(메일 확인 대기 포함) | method(email) | `lib/authStore.ts` |
| `login` | 로그인함 | 로그인에 성공했을 때 | method(email) | `lib/authStore.ts` |
| `child_profile_complete` | 아이 정보를 등록함 | 온보딩에서 저장했을 때 | mode(first, add), allergy_count | `screens/Onboarding.tsx` |
| `add_to_wishlist` | 레시피를 저장함 | 새로 저장됐을 때(해제는 세지 않음) | item_id, logged_in | `lib/scrapStore.ts` |
| `add_to_meal_plan` | 식단표에 담음 | 사람이 담아서 새로 들어갔을 때(자동 채우기와 이미 담긴 것은 세지 않음) | item_id(레시피 id), meal_type | `lib/mealPlan.ts` |
| `coupang_click` | 재료 구매·검색 링크를 누름 | 레시피와 장보기 화면의 링크를 누를 때 | item_name, link_type(partner, search), placement(recipe, shopping), recipe | `screens/RecipeDetail.tsx`, `screens/Shopping.tsx` |
| `tool_calculate` | 계산기 결과를 봄 | 결과가 처음 나왔을 때 한 번 | tool_name(growth_percentile, baby_food_stage), from_profile | `screens/tools/*.tsx` |
| `allergy_test_start` | 알러지 3일 테스트를 시작함 | 시작이 저장됐을 때 | food_key | `lib/roadmapStore.ts` |

퍼널로 읽는 순서: 방문 → `view_item` → `login_prompt` → `sign_up` → `child_profile_complete` → `add_to_wishlist` / `add_to_meal_plan`. 수익 쪽은 `coupang_click`.

## 확인
`node qa/ga-events-check.cjs` (먼저 `npm run build && npx vite preview --port 4397`). 구글로 가는 요청과 Supabase 쓰기를 막고, 화면에서 이벤트가 나가는지 본다.
로그인해야 나가는 이벤트(sign_up, login, child_profile_complete, add_to_wishlist, add_to_meal_plan, allergy_test_start)는 이 스크립트가 돌리지 않는다. 운영 DB 에 시험 계정을 만들지 않기 위해서다.
