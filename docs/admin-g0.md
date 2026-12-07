# R3 어드민 G0 설계 (2026-07-16, 위스키 게이트: 어드민 먼저 확정)

원천: [r3-plan.md](r3-plan.md). 목표 = 운영 큐레이션 도구: **카테고리 1·2차 CRUD·레시피 CRUD(밀어넣기 디테일)·배너·추천 핀** + USER 탐색 반영.

## 결정

**D17 카테고리 = 셀프참조 1테이블** (`categories`, 마이그레이션 0005)
```
id uuid pk, parent_id uuid null references categories(id),
name text not null, emoji text, sort int not null default 0,
is_active boolean not null default true, created_at timestamptz
```
- 1차(parent_id null)=유형(미음·죽/진밥/반찬/간식/특식), **2차(parent_id=1차)=메인 재료**(소고기/닭고기/생선/두부/채소/과일…, 위스키: 유아식은 재료 기준).
- **2단 제한**: 2차의 parent는 1차여야(트리거로 강제 — parent의 parent_id가 null인지).
- recipes에 `category_id`(1차 FK)·`main_ingredient_id`(2차 FK) 추가. 기존 `category text`는 마이그레이션에서 1차 시드에 매핑 후 **유지**(이모지 fallback·하위호환), 신규 진실원천은 FK.
- **삭제 = 비활성(soft)** 기본. 비활성 시 소속 레시피 FK는 유지(탐색 필터에서만 숨김). 실삭제는 소속 레시피 0일 때만 허용.
- RLS: select = `is_active or is_admin()`, write = admin만.

**D18 배너 DB화** (`banners`): title·subtitle·link_path·sort·is_active·starts_at/ends_at(기간). 홈 캐러셀이 이걸 읽음(기간·활성 필터, 없으면 기존 기본 문구 fallback). RLS: select=활성+기간내(anon 포함), write=admin.

**D19 추천 핀**: `recipes.featured_at timestamptz null` — 홈 '이번 주 추천'에서 핀 우선(featured_at desc)→나머지 인기순. 어드민 목록에서 토글.

**D20 어드민 화면** `/admin/*` (www 데스크탑 전용, 모바일 접근 시 안내):
- **게이트**: profiles.role 자기조회 useIsAdmin. 비관리자 → 홈 리다이렉트. (실방어는 RLS — UI 게이트는 편의. role 부여는 SQL 수동=위스키 계정만.)
- **대시보드**: 카운트(레시피 공개/비공개·회원·아이·스크랩 합).
- **레시피 관리**: 목록(검색·월령/공개 필터·핀 토글·복제·공개토글) + 폼(기본정보·1차/2차 카테고리 셀렉트·월령·알러지 체크·재료 행에디터[이름·양·쿠팡URL]·스텝 에디터·영양 kv·공개). **복제**=기존 레시피 복사해 빠른 밀어넣기(위스키: 디테일).
- **카테고리 관리**: 1차 목록→2차 인라인 확장. 추가·이름·이모지·순서(↑↓)·비활성. 삭제 규칙 D17.
- **배너 관리**: 목록+폼(D18).
- 저장 UX: 폼 저장 후 목록 복귀+토스트, 에러 표면화(실패 무음 금지).

**D21 이미지 (보류→최소)**: v1은 thumbnail_url 텍스트 입력(외부 URL). Storage 업로드는 R5 배포 라운드에서(버킷·정책·리사이즈 일괄). 이모지 fallback 유지.

**D22 USER 반영**: 탐색 = 1차 탭(기존 category 파람 → id 기반) + **2차 재료 칩**(1차 선택 시 노출). 홈 카테고리 아이콘 = categories 1차 DB 소스. db.ts listRecipes에 categoryId/ingredientId 필터 추가.

## 순서(구현)
0005 마이그레이션(categories·banners·recipes FK·시드 매핑) → 데이터층(adminApi·categories 로더) → 어드민 셸/게이트 → 카테고리 관리 → 레시피 폼/목록 → 배너 → 홈/탐색 USER 반영 → G1(적대+1280 스샷 눈검증) → E2E.

## G0 적대검증 triage (12건 → 전부 반영)

- **#1[블로커] 레시피 3테이블 저장 비원자** → `admin_save_recipe(jsonb)` SECURITY DEFINER RPC(내부 is_admin 가드) 단일 트랜잭션. 부분 실패로 공개 레시피 파괴 차단.
- **#2[블로커] 2단 트리거 구멍** → ①자기참조(`parent_id=id`) 거부 ②자식 보유 행의 재부모화 거부 추가.
- **#3[블로커] 삭제 규칙 모순+레이스** → **admin-g0 안 확정**(실삭제=소속 0일 때만), FK `on delete restrict`로 DB 원자 강제. r3-plan의 "미분류 이동" 문구 폐기.
- **#4 대시보드 카운트 RLS 축소** → `admin_stats()` SECURITY DEFINER RPC.
- **#5 banners select admin 예외** → `(활성+기간내) or is_admin()`.
- **#6 category text↔FK 드리프트** → recipes BEFORE 트리거로 category_id→text 동기화(이모지 fallback 안전). 읽기 경로 전환은 홈/탐색만 이번에, 나머지는 text 스냅샷 유지.
- **#7 '죽' 매핑 누락+레거시 URL** → 매핑 CASE에 '미음'·'죽'→'미음·죽' 명시. 탐색 진입 시 레거시 name 파람→id 변환 후 전체 폴백.
- **#8 main_ingredient 계층 무검증** → recipes 트리거: 2차여야 하고 parent=category_id 일치 강제.
- **#9 한글 slug 붕괴** → slug 자동생성 = 영문/숫자 추출, 없으면 `recipe-{base36}`; 23505 충돌 시 서픽스 재시도.
- **#10 복제 규칙** → slug 재생성·view_count 0·featured_at null·**is_published false** 고정.
- **#11 배너 시간** → NULL 허용 술어(`is null or` 양쪽)·폼 입력은 KST 해석 명시.
- **#12 비활성 1차 잔존** → 1차 비활성=하위 2차 칩 숨김, 해석 불가 id 파람은 드롭→전체 폴백.

## G1 적대검증 triage (구현 후 11건 → 반려→수정)
- **★1** 홈 추천이 핀 미반영(D19 죽은 기능) → 홈 조회 `sort:'recommend'`(핀 우선)·인기랭킹은 조회수 클라 재정렬.
- **★2** 폼에 thumbnail_url(D21)·영양 kv(D20) 부재 → 둘 다 추가.
- **★3** 카테고리 reorder가 인덱스를 sort로 기록(불연속 시 붕괴) → 스왑 후 형제 전체 0..n-1 재색인(자가치유).
- **#4** category_id 1차 여부 무검증 + 레시피 보유 1차 강등 허용 → **0006** 트리거 보강.
- **#5** ListRow "undefined분" → 조건부.
- **#6** 목록 월령/공개 필터 → 셀렉트 2개 추가.
- **#7** 배너 subtitle 사장 → 폼 입력 추가, **v1 홈 렌더는 title만**(여기 명시).
- **#8** 어드민 세션이 홈에서 비활성 배너 봄(RLS 예외) → loadBanners 클라 필터 명시.
- **#9** 카테고리 해제 시 text 스냅샷 잔존 → 0006 트리거(null 클리어).
- **#10** FK 에러 한글화 미스매치 → parent_id/categor 분리 문구.
- **#11** 탐색 딥링크 이중조회 깜빡임 → cats 로드까지 조회 보류. (+2차 칩 터치타깃 40px 복원)
- 문서 정정: slug 충돌 자동재시도는 **신규만**(편집 충돌=수동 수정). 카테고리 이모지 사후수정 UI는 R4+.

## G1 예상 표면
- RLS: 카테고리/배너 write가 정말 admin만인가(anon/일반 회원 음성테스트). role 자가승격 재확인(0001 GRANT).
- 삭제/비활성: 소속 레시피 있는 2차 비활성 시 탐색·상세 표기 fallback. 미분류 레시피 노출 규칙.
- 폼: 재료 행 삭제/순서, 스텝 번호 재정렬, 빈 필드 저장, slug 중복.
- 탐색: 1차+2차 조합 필터 SQL 정합(+ 알러지 제외와 결합).
- 캐러셀: 배너 0개·기간만료 fallback.
