import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { User, LogIn, LogOut, Pencil, Bell, Bookmark, Baby, ChevronRight, FlaskConical, Megaphone, Headset, CalendarDays } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { useAuth, signOut, getUserId } from '../lib/authStore'
import { useChild } from '../lib/childStore'
import { useScraps } from '../lib/scrapStore'
import { useIsDesktop } from '../lib/useIsDesktop'
import { ageLabel } from '../lib/monthStage'
import { useMeta } from '../lib/meta'

export default function My() {
  useMeta({ noindex: true }) // 개인 화면 — 색인 금지 [최종QC P2]
  const nav = useNavigate()
  const session = useAuth()
  const child = useChild()
  const scraps = useScraps()
  const isDesktop = useIsDesktop()
  const [newAnswers, setNewAnswers] = useState(0) // 1:1 문의 미열람 답변 [S6 #8]
  const [newNotice, setNewNotice] = useState(false) // 마지막 확인 이후 새 공지 [G1 #6]
  useEffect(() => {
    let a = true
    supabase.from('notices').select('published_at').not('published_at', 'is', null).order('published_at', { ascending: false }).limit(1).maybeSingle()
      .then(({ data }) => {
        if (!a || !data) return
        try { setNewNotice((localStorage.getItem('aibap.noticeSeen') ?? '') < String(data.published_at)) } catch { /* noop */ }
      })
    return () => { a = false }
  }, [])
  useEffect(() => {
    const uid = getUserId()
    if (!uid) { setNewAnswers(0); return }
    let a = true
    supabase.from('inquiries').select('id', { count: 'exact', head: true }).eq('user_id', uid).not('answered_at', 'is', null).is('read_at', null)
      .then(({ count }) => a && setNewAnswers(count ?? 0))
    return () => { a = false }
  }, [session])

  const Header = () => (
    <h1 style={{ fontSize: isDesktop ? 22 : 18, fontWeight: 800, margin: isDesktop ? '20px 0 0' : 0, padding: isDesktop ? 0 : '16px var(--pad)' }}>MY</h1>
  )

  if (!session) {
    return (
      <>
        {!isDesktop && <Header />} {/* PC 게이트는 타이틀 없이 바디 중앙 [GH 7/17] */}
        <div className="empty">
          <span className="em-ic"><User size={40} /></span>
          <span className="em-title">로그인하고 내 정보를 관리하세요</span>
          <span className="em-sub">스크랩·식단·아이 정보를 저장할 수 있어요.</span>
          <button className="btn" style={{ width: 'auto', padding: '0 24px', marginTop: 8 }} onClick={() => nav('/login?returnTo=/my')}>
            <LogIn size={17} /> 로그인
          </button>
        </div>
      </>
    )
  }

  const rowStyle: React.CSSProperties = {
    display: 'flex', alignItems: 'center', gap: 12, width: '100%', padding: '16px var(--pad)',
    background: 'none', border: 'none', borderBottom: '1px solid var(--border-soft)', textAlign: 'left', fontSize: 14.5, color: 'var(--text)', fontWeight: 600,
  }

  return (
    <div style={isDesktop ? { maxWidth: 560, margin: '0 auto', paddingTop: 8 } : undefined}>
      <Header />
      {/* 프로필 */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 14, padding: isDesktop ? '20px 0' : '8px var(--pad) 20px' }}>
        <div style={{ width: 56, height: 56, borderRadius: '50%', background: 'var(--brand-bg)', color: 'var(--brand)', display: 'grid', placeItems: 'center' }}><User size={26} /></div>
        <div>
          <div style={{ fontSize: 16, fontWeight: 800, color: 'var(--text)' }}>{session.name || '회원'}</div>
          <div style={{ fontSize: 12.5, color: 'var(--text-faint)', marginTop: 2 }}>{session.email}</div>
        </div>
      </div>

      {/* 아이 정보 카드 */}
      <button onClick={() => nav('/onboarding?edit=1&returnTo=/my')}
        style={{ display: 'flex', alignItems: 'center', gap: 10, width: `calc(100% - ${isDesktop ? 0 : 32}px)`, margin: isDesktop ? '0 0 8px' : '0 var(--pad) 8px', padding: '14px 16px', borderRadius: 12, background: 'var(--brand-bg)', border: 'none', textAlign: 'left' }}>
        <Baby size={18} style={{ color: 'var(--brand)' }} />
        <span style={{ flex: 1, fontSize: 14, fontWeight: 700, color: 'var(--on-tint-green)' }}>
          {child ? `${child.name ? child.name + ' · ' : '우리 아이 '}${ageLabel(child.birthDate)}${child.allergies.length ? ` · 알러지 ${child.allergies.length}종` : ''}` : '아이 정보를 등록해 주세요'}
        </span>
        <Pencil size={15} style={{ color: 'var(--brand)' }} />
      </button>

      {/* 통계 */}
      <div style={{ display: 'flex', borderTop: '1px solid var(--border-soft)', borderBottom: '8px solid var(--surface-alt)', margin: isDesktop ? '8px 0 0' : '8px 0 0' }}>
        <button onClick={() => nav('/scraps')} style={{ flex: 1, padding: '18px 0', background: 'none', border: 'none', textAlign: 'center' }}>
          <div style={{ fontSize: 20, fontWeight: 800, color: 'var(--text)' }}>{scraps.length}</div>
          <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 4 }}>스크랩</div>
        </button>
        <button onClick={() => nav('/meal-plan')} style={{ flex: 1, padding: '18px 0', background: 'none', border: 'none', textAlign: 'center' }}>{/* '(준비중)' 죽은 표기 제거 — 식단표는 라이브 [최종QC P2] */}
          <div style={{ fontSize: 20, fontWeight: 800, color: 'var(--text)' }}><CalendarDays size={20} style={{ verticalAlign: '-3px' }} /></div>
          <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 4 }}>식단표</div>
        </button>
      </div>

      {/* 메뉴 */}
      <div style={{ marginTop: isDesktop ? 8 : 0 }}>
        <button style={rowStyle} onClick={() => nav('/scraps')}>
          <Bookmark size={18} style={{ color: 'var(--text-muted)' }} /> <span style={{ flex: 1 }}>스크랩한 레시피</span> <ChevronRight size={17} style={{ color: 'var(--text-faint)' }} />
        </button>
        <button style={rowStyle} onClick={() => nav('/onboarding?edit=1&returnTo=/my')}>
          <Baby size={18} style={{ color: 'var(--text-muted)' }} /> <span style={{ flex: 1 }}>아이 정보 관리</span> <ChevronRight size={17} style={{ color: 'var(--text-faint)' }} />
        </button>
        <button style={rowStyle} onClick={() => nav('/roadmap')}>
          <FlaskConical size={18} style={{ color: 'var(--text-muted)' }} /> <span style={{ flex: 1 }}>알러지 도입 로드맵</span> <ChevronRight size={17} style={{ color: 'var(--text-faint)' }} />
        </button>
        <button style={rowStyle} onClick={() => { try { localStorage.setItem('aibap.noticeSeen', new Date().toISOString()) } catch { /* noop */ } nav('/notices') }}>
          <Megaphone size={18} style={{ color: 'var(--text-muted)' }} /> <span style={{ flex: 1 }}>공지사항</span>
          {newNotice && <span className="badge-warn" style={{ background: 'var(--brand)' }}>N</span>}
          <ChevronRight size={17} style={{ color: 'var(--text-faint)' }} />
        </button>
        <button style={rowStyle} onClick={() => nav('/support')}>
          <Headset size={18} style={{ color: 'var(--text-muted)' }} /> <span style={{ flex: 1 }}>고객센터</span>
          {newAnswers > 0 && <span className="badge-warn">새 답변 {newAnswers}</span>}
          <ChevronRight size={17} style={{ color: 'var(--text-faint)' }} />
        </button>
        <button style={{ ...rowStyle, color: 'var(--text-faint)' }} disabled title="준비중">
          <Bell size={18} /> <span style={{ flex: 1 }}>알림 설정</span> <span style={{ fontSize: 12 }}>준비중</span>
        </button>
        <button style={{ ...rowStyle, color: 'var(--danger)' }} onClick={() => signOut()}>
          <LogOut size={18} /> <span style={{ flex: 1 }}>로그아웃</span>
        </button>
      </div>
      {/* 약관 상시 접근 [7/18] — 가입 화면에만 있던 링크를 MY 하단에도 */}
      <p style={{ textAlign: 'center', fontSize: 12, color: 'var(--text-faint)', padding: '18px 0 8px' }}>
        <a href="/policy/terms" style={{ color: 'inherit' }}>이용약관</a>
        <span style={{ margin: '0 8px' }}>·</span>
        <a href="/policy/privacy" style={{ color: 'inherit' }}>개인정보 처리방침</a>
      </p>
    </div>
  )
}
