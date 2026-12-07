-- 회원 관리 탭 (위스키 GH 7/17) — 검색(이메일·닉네임)+권한 필터 지원으로 교체
drop function if exists public.admin_list_members(int, int);
create or replace function public.admin_list_members(p_limit int default 20, p_offset int default 0, p_query text default '', p_role text default '')
returns jsonb language plpgsql security definer set search_path = public as $$
declare q text := '%' || trim(coalesce(p_query, '')) || '%';
begin
  if not public.is_admin() then raise exception '권한이 없습니다'; end if;
  return jsonb_build_object(
    'total', (select count(*) from public.profiles p left join auth.users u on u.id = p.id
              where (p_query = '' or u.email ilike q or p.display_name ilike q)
                and (p_role = '' or p.role = p_role)),
    'rows', (select coalesce(jsonb_agg(r), '[]'::jsonb) from (
      select p.id, p.display_name, p.role, u.email, p.created_at,
             (select count(*) from public.children c where c.user_id = p.id) as child_count,
             (select count(*) from public.scraps s where s.user_id = p.id) as scrap_count,
             (select max(visited_on) from public.daily_visits v where v.user_id = p.id) as last_visit
      from public.profiles p
      left join auth.users u on u.id = p.id
      where (p_query = '' or u.email ilike q or p.display_name ilike q)
        and (p_role = '' or p.role = p_role)
      order by p.created_at desc
      limit p_limit offset p_offset) r)
  );
end $$;
revoke all on function public.admin_list_members(int, int, text, text) from public;
grant execute on function public.admin_list_members(int, int, text, text) to authenticated;
