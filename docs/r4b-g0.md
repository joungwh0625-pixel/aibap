# R4b G0 — 다이어리 탭 분리 + 멀티 레시피 슬롯 + 영양 파서 확장 (2026-07-16, 위스키 GH)

위스키 GH(어린이집 식단표 레퍼런스): ①하루기록·영양제를 **다이어리 탭으로 분리**(식단표=식단만, 월 그리드도 다이어리로) ②**한 끼에 여러 레시피**(초/중/후기 큐브 조합) ③영양 파서가 1/2장·ml을 못 잡음.

## 결정

**D28 다이어리 탭** (`/diary`, 하단탭 5개 유지: 홈·탐색·식단표·**다이어리**·MY — 스크랩은 MY 메뉴로)
- 구성: 주 칩 내비(식단표와 동일 패턴) + **주↔월 토글(다이어리로 이사)** + 끼니별 식사량 기록(슬롯 레시피명 read-only 표시+4버튼) + 하루기록 카드(배변·영양제·메모) + 월뷰(그리드+월 요약, MonthView 이사).
- 식단표에서 제거: 식사량 버튼·하루기록 카드·주월토글·'기록만' 링크 — **순수 계획 화면**.
- 재사용: DiaryCard·MonthView·diaryStore 그대로, 게이트(로그인+아이) 동일.

**D29 멀티 레시피 슬롯** (0014)
- unique (user,child,date,meal_type) **제거** → (user,child,date,meal_type,recipe_id)로 교체(같은 끼니 같은 레시피만 중복 방지). 기존 데이터는 그대로 유효(1개짜리 슬롯).
- `WeekPlan = Record<slotKey, SlotRecipe[]>`. setSlot→**addToSlot**(insert, conflict 무시), removeSlot(recipe별), autoFill=빈 끼니에 1개(기존 로직 유지), copyWeek=행 단위 그대로.
- UI: 슬롯 카드 = 레시피 행 리스트(각 X·충돌배지 행별) + "+ 레시피 추가". AddSheet 담기=추가(시트 닫힘 유지).
- 오늘의식단: 여러 개면 "첫 레시피 외 N". 다이어리 식사량 스냅샷 title도 "A 외 N".
- getPlanDots: 행 수 아닌 **distinct meal_type** 수(끼니 채움 도트 의미 유지).
- 장보기: 행 단위 집계 그대로(자연 호환).

**D30 영양 파서 확장**
- `150ml` → **1ml≈1g(물 기준) 근사 환산** 포함, 매칭 표기에 "(ml≈g)" 명시. (채수·육수 등 수성 재료가 지배적 — 기름류 오차는 근사 라벨 범위.)
- `1/2장`·`2개` → 분수/개수 × **unit_grams**(nutrition_foods 신규 jsonb: {"장":18,"개":50}) 환산. 등록 없는 단위는 기존대로 실패 목록.
- 시드 보강: 아기치즈 장=18 · 달걀 개=50 · 김 장=2 등 주요 낱개 무게.

## 파급(회귀 대상)
MealPlan·TodayMeals·AddSheet·AddToMealSheet·autoFill·copyWeek·Shopping·MonthView dots·기존 E2E 5종(슬롯 1개·교체형 가정 전면 수정).

## G0 적대검증 triage (10건 → 반영, #3은 배포 규칙化)
- **★1** 충돌배지 첫 레시피만 → `slotConflictsAll`(union) — TodayMeals·다이어리 계획명 위험색. E2E 단언.
- **★2** getWeekPlan 무정렬 → `.order(created_at).order(id)` — "A 외 N"의 A 고정.
- **★3** 유니크 drop 배포 순서 — **현재 미배포 dev 단독이라 무해**. R5 배포 절차 규칙: "파괴적 마이그레이션은 2단계(추가→코드 전환→drop)". 잔존 제약 0 실증 완료.
- **#4** cap 트리거 conflict-skip 행 통과 + errcode 23514 판별(문자열 금지) + copyWeek -1(에러)≠0(원본없음) 알럿 분기.
- **#5** autoFill DB 원자보장 약화 → 실행 직전 fresh 재조회(완전 원자 아님 명시).
- **#6** 장보기 "N회분 필요" 거짓 → "N개 레시피에 사용 · 레시피당 …" 정직화.
- **#7** copyWeek 병합 의미 → 기존 계획 있으면 confirm("위에 더해져요").
- **#8** 스냅샷 "A 외 N" 은닉 → 저장=전체 조인 "A·B·C"(200자 컷), 표시만 축약.
- **#9** phantom/재탭 → 낙관 중복검사+시트 **유지형**(연속 담기)+담김 비활성 표시.
- **#10** '1/0' Infinity 가드·'줌' 제외·E2E 전면 갱신(다이어리 기준 재작성). 보류: Diary/MealPlan 주내비 공용 훅 추출(구조 상이, R5).

## 순서
0014(유니크 교체) → mealPlan.ts 타입 전환 → 식단표 UI(멀티 슬롯·기록 제거) → Diary.tsx+탭 교체 → 영양 파서 → E2E 전면 갱신 → G1(+스샷).
