-- 0026: 생성기 출처 마킹 + 일괄 삭제 지원 [GH 7/18 #2]
-- 생성기가 넣은 슬롯을 is_gen=true로 마킹 → "자동 생성분 일괄 삭제"가 수동 담기를 건드리지 않게.
-- 기존 행은 false 유지(위스키 테스트 데이터 — 재생성하면 마킹됨).
alter table public.meal_plan_items
  add column if not exists is_gen boolean not null default false;

comment on column public.meal_plan_items.is_gen is '초기 식단표 생성기가 넣은 행(일괄 삭제 대상 식별)';
