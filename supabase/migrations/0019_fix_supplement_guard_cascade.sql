-- 0019: supplements_guard가 회원 탈퇴를 막는 결함 수정 (7/17 서울 정리 중 발견)
-- 증상: 체크 기록 있는 영양제 보유 회원은 auth.users 삭제(탈퇴·어드민 정리) 자체가 실패.
-- 원인: BEFORE DELETE 가드가 캐스케이드 경로(profiles/children 삭제발 FK cascade)까지 raise.
-- 수정: 부모(프로필·아이)가 이미 삭제된 캐스케이드면 통과 — FK cascade는 부모 행 삭제 후 실행되므로
--       부모 부재 = 캐스케이드 문맥. UI 직접 삭제(부모 생존)는 기존대로 차단(기록 보존 규칙 유지).
create or replace function public.supplements_guard()
returns trigger language plpgsql as $$
begin
  if not exists (select 1 from public.profiles p where p.id = old.user_id)
     or not exists (select 1 from public.children ch where ch.id = old.child_id) then
    return old; -- 탈퇴/아이 삭제 캐스케이드 — 기록도 함께 소멸(개인정보 삭제 의무 정합)
  end if;
  if exists (select 1 from public.supplement_checks c where c.supplement_id = old.id) then
    raise exception '체크 기록이 있는 영양제는 삭제할 수 없습니다. 비활성화하세요';
  end if;
  return old;
end $$;
