import { useEffect, useState } from 'react'
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { Home, Compass, CalendarDays, NotebookPen, User, Search, Baby, LogOut, LogIn, Shield } from 'lucide-react'
import ChildMenuItems from './ChildMenu'
import { useIsDesktop } from '../lib/useIsDesktop'
import { useChild } from '../lib/childStore'
import { useAuth, signOut } from '../lib/authStore'
import { ageLabel } from '../lib/monthStage'
import { fetchIsAdmin } from '../lib/adminApi'
import { trackVisit } from '../lib/visits'

const TABS = [
  { to: '/', label: '홈', Icon: Home, enabled: true },
  { to: '/explore', label: '탐색', Icon: Compass, enabled: true },
  { to: '/meal-plan', label: '식단표', Icon: CalendarDays, enabled: true },
  { to: '/diary', label: '다이어리', Icon: NotebookPen, enabled: true },
  { to: '/my', label: 'MY', Icon: User, enabled: true },
]

// [G1b-중] Outlet을 단일·안정 위치에 유지 → 900px 경계 넘어도 언마운트/재fetch/상태손실 없음.
export default function AppShell() {
  const isDesktop = useIsDesktop()
  const session = useAuth()
  useEffect(() => { trackVisit() }, [session]) // 방문 지표(하루 1회) — 로그인 전환 시 회원 방문도 기록 [G1 #12]
  return (
    <div className={isDesktop ? 'desk-root' : 'app-shell'}>
      {isDesktop && <DesktopGnb />}
      <div className={isDesktop ? 'desk-container' : 'app-body'}>
        <Outlet />
      </div>
      {!isDesktop && <MobileTabBar />}
    </div>
  )
}

function MobileTabBar() {
  const loc = useLocation()
  const active = (to: string) => (to === '/' ? loc.pathname === '/' : loc.pathname.startsWith(to))
  // button→Link [R5a #3] — 하단탭도 실제 <a>로(크롤러 내부 링크)
  return (
    <nav className="tabbar" aria-label="주요 메뉴">
      {TABS.map(({ to, label, Icon }) => (
        <Link key={to} className={`tab ${active(to) ? 'on' : ''}`}
          aria-current={active(to) ? 'page' : undefined} title={label} to={to}>
          <Icon size={21} strokeWidth={active(to) ? 2.4 : 2} />
          <span>{label}</span>
        </Link>
      ))}
    </nav>
  )
}

function DesktopGnb() {
  const loc = useLocation()
  const nav = useNavigate()
  const child = useChild()
  const session = useAuth()
  const [menu, setMenu] = useState(false)
  const [isAdmin, setIsAdmin] = useState(false)
  useEffect(() => {
    let alive = true
    if (session) fetchIsAdmin().then((v) => alive && setIsAdmin(v))
    else setIsAdmin(false)
    return () => { alive = false }
  }, [session])
  const active = (to: string) => (to === '/' ? loc.pathname === '/' : loc.pathname.startsWith(to))
  const NAV = TABS.filter((t) => ['/', '/explore', '/meal-plan', '/diary', '/my'].includes(t.to))
  return (
    <header className="desk-gnb">
      <Link className="logo" to="/" style={{ background: 'none', border: 'none', textDecoration: 'none' }}>아이밥</Link>
      {NAV.map((t) => (
        <Link key={t.to} className={`nav-link ${active(t.to) ? 'on' : ''}`}
          aria-current={active(t.to) ? 'page' : undefined} title={t.label} to={t.to}>{t.label}</Link>
      ))}
      <span className="spacer" />
      <button className="search-pill gnb-search" onClick={() => nav('/search')}><Search size={16} /> 요리·재료 검색</button>
      <div style={{ position: 'relative' }}>
        <button className="child-chip" onClick={() => (child ? setMenu((v) => !v) : nav('/onboarding'))} aria-haspopup={child ? 'menu' : undefined} aria-expanded={child ? menu : undefined}>
          <Baby size={14} />{child ? `${child.name ? child.name : '우리 아이'} ${ageLabel(child.birthDate)}` : '아이 정보 등록'}
        </button>
        {menu && (
          <>
            <div style={{ position: 'fixed', inset: 0, zIndex: 30 }} onClick={() => setMenu(false)} />
            <div role="menu" style={menuStyle}>
              <ChildMenuItems onClose={() => setMenu(false)} />
              {isAdmin && <button role="menuitem" style={itemStyle} onClick={() => { setMenu(false); nav('/admin') }}><Shield size={15} /> 운영(어드민)</button>}
              {session
                ? <button role="menuitem" style={itemStyle} onClick={() => { setMenu(false); signOut() }}><LogOut size={15} /> 로그아웃</button>
                : <button role="menuitem" style={itemStyle} onClick={() => { setMenu(false); nav('/login') }}><LogIn size={15} /> 로그인</button>}
            </div>
          </>
        )}
      </div>
    </header>
  )
}

const menuStyle: React.CSSProperties = {
  position: 'absolute', right: 0, top: 40, zIndex: 31, background: '#fff', borderRadius: 12,
  boxShadow: '0 8px 24px rgba(0,0,0,.14)', border: '1px solid var(--border)', padding: 6, minWidth: 180,
}
const itemStyle: React.CSSProperties = {
  display: 'flex', alignItems: 'center', gap: 9, width: '100%', padding: '10px 12px', border: 'none',
  background: 'none', fontSize: 13.5, fontWeight: 600, color: 'var(--text)', borderRadius: 8, textAlign: 'left',
}
