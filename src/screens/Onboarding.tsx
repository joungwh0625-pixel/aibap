import { useEffect, useRef, useState } from 'react'
import { useNavigate, useSearchParams, useLocation, Navigate } from 'react-router-dom'
import type { Allergen } from '../data/types'
import { useAllergens, allergenGroups } from '../lib/allergens'
import { setChild, addChild, useChild } from '../lib/childStore'
import { track } from '../lib/ga'
import { useAuth, useAuthReady } from '../lib/authStore'
import { monthsFromBirth, kstToday } from '../lib/monthStage'

const pad = (n: number) => String(n).padStart(2, '0')
// 내부 경로만 허용(오픈리다이렉트·//evil·/login 루프 차단) [G1d-D4]
const safePath = (raw: string, fallback = '/') =>
  raw.startsWith('/') && !raw.startsWith('//') && !raw.startsWith('/login') ? raw : fallback

export default function Onboarding() {
  const nav = useNavigate()
  const loc = useLocation()
  const session = useAuth()
  const ready = useAuthReady()
  const child = useChild()
  const [sp] = useSearchParams()
  const editMode = sp.get('edit') === '1'
  const addMode = sp.get('add') === '1' // 다자녀: 새 아이 추가(기존 아이 프리필·수정 안 함) [0023]

  const today = kstToday()
  const curYear = today.getFullYear()

  const [name, setName] = useState('')
  const [year, setYear] = useState<number | ''>('')
  const [month, setMonth] = useState<number | ''>('')
  const [day, setDay] = useState<number | ''>('')
  const [allergies, setAllergies] = useState<Allergen[]>([])
  const allergenDefs = useAllergens() // DB 22종 — 로드 실패 시 정적 8종 폴백(#11)
  const prefilled = useRef(false)

  // [G1d-D2/D8] 기존 아이가 (비동기)로드되면 폼 프리필 1회 — 빈 폼 저장으로 덮어쓰기 방지. add 모드는 빈 폼 유지
  useEffect(() => {
    if (addMode || prefilled.current || !child) return
    prefilled.current = true
    const [y, m, d] = child.birthDate.split('-').map(Number)
    setName(child.name ?? ''); setYear(y || ''); setMonth(m || ''); setDay(d || ''); setAllergies(child.allergies)
  }, [child])

  // returnTo: 안전 경로 + /onboarding 계열이면 홈으로 정규화(재진입 루프 방지) [G1d-D3]
  const rawReturn = sp.get('returnTo') || '/'
  const safeReturn = safePath(rawReturn, '/')
  const returnTo = safeReturn.startsWith('/onboarding') ? '/' : safeReturn
  const years = Array.from({ length: 8 }, (_, i) => curYear - i) // 최근 8년(0~7세)
  const maxDay = (y: number, m: number) => (y && m ? new Date(y, m, 0).getDate() : 31)
  const daysInMonth = maxDay(Number(year), Number(month))

  const birth = year && month && day ? `${year}-${pad(Number(month))}-${pad(Number(day))}` : ''
  const todayStr = `${curYear}-${pad(today.getMonth() + 1)}-${pad(today.getDate())}`
  // [G1b-상] round-trip 검증: Date로 재구성해 원래 값과 같아야 유효(2월 31일 등 차단)
  const validDate = !!(year && month && day) && (() => {
    const d = new Date(Number(year), Number(month) - 1, Number(day))
    return d.getFullYear() === Number(year) && d.getMonth() === Number(month) - 1 && d.getDate() === Number(day)
  })()
  const valid = validDate && birth <= todayStr
  const months = valid ? monthsFromBirth(birth) : null

  const toggle = (a: Allergen) =>
    setAllergies((cur) => (cur.includes(a) ? cur.filter((x) => x !== a) : [...cur, a]))

  const save = async () => {
    if (!valid) return
    if (addMode) {
      const err = await addChild({ name: name.trim() || undefined, birthDate: birth, allergies })
      if (err) { alert('아이 추가에 실패했어요. 잠시 후 다시 시도해 주세요.'); return }
    } else {
      await setChild({ name: name.trim() || undefined, birthDate: birth, allergies })
    }
    // 아이의 이름·생일은 보내지 않는다. 알러지를 골랐는지만 개수로 남긴다
    track('child_profile_complete', { mode: addMode ? 'add' : 'first', allergy_count: allergies.length })
    nav(returnTo, { replace: true }) // [G1b-중] 가입→온보딩 후 요청했던 곳으로 복귀
  }
  const skip = () => nav(returnTo, { replace: true })

  // [G1d-D1] 인증 판정 완료 전엔 리다이렉트 보류(유효 세션 오판·새로고침 튕김 방지)
  if (!ready) return <div className="onboarding-wrap"><p style={{ color: 'var(--text-faint)', padding: '40px 0', textAlign: 'center' }}>불러오는 중…</p></div>
  // 아이 정보 = 개인화 데이터 → 회원 전용. 비로그인 시 로그인(원래 전체 경로 보존) [위스키 7/16, D5]
  if (!session) {
    return <Navigate to={`/login?returnTo=${encodeURIComponent(loc.pathname + loc.search)}`} replace />
  }

  return (
    <div className="onboarding-wrap">
      <div style={{ height: 5, borderRadius: 3, background: 'var(--border-soft)', overflow: 'hidden', marginBottom: 24 }}>
        <div style={{ height: '100%', width: editMode ? '100%' : '55%', background: 'var(--brand)' }} />
      </div>

      <h1 style={{ fontSize: 21, margin: '0 0 6px', color: 'var(--text)', letterSpacing: '-0.4px' }}>
        {addMode ? '아이 추가' : editMode ? '아이 정보 수정' : '아이 정보를 알려주세요'}
      </h1>
      <p style={{ fontSize: 13.5, color: 'var(--text-muted)', margin: '0 0 24px' }}>
        연령과 알러지에 맞춘 레시피를 추천해 드려요.
      </p>

      <label style={labelStyle} htmlFor="child-name">아이 애칭 <span style={{ color: 'var(--text-faint)', fontWeight: 500 }}>(선택)</span></label>
      <input id="child-name" type="text" value={name} maxLength={12} placeholder="예: 콩이" aria-label="아이 애칭"
        onChange={(e) => setName(e.target.value)} style={inputStyle} />

      <label style={{ ...labelStyle, marginTop: 22 }}>아이 생년월일</label>
      <div style={{ display: 'flex', gap: 8 }}>
        <select aria-label="출생 연도" value={year} onChange={(e) => { const y = Number(e.target.value) || ''; setYear(y); if (day && month && Number(day) > maxDay(Number(y), Number(month))) setDay('') }} style={{ ...selectStyle, flex: 1.3 }}>
          <option value="">연도</option>
          {years.map((y) => <option key={y} value={y}>{y}년</option>)}
        </select>
        <select aria-label="출생 월" value={month} onChange={(e) => { const m = Number(e.target.value) || ''; setMonth(m); if (day && Number(day) > maxDay(Number(year), Number(m))) setDay('') }} style={{ ...selectStyle, flex: 1 }}>
          <option value="">월</option>
          {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => <option key={m} value={m}>{m}월</option>)}
        </select>
        <select aria-label="출생 일" value={day} onChange={(e) => setDay(Number(e.target.value) || '')} style={{ ...selectStyle, flex: 1 }}>
          <option value="">일</option>
          {Array.from({ length: daysInMonth }, (_, i) => i + 1).map((d) => <option key={d} value={d}>{d}일</option>)}
        </select>
      </div>
      {months !== null && (
        <p style={{ fontSize: 12.5, color: 'var(--brand-strong)', margin: '8px 2px 0', fontWeight: 600 }}>
          {name ? `${name} · ` : ''}만 {months}개월{months < 4 ? ' · 이유식 시작 전이에요' : ''}
        </p>
      )}
      {birth && !valid && <p style={{ fontSize: 12.5, color: 'var(--danger)', margin: '8px 2px 0' }}>미래 날짜는 선택할 수 없어요.</p>}

      <label style={{ ...labelStyle, marginTop: 26 }}>알러지 <span style={{ color: 'var(--text-faint)', fontWeight: 500 }}>(복수 선택 가능)</span></label>
      {allergenDefs === null ? (
        <p style={{ fontSize: 13, color: 'var(--text-faint)', margin: '4px 0' }}>알러지 목록 불러오는 중…</p>
      ) : (
        // 그룹핑(22종 스캔성, #11). 비활성인데 선택된 키는 그룹 소멸과 무관하게 별도 노출 — 해제 보장 [G1 #8]
        (() => {
          const groups = allergenGroups(allergenDefs)
          const shown = new Set(groups.flatMap((g) => g.items.map((i) => i.key)))
          const orphanKeys = allergies.filter((k) => !shown.has(k))
          return (
            <>
              {groups.map((g) => (
                <div key={g.grp} style={{ marginTop: 8 }}>
                  <span style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--text-faint)' }}>{g.grp}</span>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 4 }}>
                    {g.items.map((a) => (
                      <button key={a.key} className={`chip ${allergies.includes(a.key) ? 'on' : ''}`} aria-pressed={allergies.includes(a.key)} onClick={() => toggle(a.key)}>
                        {a.label}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
              {orphanKeys.length > 0 && (
                <div style={{ marginTop: 8 }}>
                  <span style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--text-faint)' }}>기존 선택(현재 미제공 항목)</span>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 4 }}>
                    {orphanKeys.map((k) => {
                      const def = allergenDefs.find((d) => d.key === k)
                      return (
                        <button key={k} className="chip on" aria-pressed onClick={() => toggle(k)}>
                          {def?.label ?? '기타 성분'}
                        </button>
                      )
                    })}
                  </div>
                </div>
              )}
            </>
          )
        })()
      )}

      <div style={{ flex: 1 }} />
      <button className="btn" disabled={!valid || allergenDefs === null} onClick={save} style={{ marginTop: 28 }}>
        {editMode ? '저장' : allergenDefs === null ? '불러오는 중…' : '다음'}
      </button>
      {!editMode && (
        <button onClick={skip} style={{ background: 'none', border: 'none', color: 'var(--text-faint)', fontSize: 13.5, padding: '14px', marginTop: 4 }}>
          나중에 할게요 · 둘러보기
        </button>
      )}
    </div>
  )
}

const labelStyle: React.CSSProperties = { fontSize: 13, fontWeight: 700, color: 'var(--text-muted)', display: 'block', marginBottom: 8 }
const inputStyle: React.CSSProperties = {
  width: '100%', height: 48, borderRadius: 'var(--r-field)', border: '1px solid var(--border-strong)',
  padding: '0 14px', fontSize: 15, color: 'var(--text)', background: '#fff',
}
const selectStyle: React.CSSProperties = { ...inputStyle, padding: '0 10px', appearance: 'auto' }
