-- 0023: 다이어리 v2 + 다자녀 (7/18 위스키 게이트: 월달력 단일뷰·맛로그 사진·아이칩 전환)
-- ① 하루 일기 사진 (맛로그 패턴 — 다운스케일 JPEG를 Storage에, URL 배열 보관)
alter table public.day_notes add column if not exists photos text[] not null default '{}';

-- ② 활성 아이 원자 전환 — is_active 부분유니크와 안전하게(함수 내 2문장 = 단일 트랜잭션)
create or replace function public.set_active_child(p_child_id uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.children c where c.id = p_child_id and c.user_id = auth.uid()) then
    raise exception '내 아이가 아닙니다';
  end if;
  update public.children set is_active = false where user_id = auth.uid() and is_active;
  update public.children set is_active = true where id = p_child_id;
end $$;
revoke all on function public.set_active_child(uuid) from public;
grant execute on function public.set_active_child(uuid) to authenticated;
