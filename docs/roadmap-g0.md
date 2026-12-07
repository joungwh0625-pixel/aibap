# R2 축2 G0 설계 — 알러지 도입 로드맵 (2026-07-16)

원천: [allergy-roadmap.md](allergy-roadmap.md) (위스키 도메인 정본). 이 문서는 그 커리큘럼을 **제품 기능**으로 구현하는 설계.

## 목표
단계별 **순서 있는 신규 재료 도입**을 추적·안내. 한 번에 한 재료, 3일 소량 테스트 → 안전/이상 판정. 이상이면 상담 권고 + 기존 알러지 제외 시스템에 연결. **의학 조언 아님** 고지 동반.

## 결정

**D11 커리큘럼 = 정적 카탈로그** (`src/data/allergyRoadmap.ts`). 재료 하나 = `{ key, stage, group, groupLabel, order, name, baseHint, note?, caution?, allergen? }`.
- `stage`: early|mid|late (완료기·유아식은 강제 테스트 없음 → 카탈로그 제외, 로드맵 화면에서 "자유 도입" 안내).
- `allergen`: 8대 알러지 플래그로 매핑되는 경우만(egg·milk·wheat·soy·peanut·fish·shellfish 등). 판정=allergic 시 이 값을 `children.allergies`에 추가 → 추천·식단표에서 자동 제외(기존 시스템 재사용).
- `caution`: ⚠️ 돌 전 생우유 금지 등 안전 플래그.

**D12 추적 테이블** `child_food_status` (마이그레이션 0004):
```
id uuid pk default gen_random_uuid()
user_id uuid not null            -- RLS 소유
child_id uuid not null references children(id) on delete cascade
food_key text not null           -- 카탈로그 key
status text not null check in ('testing','safe','allergic')  -- 행 없음 = 미시작
test_start_date date             -- 3일 테스트 시작(testing일 때)
decided_at timestamptz
note text
created_at/updated_at timestamptz
unique(child_id, food_key)
```
RLS: `user_id = auth.uid()` + child 소유 EXISTS 체크(기존 패턴 재사용, is_admin() 불필요). GRANT는 컬럼 무관(민감 컬럼 없음).

**D13 상태기계**: (없음)→**테스트 시작**→`testing(test_start_date=오늘)`→ 3일 후 부모 판정 →`safe` | `allergic`.
- `safe` → 같은 group 다음 order 재료가 "다음 추천"으로.
- `allergic` → 상담 권고 배너 + (allergen 있으면) `children.allergies`에 추가. 재테스트 허용(상태 되돌리기).
- **한 번에 한 재료**: 같은 아이가 `testing`인 행이 이미 있으면 새 테스트 시작 차단(경고).

**D14 3일 테스트 ↔ 식단표 연동 (파생 오버레이, meal_plan 오염 없음)**: 별도 테이블 안 만들고 `child_food_status.test_start_date`로 파생. 식단표/오늘의식단이 활성 테스트(`test_start_date ≤ 날짜 < +3`)를 읽어 **테스트 배지** 표시: "🧪 알러지 테스트 · {재료} (D+n/3)". recipe FK 불필요, 슬롯과 독립.

**D15 로드맵 화면** `/roadmap` (하단탭 or MY 진입). 회원+아이 게이트.
- 현재 월령 stage의 group들, 각 재료를 order대로. 상태칩(미시작·테스트중 D+n·안전·이상). 다음 추천 재료 강조.
- 재료 탭 → 바텀시트: 방식(3일 소량 + baseHint) · note · caution · **안전고지** · 액션(테스트 시작 / 안전·이상 판정).
- 상단 진행률("중기 12개 중 5개 확인").

**D16 안전 고지(의학)** — 기본 문구(위스키 확정 대기, 기본값으로 진행):
> 본 로드맵은 일반적 이유식 진행 참고용이며 의학적 진단·처방이 아닙니다. 이상 반응(발진·구토·호흡곤란 등)이 있으면 즉시 섭취를 중단하고 소아과 전문의와 상담하세요. 알레르기 과거력이 있으면 도입 전 전문의와 상의하세요.
- 테스트 시작 시트·판정 시트·이상반응 판정 후에 반복 노출.

## 미확정(위스키 사인 대기 — 기본값으로 구현 후 교체 가능)
1. **안전고지 문구**(D16) — 기본값 사용, 법적/톤 조정 위스키.
2. **테스트 레시피 시딩** — 신규 레시피 시드 안 함. 기존 베이스 레시피 + baseHint 텍스트로 안내(데이터 최소).
3. 로드맵 진입점 — 하단탭 5번째 vs MY 안. 기본: **MY 화면 카드 + 홈 진입 배너**(하단탭 5칸 과밀 회피).

## G0 적대검증 triage (14건 → 빌드 범위 확정)

**빌드에 반영(블로커/핵심):**
- **#1·#13 안전** — allergic이 이미 담긴 슬롯을 방치. `getWeekPlan`에 allergen_flags 넣고 식단표·오늘의식단에 **충돌 배지**(슬롯 레시피 allergen ∈ child.allergies) 노출. G0 범위로 승격.
- **#3·#11·#7** — children.allergies 전체덮어쓰기 lost-update. setChild 경유 금지, **원자적 RPC**(add/remove allergen, 중복방지). 판정에 **확인 다이얼로그+undo 토스트**. safe 재테스트는 **자동 제거 안 함** — 명시적 "알러지 목록에서 해제" 보조액션(사람 결정).
- **#4** — one-at-a-time DB 강제: `unique index on child_food_status(child_id) where status='testing'`.
- **#2·#5** — 비-8대 재료(오징어·조개·고구마 등) allergic은 **자동 제외 불가**. 카탈로그 allergen 없음(이미 반영). 판정 시트에 "기록만 되고 자동 제외 안 됨" 명시.
- **#6·#8** — 미판정 testing이 stage 전환·D+3 후 사라져 데드락. **active testing 배너를 stage 무관 로드맵 최상단 상시** + "판정하기". 진행률 stage별 분리.
- **#9** — D+n을 **KST**(week.ts todayISO 기준), 시작일=1일차.
- **#10** — caution을 로드맵 리스트 칩에 상시(탭 뒤 숨김 금지).
- **#12** — food_key **불변 ID** 규약 + 미아 방어(roadmapFood undefined 무시).
- **#14** — next-추천 = 순서상 미판정 첫 재료. 계란 노른자safe/흰자allergic → allergen은 egg 이진 → "부분 관용 불가, 전체 제외" UI 카피.

**보류(R3/하드닝, log 명시):** #5 freeform(비알러지) 제외 저장소 — v1은 로드맵에 기록·표시만. #13 active 테스트 중 타 allergen 레시피 추천 배제. #7·#12 provenance/version 컬럼. #2 mollusc(패류) 플래그 신설 → 위스키 판단.

## G1 적대검증 triage (구현 후, 7건 → 반려→수정)
- **★1 [블로커·안전]** 3일 경과 전 "이상 반응" 기록 불가 → **이상 반응은 테스트 중 언제나, 안전만 D+3 게이트**. (알러지는 분~시간 내 발생)
- **★2 [정합·안전]** judge 비원자성(status=allergic 후 RPC 실패 시 제외 안 됨) → **exclusion RPC 먼저, 실패 시 status 안 바꿈**(안전측).
- **★3 [마이그레이션]** begin 없는 stray `commit;` 제거.
- **#5 [안전]** 미공개/삭제 슬롯 충돌배지 소실 → **"성분 확인 불가" 중립 경고**.
- **#6 [데드락]** orphan food_key testing 배너 숨김 → **폴백 배너**로 진입/원인 노출(판정은 food_key 불변 규약 전제).
- **#4 undo 토스트**: 미구현 → **확인 다이얼로그로 갈음**(판정 후 재테스트/수동해제로 되돌림). undo 액션은 철회.
- **#7 #14 "부분 관용 불가(노른자safe·흰자allergic→계란 전체 제외)" 전용 카피**: 보류 — 시트에 상태맵 배선 필요. 일반 카피("관련 레시피 제외")로 갈음, R3.
- 검증: 로드맵 E2E 9/9(one-at-a-time·테스트배지·충돌배지#1)·빌드·lint 클린.

## G1 적대 예상 표면(구현 후 검증 대상)
- 안전: allergic→children.allergies 추가가 식단표 기존 슬롯의 해당 재료를 경고 없이 방치? → 오늘의식단/식단표에서 사후 충돌 배지.
- 동시성: testing 중복 차단(D13) 레이스 — DB 부분 unique 또는 앱 가드.
- 월령 전환: mid에서 시작한 testing을 late에서 봐도 유지(카탈로그 stage와 아이 stage 불일치 허용).
- RLS: child_food_status 타아이 접근 차단, allergic 재판정 권한.
