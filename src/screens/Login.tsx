import { useEffect, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { ChevronLeft, X } from 'lucide-react'
import { signInEmail, signUpEmail } from '../lib/authStore'
import { getChild } from '../lib/childStore'
import { useIsDesktop } from '../lib/useIsDesktop'

export default function Login() {
  const nav = useNavigate()
  const isDesktop = useIsDesktop()
  const [sp] = useSearchParams()
  const raw = sp.get('returnTo') || '/'
  // 내부 경로만 허용 + //evil(오픈리다이렉트)·/login 루프 차단 [G1b·G1d-D4]
  const returnTo = raw.startsWith('/') && !raw.startsWith('//') && !raw.startsWith('/login') ? raw : '/'
  const [mode, setMode] = useState<'login' | 'signup'>('login')
  const [email, setEmail] = useState('')
  const [pw, setPw] = useState('')
  const [nickname, setNickname] = useState('')
  const [agreeTerms, setAgreeTerms] = useState(false)   // (필수) 약관·개인정보 [R3b #3]
  const [agreeHealth, setAgreeHealth] = useState(false) // (필수) 아이 알러지=민감정보 별도 동의
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)

  // 취소/닫기: 보류 스크랩 취소 + 항상 홈(공개)으로 — 로그인-게이트 라우트로 튕기는 루프 방지 [위스키·G1d-D7]
  const close = () => {
    try { sessionStorage.removeItem('aibap.pendingScrap') } catch { /* noop */ }
    nav('/', { replace: true })
  }
  useEffect(() => {
    if (!isDesktop) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') close() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [isDesktop, returnTo])

  const submit = async () => {
    setErr('')
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return setErr('이메일 형식을 확인해 주세요.')
    if (pw.length < 6) return setErr('비밀번호는 6자 이상이어야 해요.')
    if (mode === 'signup' && (!agreeTerms || !agreeHealth)) return setErr('필수 동의 항목을 확인해 주세요.')
    setBusy(true)
    const res = mode === 'login' ? await signInEmail(email, pw) : await signUpEmail(email, pw, nickname.trim() || undefined)
    setBusy(false)
    if (res.error) return setErr(res.error)
    if (res.needsConfirm) return setErr('가입 확인 메일을 보냈어요. 메일 인증 후 로그인해 주세요.')
    // 가입인데 아이 정보가 없으면 온보딩(아이정보) → returnTo 승계 [G1b-중]
    if (mode === 'signup' && !getChild()) return nav(`/onboarding?returnTo=${encodeURIComponent(returnTo)}`, { replace: true })
    nav(returnTo, { replace: true })
  }

  const form = (
    <form onSubmit={(e) => { e.preventDefault(); submit() }} style={{ display: 'flex', flexDirection: 'column' }}>
      <div style={{ textAlign: 'center', margin: isDesktop ? '4px 0 24px' : '24px 0 28px' }}>
        <div style={{ fontSize: 26, fontWeight: 800, color: 'var(--brand)', letterSpacing: '-1px' }}>아이밥</div>
        <p style={{ fontSize: 13, color: 'var(--text-muted)', margin: '6px 0 0' }}>
          {mode === 'login' ? '로그인하고 스크랩·식단을 저장하세요' : '간편하게 가입하고 우리 아이 맞춤 레시피를 받아보세요'}
        </p>
      </div>

      {mode === 'signup' && (
        <input type="text" placeholder="닉네임 (예: 콩이맘)" aria-label="닉네임" value={nickname} maxLength={16}
          onChange={(e) => setNickname(e.target.value)} style={{ ...field, marginBottom: 10 }} autoComplete="nickname" />
      )}
      <input type="email" placeholder="이메일" aria-label="이메일" value={email} autoFocus onChange={(e) => setEmail(e.target.value)} style={field} autoComplete="email" />
      <input type="password" placeholder="비밀번호 (6자 이상)" aria-label="비밀번호" value={pw} onChange={(e) => setPw(e.target.value)} style={{ ...field, marginTop: 10 }} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} />
      {mode === 'signup' && (
        <div style={{ marginTop: 14, display: 'flex', flexDirection: 'column', gap: 8 }}>
          <label style={consent}>
            <input type="checkbox" aria-label="약관 동의" checked={agreeTerms} onChange={(e) => setAgreeTerms(e.target.checked)} />
            <span>(필수) 만 14세 이상이며 <a href="/policy/terms" target="_blank" rel="noreferrer" style={cLink}>이용약관</a>·<a href="/policy/privacy" target="_blank" rel="noreferrer" style={cLink}>개인정보 처리방침</a>에 동의</span>
          </label>
          <label style={consent}>
            <input type="checkbox" aria-label="민감정보 동의" checked={agreeHealth} onChange={(e) => setAgreeHealth(e.target.checked)} />
            <span>(필수) 아이 알러지 정보(민감정보) 수집·이용 동의 — 맞춤 추천·위험 경고에만 사용</span>
          </label>
        </div>
      )}
      {err && <p style={{ color: 'var(--danger)', fontSize: 12.5, margin: '8px 2px 0' }} role="alert">{err}</p>}

      <button type="submit" className="btn" disabled={busy || (mode === 'signup' && (!agreeTerms || !agreeHealth))} style={{ marginTop: 16 }}>{busy ? '처리 중…' : mode === 'login' ? '로그인' : '회원가입'}</button>

      {mode === 'signup' && <p style={{ fontSize: 11.5, color: 'var(--text-faint)', textAlign: 'center', margin: '10px 0 0' }}>가입 후 아이 연령·알러지를 등록하면 맞춤 추천을 받아요</p>}

      <div style={{ display: 'flex', alignItems: 'center', gap: 10, margin: '18px 0', color: 'var(--text-faint)', fontSize: 12 }}>
        <span style={{ flex: 1, height: 1, background: 'var(--border-soft)' }} /> 또는 <span style={{ flex: 1, height: 1, background: 'var(--border-soft)' }} />
      </div>
      <button type="button" className="btn kakao" disabled title="준비중 (소셜 로그인 설정 예정)">카카오로 시작하기</button>
      <button type="button" className="btn ghost" disabled title="준비중" style={{ marginTop: 10 }}>구글로 계속하기</button>
      <p style={{ fontSize: 11.5, color: 'var(--text-faint)', textAlign: 'center', margin: '8px 0 0' }}>소셜 로그인은 곧 제공됩니다</p>

      <button type="button" onClick={() => { setErr(''); setMode((m) => (m === 'login' ? 'signup' : 'login')) }}
        style={{ background: 'none', border: 'none', color: 'var(--text-muted)', fontSize: 13.5, padding: 16, marginTop: 8 }}>
        {mode === 'login' ? '계정이 없어요 · 회원가입' : '이미 계정이 있어요 · 로그인'}
      </button>
    </form>
  )

  // 데스크탑: 모달 팝업 [GH-5]
  if (isDesktop) {
    return (
      <div className="modal-overlay" onClick={close}>
        <div className="modal-card" role="dialog" aria-modal="true" aria-label="로그인" onClick={(e) => e.stopPropagation()}>
          <button className="modal-close" aria-label="닫기" onClick={close}><X size={20} /></button>
          {form}
        </div>
      </div>
    )
  }

  // 모바일: 전체 화면
  return (
    <div style={{ minHeight: '100svh', display: 'flex', flexDirection: 'column', maxWidth: 420, margin: '0 auto' }}>{/* 태블릿·가로에서 전폭 스트레치 방지 [최종QC ★] */}
      <div className="headerbar" style={{ borderBottom: 'none' }}>
        <button className="h-back" onClick={close} aria-label="닫기"><ChevronLeft size={24} /></button>
      </div>
      <div style={{ padding: '8px var(--pad) var(--pad)', flex: 1 }}>{form}</div>
    </div>
  )
}

const field: React.CSSProperties = {
  width: '100%', height: 48, borderRadius: 'var(--r-field)', border: '1px solid var(--border-strong)',
  padding: '0 14px', fontSize: 15, color: 'var(--text)', background: '#fff',
}
const consent: React.CSSProperties = { display: 'flex', gap: 8, alignItems: 'flex-start', fontSize: 12, color: 'var(--text-muted)', lineHeight: 1.5 }
const cLink: React.CSSProperties = { color: 'var(--brand)', fontWeight: 700 }
