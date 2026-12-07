# 아이밥 결정 로그 (decisions.md)

> G0 기획게이트 산출물(ADR 성격). "어느 단계를 어떻게 / 왜 이렇게 결정했나". 구현 내내 누적.
> 명세서(기능트리·페이지정의·스키마 표) = `docs/spec.html`. 워크플로 정본 = `D:\Polaris\wiki\pb-gated-workflow.md`.

작성 2026-07-15 · 상태: **G0 통과(적대 2렌즈 19건 triage 반영)**

---

## 0. 범위와 라운드 (v1 = 얇게 관통)

위스키 게이트(2026-07-15): v1은 **얇게 관통 먼저**. 플로우 하나(둘러보기→상세→스크랩)가 관통하도록 6화면 완주 후 차별기능·수익화·운영을 얹는다.

| 라운드 | 화면 | 목적 |
|---|---|---|
| **R1 (현재)** | 온보딩·로그인·홈·탐색·상세·스크랩 | 인증+개인화+탐색 관통, Supabase 실연동 |
| R2 | 식단표 다이어리·레시피 담기·장보기→쿠팡 · **스크랩 폴더 CRUD**(G0에서 R1→R2 이관) | 차별기능 + 수익화 루프 |
| R3 | 어드민(대시보드·레시피관리·배너관리)·이벤트·알림 · **추천 placement 큐레이션**·**쿠팡 Edge Function** | 운영 큐레이션(콘텐츠 공급원) |
| R4 | www 데스크탑(홈·상세)·SEO(canonical·sitemap·프리렌더)·도메인 리다이렉트 | 검색 오가닉 유입 |

의존성: 식단표 담기는 상세/스크랩이 있어야 쓸모 → R1이 R2의 토대. 어드민 레시피 CRUD가 없으면 R1~R2는 시드 데이터로 구동, R3에서 운영 공급으로 전환.

---

## 결정 (ADR)

### D1 — 스택 = Vite+React+TS + Supabase + Vercel
recipe-copycat(만개 카피캣)에서 풀스택 실증된 조합 재사용: React 19 / Vite 8 / TS 6 / @supabase/supabase-js / lucide-react(벡터 아이콘) / oxlint / Playwright(게이트 툴). 새 학습곡선 없이 auth·CRUD·RLS·Storage 패턴 이식.

### D2 — 도메인 분리: app.도메인(모바일 앱뷰) / www.도메인(데스크탑 웹뷰)
뷰포트/호스트 기준으로 레이아웃 트리를 나눈다. **단일 Vite 빌드**로 두 도메인에 배포. R1은 app(모바일)만, www·리다이렉트는 R4.
- **[G0-C8 반영]** 클라이언트 뷰포트 리다이렉트만으로는 크롤러 오판·중복 URL·빈 셸 색인이 생긴다 → **R4 배포조건으로 못박음**: ①호스트 라우팅은 Vercel(서버)에서 분리 ②app 도메인 전체 `noindex` ③www는 canonical + sitemap + 레시피 상세 SSR/프리렌더. R1(app)은 색인 대상 아님(`noindex` 메타 기본).

### D3 — 라우팅 = react-router-dom (카피캣과 의도적 분기)
아이밥은 ①상세 딥링크(www SEO: `/recipe/:slug`) ②어드민 별도 경로 ③도메인 분리가 얽혀 실 URL 라우팅 필요. R1부터 도입. 화면 수(13+)도 상태 스위치로는 비대.

### D4 — 다자녀 = children 1:N 스키마, v1 UI는 1명
스키마는 `profiles 1:N children`로 확장 대비, R1 UI는 활성 아이 1명. **[G0-C6 반영]** 활성 아이 중복 방지 = `children(user_id) WHERE is_active` **partial UNIQUE 인덱스**. 개인화·(후속)식단표는 활성 아이 기준.

### D5 — 콘텐츠 = 운영 큐레이션(UGC 아님)
레시피·후기는 운영 작성. 사용자 생성 없음 → R3 어드민 CRUD가 유일 공급원. R1~R2는 시드 레시피. 후기(`recipe_reviews`)도 v1은 운영 작성(author_type='admin'), 사용자 후기는 BM/신뢰 게이트 후.

### D6 — 수익화 = 쿠팡파트너스, 링크는 어드민 관리
재료별 쿠팡 링크 + (R2)장보기 일괄 + (R3)이벤트 기획전. R1은 상세 재료 '구매'가 시드 URL로 새 창.
- **[G0-C9 반영]** 파트너스 access/secret 키는 **프론트에 절대 미노출** — 딥링크 자동생성이 필요해지는 R3에 Edge Function(secret 저장 + admin claim 검증)로만. R1은 **정적 URL 저장만**, 키 없음. DB에는 **허용 도메인(coupang.com/link.coupang.com) 검증을 통과한 최종 URL만** 저장(CHECK 또는 트리거).

### D7 — 개인화 축 = 월령 + 알러지 (권위 원천 = 서버)
온보딩 입력이 ①홈 추천 ②탐색 필터 기본값 ③상세 알러지 경고를 구동.
- **[G0-C4 반영]** 월령 계산은 **Asia/Seoul 기준 날짜 + 고정 경계**의 단일 권위 원천. Postgres 함수 `month_stage_of(birth_date, ref_date)`를 정본으로, 클라 유틸은 표시용 미러(같은 경계 상수). 경계(D12) 고정.
- **[G0-C5 반영]** "알러지 제외"는 `NOT (recipes.allergen_flags && child.allergies)` (배열 겹침 연산자) + `allergen_flags` GIN 인덱스. 두 컬럼 **NOT NULL DEFAULT '{}'** (NULL 삼값논리로 위험식품이 새는 것 차단 — 아기앱 안전 필수). 값은 공통 알러지 코드(D11-allergen)로 통제.

### D8 — 인증 = 이메일 + 소셜(카카오/구글)
Supabase Auth. R1은 **이메일 우선**, 카카오/구글은 provider 키 발급 후 R1후반/R3. 가입은 열람이 아닌 스크랩/개인화 저장용(비로그인 열람 = D9).

### D9 — [G0-P7·P8·Q1 확정] 비로그인 열람 + 온보딩 로컬 → 가입 승계
- **비로그인 열람 허용**: 홈·탐색·상세·검색은 로그인 없이 열람(SEO·유입). **스크랩만 보호 액션** → 탭 시 로그인 인터셉트.
- **온보딩 플로우**: 첫 실행 온보딩(아이 월령·알러지)은 **로컬(localStorage)에 먼저 저장**, 로그인 불필요. **'건너뛰기/나중에' 경로 제공**(예비부모·둘러보기 이탈 방지) → 스킵 시 기본(초기) 개인화.
- **승계 규칙**: 로그인/가입 성공 시 로컬 `children`(+로컬 스크랩)을 **1회 DB로 이관**(insert). 이관 후 로컬 클리어. (미이관 시 개인화 입력 유실 방지)

### D10 — [G0-P2 확정] 쿠팡 파트너스 제휴 고지 (법적 필수)
쿠팡 '구매' 링크가 노출되는 모든 화면(R1 상세 재료, R2 장보기, R3 이벤트)에 **제휴 고지 문구 필수**: "이 포스팅은 쿠팡 파트너스 활동의 일환으로, 이에 따라 일정액의 수수료를 제공받습니다." 미표기 = 약관 위반·계정 정지 리스크. **R1 상세 하단 고정 고지 = 필수 요소**(구현 누락 시 G1 보안/퍼블리싱 렌즈가 잡도록 체크).

### D11 — [G0-C1·C2·C3 확정] RLS·권한 하드닝 (R1 마이그레이션에 반영)
- **role 권한상승 차단(C1)**: `profiles.role` DEFAULT 'user'. 본인 UPDATE 정책의 `WITH CHECK`에 **role 불변**(`role = (기존 row).role`) 강제 — 셀프 admin 승격 불가. admin 지정은 service-role/수동만.
- **view_count(C2)**: anon은 recipes read-only. 조회수는 UPDATE 개방 대신 **SECURITY DEFINER RPC `increment_recipe_view(p_recipe_id)`** 로 원자적 `+1`만. (남용 완화는 R2, 세션당 1회 등)
- **자식 테이블 RLS(C3)**: `recipe_ingredients`·`recipe_steps`·`recipe_reviews` 각 SELECT 정책에 `EXISTS(SELECT 1 FROM recipes r WHERE r.id = recipe_id AND r.is_published)` 명시(부모 RLS 비상속). 쓰기는 admin만.
- **소유 경계(C6)**: `scraps`·`children`·(R2)`scrap_folders` 모든 쓰기 정책에 `WITH CHECK (user_id = auth.uid())`. `scraps` UNIQUE(user_id, recipe_id). folder_id는 R2에서 `(id,user_id)` 복합 FK로 타인 폴더 참조 차단.

### D12 — [G0-C4 확정] 월령 단계 경계 (고정, Asia/Seoul)
개월 = `ref_date(KST)`와 `birth_date`의 만 개월(말일 규칙: 생일 도달일 기준). 단계:
| stage(enum) | 개월 | 표시 |
|---|---|---|
| early | 4–6 | 초기 |
| mid | 7–9 | 중기 |
| late | 10–12 | 후기 |
| complete | 13–18 | 완료기 |
| toddler | 19+ | 유아식 |
4개월 미만은 `early`로 클램프(표시 시 "이유식 시작 전" 안내). 이 표가 함수·클라 유틸·시드의 단일 기준.

---

## 미결 해소 (G0)

- **Q1 비로그인 열람** → **해소(D9)**: 열람 허용, 스크랩만 로그인.
- **Q2 slug** → **해소**: 어드민 수기 slug(로마자-하이픈), 미입력 시 `r-{shortid}` 폴백. UNIQUE. R1 시드는 수기 slug.
- **Q3 알러지 표현** → **해소(D7·C5)**: 공통 알러지 코드 고정 목록(`milk, egg, wheat, nut, crustacean, soy, peanut, fish, ...`)으로 통제, `text[]` + NOT NULL DEFAULT '{}'. enum 대신 검증된 코드 배열(확장 용이) + 앱단 화이트리스트.
- **Q4 시드 규모** → **해소**: 아래 시드 매트릭스.

## 시드 검증 매트릭스 (R1 관통·RLS·개인화 동시 검증)

월령 5단계 × 각 3개 이상 = **최소 15 레시피**, 아래 조합을 반드시 포함:
- 각 단계 published 레시피 ≥ 2 (홈 추천·탐색·인기 빈상태 방지).
- **미공개(is_published=false) 레시피 ≥ 1** (자식 RLS·필터 우회 음성테스트용 — G1 보안 렌즈가 anon read 차단 확인).
- **알러지 충돌 레시피 ≥ 2** (allergen_flags에 milk/egg 등 — "알러지 제외" 쿼리가 실제로 숨기는지).
- **coupang_url 있는 재료 / 없는 재료 혼재** (상세 '구매' 버튼 노출/숨김 분기).
- 각 레시피 재료 3+·스텝 3+·(운영)후기 0~2.

---

## DB 스키마 (전체 설계 · R1 생성분 = ★) — G0 하드닝 반영

관계: `auth.users 1—1 profiles`, `profiles 1—N children / scraps`, `recipes 1—N recipe_ingredients / recipe_steps / recipe_reviews`. (R2: scrap_folders, meal_plans, meal_plan_items, shopping_list_items / R3: banners, events, event_products, notifications, recipe_placements)

- ★ **profiles** — id(uuid,=auth.users), email, display_name, role(text DEFAULT 'user' CHECK in ('user','admin')), created_at. RLS: 본인 read; 본인 update(**WITH CHECK role 불변**); admin 전체.
- ★ **children** — id, user_id→profiles, name, birth_date(date NOT NULL), allergies(text[] NOT NULL DEFAULT '{}'), is_active(bool NOT NULL DEFAULT true), created_at. **partial UNIQUE(user_id) WHERE is_active**. RLS owner(WITH CHECK user_id=auth.uid()).
- ★ **recipes** — id, slug(text UNIQUE NOT NULL), title, thumbnail_url, hero_url, month_stage(enum early|mid|late|complete|toddler), category(text), servings, cook_minutes, difficulty(int 1~3), summary, nutrition(jsonb), allergen_flags(text[] NOT NULL DEFAULT '{}'), is_published(bool NOT NULL DEFAULT false), view_count(int NOT NULL DEFAULT 0), created_by, created_at, updated_at. RLS: `is_published` 전체 read; admin CRUD. 인덱스: `(month_stage, created_at) WHERE is_published`, `(view_count DESC) WHERE is_published`, GIN(allergen_flags).
- ★ **recipe_ingredients** — id, recipe_id→recipes(on delete cascade), name, amount, coupang_url(text, **CHECK 허용도메인 or NULL**), sort. RLS SELECT: `EXISTS(recipes published)`; write admin.
- ★ **recipe_steps** — id, recipe_id→recipes(cascade), step_no, body, image_url. RLS: 위와 동.
- ★ **recipe_reviews** — id, recipe_id→recipes(cascade), author_type('admin'), rating(int), body, created_at. RLS SELECT: `EXISTS(published)`; write admin. (R1 시드·표시)
- ★ **scraps** — id, user_id→profiles, recipe_id→recipes(cascade), folder_id(nullable, R1 미사용), created_at. UNIQUE(user_id, recipe_id). RLS owner(WITH CHECK user_id=auth.uid()).
- **increment_recipe_view(p_recipe_id)** — SECURITY DEFINER RPC, published 레시피 view_count 원자적 +1.
- **month_stage_of(birth_date, ref_date default now() KST)** — 단계 반환 함수(D12).
- scrap_folders — R2(폴더 CRUD 이관). meal_plans/_items·shopping_list_items — R2. banners/events/event_products/notifications·recipe_placements(추천 큐레이션) — R3.

원칙: 집계=뷰/함수 분리 · 민감연산 SECURITY DEFINER · 자식 테이블도 RLS 명시 · 다중쓰기 트랜잭션 RPC.

---

## 보류 원장 (triage 보류분 — 사유 1줄)

- **C7 추천 placement 테이블 → R3**: "이번 주 추천"의 큐레이션 순위 모델은 운영 어드민 기능. R1은 쿼리(published + 월령매칭 + view_count/created_at 정렬)로 대체, 재현성 인덱스는 지금 생성.
- **C8 도메인 분리 SEO 완전 구현 → R4**: canonical·sitemap·SSR/프리렌더·호스트 라우팅은 실배포 게이트 사안. R1은 app-only + noindex로 리스크 봉인, 결정은 D2에 락.
- **C9 쿠팡 Edge Function·키 관리 → R3**: 딥링크 자동생성이 필요해지는 시점. R1은 정적 URL만 저장(키 없음), 허용도메인 CHECK로 노출면 최소화.

### G1 보류분 (2026-07-15)
- **view_count RPC 레이트리밋(G1-C4) → R2**: 익명 반복 호출로 순위 조작/오버플로. 서버측 세션·기기·시간 단위 중복억제는 R2. R1은 RPC 원자성만.
- **시드 조리스텝 보강(G1-C8) → Supabase 연동 시**: R1 런타임은 mock.ts(전 레시피 스텝 보유)로 검증되나, 0002_seed.sql은 공개 13개 중 3개만 스텝. 연동 전 seed를 mock 수준으로 보강(또는 미완성분 미공개). 지금은 mock이 정본.
- **다크모드 → 후속**: R1은 라이트 전용 앱. `prefers-color-scheme` 대응은 후속 라운드.

---

## G1 구현QC 기록 (2026-07-15) — R1 프론트

- **코덱스(기능+코드품질+보안)** 12건(상2·중7·하3): **profiles RLS 무한재귀(치명)**·인기랭킹 알러지 미제외·스크랩 전역키 유출·localStorage 무검증·인터셉트 후 스크랩 미실행·검색 레이스·시드 스텝 누락·birth_date 미래·KST날짜·stage 검증·인기 빈상태.
- **클로드(UI+퍼블리싱)** 12건(상4·중7·하1): 비활성버튼 대비 1.35:1·`--text-faint` AA미달·disabled 소셜버튼 외형·noindex 부재·배너/뱃지 온틴트 대비·label/aria 미연결·aria-pressed 부재·로딩 백지·🛒 이모지·focus-visible·OG.
- **triage**: 수정 21 (RLS `is_admin()` 분리·미래날짜 트리거·인기 알러지제외·스크랩 네임스페이스·localStorage 검증·pending 스크랩·검색 세대토큰·KST날짜·stage검증·대비토큰 3종·disabled버튼·focus·aria·noindex/OG·벡터아이콘·탐색헤더 TopBar 통일·터치타깃), 보류 3(위 G1 보류분). **빌드·린트 0에러 재확인.**

---

## GH 실사용 게이트 + G1b 재검 기록 (2026-07-15~16)

**GH(위스키 실브라우저 실사용) 7건** — 자동 QC가 못 잡은 제품 적합성: ①"월령"→연령 ②온보딩 네이티브 date UX 불편 ③아이 애칭 필드 부재 ④**PC인데 모바일 화면(데스크탑 목업 미사용)** ⑤로그인/가입 팝업 아님 ⑥가입 필드 부족 ⑦캐러셀 롤링 안 됨. → 전부 수정: **뷰포트 분리 데스크탑 레이아웃**(useIsDesktop·GNB·홈/탐색/상세 데스크변형·온보딩카드·로그인모달), 년/월/일 선택+애칭, 가입 닉네임+아이정보 유도, Carousel 자동롤링, 연령 카피. (데스크탑 도메인분리 인프라는 R4지만 **레이아웃 분리는 R1로 당김** — 위스키 판단.)

## R2 식단표 — G0 통과 (2026-07-16, 적대 2렌즈 18건 triage)

**컨셉**: 주간 식단표(아침·점심·저녁) + 레시피 담기 + 장보기→쿠팡. 차별기능·수익 루프. per-user·활성아이(회원전용).

**결정 (triage 반영)**
- R2-D1 스코프: **주간뷰·활성아이 1명**. 월간·다자녀식단·수량정규합산=후속. **월간 토글 제거**(목업의 주/월 → 주간만, 데드버튼 방지, 기획 P7).
- R2-D2 스키마: `meal_plan_items(user_id,child_id,date,meal_type,recipe_id)` **슬롯당 1레시피(교체형)** — 다중/sort 폐기(UX 없이 방치될 복잡도, 기획 P9). unique(user,child,date,meal_type), 담기=upsert. owner RLS + **child 소유 + 공개레시피 검증**(codex 상). `0003_r2_mealplan.sql`.
- R2-D3 **콜드스타트 방지(기획 P1, 필수)**: "이번 주 추천 식단 **자동 담기**"(월령 프리셋 1탭) — 빈 21슬롯 수기입력 이탈 차단. 루프의 관문.
- R2-D4 **이유식 현실(기획 P2)**: 냉동큐브·반복식이라 21슬롯 매일 다른 레시피 전제가 틀림 → **"지난주 복사" + "한 레시피 여러 슬롯 일괄 담기"** 필수. 매주 재입력 부담 제거.
- R2-D5 **담기 진입(기획 P6, 필수)**: 상세·카드에 **"식단에 담기(날짜·끼니 선택)"** — 식단표 안에서만 담던 마찰 제거.
- R2-D6 **리텐션(기획 P5)**: 홈에 **"오늘 뭐 먹지" 오늘자 3끼 요약** 진입 — 한 번 짜고 재방문 소멸 방지.
- R2-D7 장보기 수익(기획 P3·P4·P8, codex): 주간식단→재료 파생집계, **수량=레시피 등장횟수 근사**, 재료명당 **대표 coupang_url**(없으면 '직접 검색'), CTA=**재료별 개별 링크(탭=새 창1개), "일괄" 카피 철회**(파트너스 장바구니 배치 불가). **제휴고지=쿠팡링크와 분리불가 공통 컴포넌트 + 전 쿠팡화면 E2E 단언**(codex 상, D10 강제).
- R2-D8 정합(codex 중): 주경계=**KST 월요일** [week_start,+7). 미공개/삭제 레시피가 식단에 있으면 "삭제된 레시피" 플레이스홀더+장보기 제외경고. 활성아이 변경 시 뷰 무효화, 로컬 체크키=`user+child+week`. 구매 후 식단표 복귀, 장보기 버튼=현재/미래 주만.
- **R2-D9 단계별 식단 성격(위스키 도메인 확정)**: **초/중/후기 = 큐브 제작 레시피 + 냉동/해동 반복** → 복사·일괄 담기가 주(週) 채우기의 기본, **개별 컨트롤도 가능**. **완료기/유아식 = 매 끼 다른 레시피 가능**(반복 강제 아님). 레시피에 `is_cube`(큐브형) 개념 추가 검토(초중후기 큐브 레시피 표시·필터).
- **R2-D10 ★신규 재료 도입 로드맵(위스키 핵심 차별화)** — 정본 커리큘럼 = `docs/allergy-roadmap.md`.
  - **방식**: 단계별 **순서 있는** 재료 도입. 기존 안전 베이스에 새 재료 하나 넣어 **3일 소량** 테스트 → 이상 없으면 `safe`·다음 순서, 이상 있으면 `allergic`+중단·상담. **한 번에 한 재료**. 초/중/후기 각 테스트 세트(곡류→소고기→채소→과일 등). 완료기/유아식=반복 강제 아님.
  - **참조 데이터**: 커리큘럼(단계→카테고리→순서 재료)을 `src/data/allergyRoadmap.ts` 상수로. 각 재료에 테스트 베이스 레시피 매핑(큐브/미음 베이스 + 재료).
  - **추적**: `child_food_status(child_id, food_key, status: untested|testing|safe|allergic, updated_at)`. 온보딩 알러지=allergic, 로드맵 재료 기본=untested.
  - **UX**: ①로드맵 뷰(현 단계 커리큘럼·진행률·"다음 테스트 재료") ②테스트 시작→베이스+재료 레시피를 식단표에 **3일 자동 배치**(테스트 뱃지) ③3일 후 "이상 없었나요?"→safe·다음. 식단표/홈에 테스트 진행 표시.
  - **스코프 R2(경량)**: 커리큘럼 뷰·다음재료 안내·3일 테스트 식단 배치·상태 추적·safe 마킹. 정교한 증상 기록·푸시 알림=후속.
  - ⚠️ **안전/법적**: 의학적 조언化 금지. "이상 반응 시 병원 상담" 권고 문구 상시 동반(제휴고지처럼 강제 컴포넌트). — 위스키 확인 대기.

**R2 하드닝 보류(축1 G1 후속)**: ⓐ과거주 쓰기 차단이 UI만 → **서버 RLS/트리거로 과거 날짜 write 거부**(codex C6) ⓑ레시피 **soft-delete**(hard delete가 식단 cascade삭제 → "삭제된 레시피" 표시 불가, codex C8) ⓒ에러를 성공/빈결과/실패로 구분해 화면 재시도(codex C7). 축2 진입 전 또는 R3에서.

**페이지 정의(R2)** — 전부 회원전용(로그인 게이트)·무자녀→아이등록 유도
1. **식단표 다이어리** (/meal-plan): 주 이동(◀ 이번주 ▶), 요일 7칸, 선택일 3끼 슬롯(각 1레시피·교체·제거). 상단 **"추천 식단 자동 담기"·"지난주 복사"**. 하단 "장보기". 엣지: 빈슬롯·과거주.
2. **레시피 담기** (바텀시트/모달): "M/D(요일) 끼니에 담기", 검색+탭(추천/스크랩/최근), "담기"(교체). **여러 슬롯 일괄 옵션**.
3. **장보기 리스트**: "이번 주 장보기 · N개 재료", 재료 취합(수량 근사·체크), 재료별 쿠팡 링크(있는 것)+없는 것 '직접검색', 제휴고지. 구매 후 복귀.

---

## 인증/아이/스크랩 DB화 + G1c (2026-07-16)

목→실 supabase.auth + children/scraps 테이블 + 로컬→DB 승계[D9]. 실백엔드 E2E 14/14(가입→승계→영속→로그아웃→재로그인 영속). **G1c(코덱스 기능+보안) 8건(상3·중5·하1) 전부 반영**: gen-guard로 stale/계정전환 응답 폐기(이전 사용자 데이터 노출 차단)·승계 성공분만 로컬/pending 삭제(실패 시 보존, 데이터 유실 차단)·authReady 게이트(초기화 전 로컬 오기록 방지)·낙관적 토글 실패 롤백+비침묵·이메일확인 ON needsConfirm 처리·handle_new_user가 display_name을 profiles에 기록. RLS 재검 12/12 유지. → **R1 완전 실백엔드(G3 대기).**

---

**G1b(GH수정 재검) 적대 2렌즈 20건** — 코덱스9(상1·중5·하3)+클로드11(상2·중7·하2): 온보딩 날짜 round-trip검증(2월31일 차단)·AppShell Outlet 안정화(경계 언마운트 방지)·Login form(Enter)/safeReturnTo/returnTo승계·Home 단일fetch·Carousel 점대비·hover정지(WCAG)·클램프·데스크그리드 auto-fit·배너높이·상세 단일컬럼정렬+재료폭캡·모달 dialog/Esc/포커스·GNB aria-current·온보딩 세로중앙·연도범위8. 보류1(목인증 격리=다음 auth 스왑서 해소). **빌드·린트·G2 E2E 18/18·0에러 재검, 데스크탑/모바일 스샷 갱신.**

- **코덱스 read-only(기술·데이터)** 10건(상5·중5): role 권한상승·view_count·자식 RLS·월령 경계·알러지 NULL·소유경계·추천 모델·도메인 SEO·쿠팡 키·시드 매트릭스.
- **클로드 verifier(기획 적대)** 9건(상3·중5·하1): 홈 알림 데드엔드·제휴 고지 부재·아이정보 편집 부재·카테고리 무동작·로그아웃 부재·폴더 과투자·온보딩 스킵·승계 미결·시드 규모.
- **triage**: 수정 16(위 D9~D12·스키마 하드닝·spec R1 스코프), 보류 3(C7/C8/C9, 사유 상기). 리텐션 노트: R1 유일 씨앗=스크랩 재열람 → 스크랩 탭 활성 유지 전제.

## TODO-기획전 (7/17, 위스키) — 쿠팡 파트너스 오픈 API 연동 월령별 특가 추천 페이지
- 현행: 홈 "이번 달 이유식 재료 기획전" 배너 → /explore 단순 이동. 이걸 파트너스 API 기반 실제 기획전 페이지로.
- 컨셉: 이유식 재료 할인 정보(골드박스/검색) × 우리 레시피 재료 매칭 → "지금 싼 재료로 만드는 월령별 메뉴 추천".
- API 타당성(1차 조사): 파트너스 오픈 API는 ①상품 검색(키워드→상품·가격·할인·제휴링크) ②골드박스(오늘의 특가) ③베스트 카테고리 ④딥링크 생성 제공. HMAC 서명 인증(Access/Secret Key).
  - 가능: 재료 링크 탭의 재료명으로 상품 검색→가격/할인 조회→레시피 역매칭. 골드박스에서 식품 필터.
  - 제약: **API 키 발급에 파트너스 실적 요건**(최근 180일 내 수익 발생 등 조건 — 신규 계정은 즉시 발급 안 될 수 있음, 위스키 계정 상태 확인 필요), 호출 쿼터 존재, **키는 서버측 보관 필수** → Vercel 서버리스/Edge Function 프록시 경유(클라 노출 금지), 응답 캐싱(일 단위)으로 쿼터 절약.
- 선행 조건: ①위스키 파트너스 계정 API 키 발급 가능 여부 확인 ②R5 배포(Vercel 함수 필요) 후 착수가 자연스러움.
- 상태: 보류(R5 배포 후). 배너 링크는 그때까지 /explore 유지.
