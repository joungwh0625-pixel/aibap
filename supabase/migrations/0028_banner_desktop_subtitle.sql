-- 0028: 메인 배너 확장 [GH 7/19 — 도구 4종 배너]
-- 카피=코드 오버레이(이미지에 텍스트 금지 — AI 한글 타이포 리스크 0, 어드민에서 즉시 수정),
-- PC(1040×180, 5.8:1)와 모바일(388×150, 2.6:1)은 비율이 달라 이미지 분리.
alter table public.banners
  add column if not exists image_url_desktop text,
  add column if not exists subtitle text;

comment on column public.banners.image_url_desktop is 'PC 뷰포트 전용 배너 이미지(권장 2080×360) — 없으면 image_url 크롭';
comment on column public.banners.subtitle is '오버레이 서브카피 — 타이틀 아래 한 줄';
