-- 0022: 카테고리 PNG 아이콘 (위스키 GH 7/17 — 이모지 대신 나노바나나 제작 아이콘 업로드 지원, 이모지는 fallback)
alter table public.categories add column if not exists icon_url text;
