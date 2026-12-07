-- 어드민 권한 부여/해제 (위스키 GH 7/17). role 컬럼은 GRANT로 잠겨 있어(0001 자가승격 차단) RPC 단일 경로.
create or replace function public.admin_set_role(p_user_id uuid, p_role text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception '권한이 없습니다'; end if;
  if p_role not in ('user', 'admin') then raise exception '잘못된 역할입니다'; end if;
  if p_user_id = auth.uid() then
    raise exception '본인의 권한은 변경할 수 없습니다'; -- 마지막 어드민 자가 강등 잠금 방지
  end if;
  update public.profiles set role = p_role where id = p_user_id;
end $$;
revoke all on function public.admin_set_role(uuid, text) from public;
grant execute on function public.admin_set_role(uuid, text) to authenticated;

-- 회원 리스트에 role 포함(교체)
create or replace function public.admin_list_members(p_limit int default 20, p_offset int default 0)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception '권한이 없습니다'; end if;
  return jsonb_build_object(
    'total', (select count(*) from public.profiles),
    'rows', (select coalesce(jsonb_agg(r), '[]'::jsonb) from (
      select p.id, p.display_name, p.role, u.email, p.created_at,
             (select count(*) from public.children c where c.user_id = p.id) as child_count,
             (select count(*) from public.scraps s where s.user_id = p.id) as scrap_count,
             (select max(visited_on) from public.daily_visits v where v.user_id = p.id) as last_visit
      from public.profiles p
      left join auth.users u on u.id = p.id
      order by p.created_at desc
      limit p_limit offset p_offset) r)
  );
end $$;
