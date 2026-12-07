import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { useNavigate, Link } from 'react-router-dom'
import { Search, Baby, LogOut, LogIn, Menu, X, FlaskConical, Calculator, Soup, Ruler } from 'lucide-react'
import { useChild } from '../lib/childStore'
import { useAuth, signOut } from '../lib/authStore'
import { ageLabel } from '../lib/monthStage'
import ChildMenuItems from './ChildMenu'

/** 홈/탐색 상단바 — 로고·검색 진입·아이 칩 메뉴(편집/로그아웃)·도구 LNB [G0-P3·P5, GH 7/18 #5] */
export default function TopBar() {
  const nav = useNavigate()
  const child = useChild()
  const session = useAuth()
  const [menu, setMenu] = useState(false)
  const [lnb, setLnb] = useState(false)
  // 드로어 열림: 배경 스크롤 잠금 + Escape 닫기 [G1 P2]
  useEffect(() => {
    if (!lnb) return
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setLnb(false) }
    window.addEventListener('keydown', onKey)
    return () => { document.body.style.overflow = prev; window.removeEventListener('keydown', onKey) }
  }, [lnb])

  return (
    <header className="topbar">
      <Link className="logo" to="/" style={{ textDecoration: 'none' }}>아이밥</Link>{/* 로고=홈 [GH 7/19] */}
      <button className="search-pill" onClick={() => nav('/search')}>
        <Search size={16} style={{ flexShrink: 0 }} />
        <span className="sp-txt">요리·재료 검색</span>
      </button>
      <div style={{ position: 'relative', flexShrink: 0 }}>
        <button className="child-chip" onClick={() => (child ? setMenu((v) => !v) : nav('/onboarding'))} aria-haspopup={child ? 'menu' : undefined} aria-expanded={child ? menu : undefined}>
          <Baby size={14} />
          {/* 칩엔 짧은 라벨만 — "· 이유식 시작 전" 꼬리가 검색필을 밀어냄 [GH 7/18 #1] */}
          {child ? `${child.name ? child.name : '우리 아이'} ${ageLabel(child.birthDate).split(' · ')[0]}` : '아이 정보 등록'}
        </button>
        {menu && (
          <>
            {/* 백드롭이 topbar 스택에 갇혀 하단탭을 못 덮는 한계 인지 — 탭 이동 시 메뉴는 언마운트로 닫혀 실해 미미 [최종QC P2 수용] */}
            <div style={{ position: 'fixed', inset: 0, zIndex: 30 }} onClick={() => setMenu(false)} />
            <div role="menu" style={menuStyle}>
              <ChildMenuItems onClose={() => setMenu(false)} />
              {session ? (
                <button style={itemStyle} onClick={() => { setMenu(false); signOut() }}>
                  <LogOut size={15} /> 로그아웃
                </button>
              ) : (
                <button style={itemStyle} onClick={() => { setMenu(false); nav('/login') }}>
                  <LogIn size={15} /> 로그인
                </button>
              )}
            </div>
          </>
        )}
      </div>
      <button aria-label="도구 메뉴" aria-haspopup="dialog" aria-expanded={lnb} onClick={() => setLnb(true)} style={{ flexShrink: 0, background: 'none', border: 'none', padding: 4, display: 'inline-flex', color: 'var(--text)' }}>
        <Menu size={21} />
      </button>
      {/* 드로어는 portal — topbar(sticky z20) 스태킹 컨텍스트에 갇히면 하단탭이 위에 페인트됨 [G1 ★] */}
      {lnb && createPortal(
        <>
          <div style={{ position: 'fixed', inset: 0, zIndex: 50, background: 'rgba(0,0,0,.32)' }} onClick={() => setLnb(false)} />
          <nav role="dialog" aria-modal="true" aria-label="도구" style={lnbStyle}>
            <div style={{ display: 'flex', alignItems: 'center', marginBottom: 8 }}>
              <b style={{ flex: 1, fontSize: 15 }}>도구</b>
              <button aria-label="닫기" autoFocus onClick={() => setLnb(false)} style={{ background: 'none', border: 'none', padding: 4, display: 'inline-flex', color: 'var(--text)' }}><X size={19} /></button>
            </div>
            <Link style={lnbItem} to="/roadmap" onClick={() => setLnb(false)}><FlaskConical size={16} style={{ color: 'var(--brand)' }} /> 알러지 도입 로드맵</Link>
            <Link style={lnbItem} to="/tools/baby-food-stage" onClick={() => setLnb(false)}><Calculator size={16} style={{ color: 'var(--brand)' }} /> 이유식 시기 계산기</Link>
            <Link style={lnbItem} to="/tools/topping-guide" onClick={() => setLnb(false)}><Soup size={16} style={{ color: 'var(--brand)' }} /> 토핑이유식 가이드</Link>
            <Link style={lnbItem} to="/tools/growth-percentile" onClick={() => setLnb(false)}><Ruler size={16} style={{ color: 'var(--brand)' }} /> 성장 백분위 계산기</Link>
          </nav>
        </>, document.body)}
    </header>
  )
}

const lnbStyle: React.CSSProperties = {
  position: 'fixed', top: 0, bottom: 0, zIndex: 51,
  right: 'max(0px, calc((100vw - 420px) / 2))', // 앱 컬럼(max 420px 중앙) 오른쪽 모서리에 정렬 [G1 P2]
  width: 240, maxWidth: '78vw', background: 'var(--surface, #fff)',
  padding: '16px 14px calc(16px + env(safe-area-inset-bottom))',
  boxShadow: '-8px 0 28px rgba(0,0,0,.18)', display: 'flex', flexDirection: 'column', gap: 2,
}
const lnbItem: React.CSSProperties = {
  display: 'flex', alignItems: 'center', gap: 10, padding: '12px 10px',
  fontSize: 14, fontWeight: 700, color: 'var(--text)', textDecoration: 'none', borderRadius: 10,
}

const menuStyle: React.CSSProperties = {
  position: 'absolute',
  right: 0,
  top: 38,
  zIndex: 31,
  background: '#fff',
  borderRadius: 12,
  boxShadow: '0 8px 24px rgba(0,0,0,.14)',
  border: '1px solid var(--border)',
  padding: 6,
  minWidth: 172,
}
const itemStyle: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: 9,
  width: '100%',
  padding: '10px 12px',
  border: 'none',
  background: 'none',
  fontSize: 13.5,
  fontWeight: 600,
  color: 'var(--text)',
  borderRadius: 8,
  textAlign: 'left',
}
