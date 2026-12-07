# 다이어리 v2 + 다자녀 — 확정 설계 (7/18 위스키 게이트 완료)

## 배경 (위스키 QC)
현행 다이어리는 "아이 기록용"이 돼버림 — 주/월 토글에 주 뷰가 식사량 버튼(완식·절반·조금·거부)을 맥락 없이 나열해 인식 어려움.
원래 의도 = **일반 다이어리 앱처럼**(달력+일기), 식사량·배변·영양제 기록은 **별도 섹션**.

## 확정 결정 (AskUser 7/18)
1. **월 달력만** — 주 뷰 폐지. 날짜엔 기록 여부 도트만.
2. **사진 포함** — matdex '로그' 탭(맛로그) 패턴 차용.
3. **다자녀 전환 = 상단 아이칩 탭 → 전환 시트**(아이 목록+추가).

## matdex 맛로그 레퍼런스 (C:\Users\ldkff\.gemini\antigravity\scratch\matdex\src\App.tsx LogScreen·lib/image.ts)
- 사진 카드: 풀블리드, 날짜 오버레이(좌상단 22px 900), 캡션 오버레이(하단), 멀티 사진 = scroll-snap 가로 스와이프 + blur 배경(24px brightness .5) 위 contain
- 업로드: 클라이언트 canvas 다운스케일(max 800px, JPEG q0.6) — lib/image.ts fileToDataURL 차용(아이밥은 dataURL 대신 blob→Supabase Storage 업로드, URL 저장)
- compose 시트(작성/편집), 1열 피드 ↔ 2열 그리드 토글(아이밥 1차는 하루 페이지라 미적용)

## 화면 구조
- **/diary = 월 달력**(기본·유일 뷰): MonthView 개조 — 일기(사진/메모)·식사기록·배변 도트. 날짜 탭 → 하루 페이지.
- **하루 페이지(/diary/:date)**:
  ① 사진 일기 카드(맛로그 스타일, 사진 0~3장 + 본문 텍스트) — 비어 있으면 "오늘 기록하기" compose CTA
  ② 그날 식단(계획 스냅샷) + 식사량 기록(컴팩트 — 기존 4버튼을 여기로)
  ③ 접힌 섹션: 배변 / 영양제 체크 (기존 컴포넌트 재배치)
- 스키마: day_notes에 `photos text[]` 추가(0023), 스토리지 `diary/<childId>/<date>-<ts>.jpg`

## 다자녀
- childStore: children 목록 + activeChildId 전환(이미 1:N 스키마·getActiveChildId 존재 — setter+시트만)
- TopBar/GNB child-chip 탭 → ChildSwitchSheet: 아이 목록(이름·개월·활성 표시)·전환·"아이 추가"(온보딩 add 모드 재사용)
- 전환 시 전 화면(홈 추천·식단표·다이어리·로드맵) 활성 아이 기준 — Diary 오염 가드(setPlan(null)) 기존 확보

## 순서
다자녀 → 다이어리 v2(달력→하루 페이지→사진) → E2E 재작성(fs-e2e-r4) → G1 → 그 후 식단표 생성기 본체(docs/topping-plan-g0.md)

# 개정이력
| 일자 | 내용 |
|---|---|
| 7/18 | 신설 — 위스키 3답변 + matdex 실물 확인 |
