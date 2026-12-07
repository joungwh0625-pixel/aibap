import { useEffect, useState } from 'react'
import { NavLink, Outlet, useNavigate } from 'react-router-dom'
import { LayoutDashboard, UtensilsCrossed, FolderTree, Link2, Images, ShieldAlert, PartyPopper, Megaphone, Headset, Users, ArrowLeft, Monitor } from 'lucide-react'
import { useAuth, useAuthReady } from '../../lib/authStore'
import { useIsDesktop } from '../../lib/useIsDesktop'
import { fetchIsAdmin } from '../../lib/adminApi'
import { supabase } from '../../lib/supabase'

/** 어드민 셸 [R3 D20] — www 데스크탑 전용. UI 게이트(실방어는 RLS/RPC is_admin). */
export default function AdminShell() {
  const nav = useNavigate()
  const session = useAuth()
  const ready = useAuthReady()
  const isDesktop = useIsDesktop()
  const [isAdmin, setIsAdmin] = useState<boolean | null>(null)

  useEffect(() => {
    if (!ready) return
    let alive = true
    // 스토어 session이 아닌 supabase 세션 직접 확인 — 로그인 직후 returnTo=/admin 진입 시
    // 전파 레이스로 false 판정→홈 튕김 방지 [GH 7/17 실버그]
    ;(async () => {
      const { data } = await supabase.auth.getSession()
      if (!data.session) { if (alive) setIsAdmin(false); return }
      const v = await fetchIsAdmin()
      if (alive) setIsAdmin(v)
    })()
    return () => { alive = false }
  }, [ready, session])

  useEffect(() => { if (isAdmin === false) nav('/', { replace: true }) }, [isAdmin, nav])

  if (!isDesktop) {
    return (
      <div className="empty" style={{ paddingTop: 120 }}>
        <span className="em-ic"><Monitor size={40} /></span>
        <span className="em-title">어드민은 데스크탑 전용이에요</span>
        <span className="em-sub">PC 브라우저(넓은 화면)에서 접속해 주세요.</span>
      </div>
    )
  }
  if (!ready || isAdmin === null) return <div style={{ padding: 60, textAlign: 'center', color: 'var(--text-faint)' }}>권한 확인 중…</div>
  if (!isAdmin) return null

  return (
    <div className="adm">
      <aside className="adm-side">
        <div className="adm-logo">아이밥 <span>운영</span></div>
        <NavLink to="/admin" end className={({ isActive }) => `adm-nav ${isActive ? 'on' : ''}`}><LayoutDashboard size={16} /> 대시보드</NavLink>
        <NavLink to="/admin/recipes" className={({ isActive }) => `adm-nav ${isActive ? 'on' : ''}`}><UtensilsCrossed size={16} /> 레시피</NavLink>
        <NavLink to="/admin/categories" className={({ isActive }) => `adm-nav ${isActive ? 'on' : ''}`}><FolderTree size={16} /> 카테고리</NavLink>
        <NavLink to="/admin/ingredients" className={({ isActive }) => `adm-nav ${isActive ? 'on' : ''}`}><Link2 size={16} /> 재료 링크</NavLink>
        <NavLink to="/admin/banners" className={({ isActive }) => `adm-nav ${isActive ? 'on' : ''}`}><Images size={16} /> 배너</NavLink>
        <NavLink to="/admin/allergens" className={({ isActive }) => `adm-nav ${isActive ? 'on' : ''}`}><ShieldAlert size={16} /> 알러지 성분</NavLink>
        <NavLink to="/admin/events" className={({ isActive }) => `adm-nav ${isActive ? 'on' : ''}`}><PartyPopper size={16} /> 이벤트</NavLink>
        <NavLink to="/admin/notices" className={({ isActive }) => `adm-nav ${isActive ? 'on' : ''}`}><Megaphone size={16} /> 공지사항</NavLink>
        <NavLink to="/admin/support" className={({ isActive }) => `adm-nav ${isActive ? 'on' : ''}`}><Headset size={16} /> 고객센터</NavLink>
        <NavLink to="/admin/members" className={({ isActive }) => `adm-nav ${isActive ? 'on' : ''}`}><Users size={16} /> 회원</NavLink>
        <span style={{ flex: 1 }} />
        <button className="adm-nav" onClick={() => nav('/')}><ArrowLeft size={16} /> 사이트로</button>
      </aside>
      <main className="adm-main"><Outlet /></main>
    </div>
  )
}
