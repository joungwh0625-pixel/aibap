import { useEffect, useMemo, useRef, useState } from 'react'
import { track } from '../../lib/ga'
import { Link, useNavigate } from 'react-router-dom'
import { Ruler, ChevronLeft, Calculator, FlaskConical, CalendarDays, AlertTriangle } from 'lucide-react'
import { useChild } from '../../lib/childStore'
import { todayISO } from '../../lib/week'
import { daysBetweenISO, isValidYmd, growthPercentile, lmsAt, MAX_DAYS, PLAUSIBLE, type Sex } from '../../lib/growth'
import { WHO_WEIGHT, WHO_LENGTH } from '../../data/growthLms'
import { useMeta } from '../../lib/meta'

// 성장 백분위 계산기 [G0: D1 24개월 컷·D2 밴드·D3 static·D6 가드 3종·D9 카피 계약]
// 데이터 = WHO 표준(한국 2017 성장도표가 0~24개월 구간에 채택한 그 기준) — qa/growth-verify.cjs 전수 검증

const fmtKg = (n: number) => `${n.toFixed(1)}kg`
const fmtCm = (n: number) => `${n.toFixed(1)}cm`

export default function GrowthCalculator() {
  const nav = useNavigate()
  const child = useChild()
  useMeta({
    title: '아기 성장 백분위 계산기 — 키·몸무게 또래 비교(0~24개월) | 아이밥',
    description: '아기 몸무게·키가 또래 100명 중 몇 번째인지 계산해 드려요. WHO 성장 표준(한국 영유아 검진과 같은 기준, 0~24개월) 기반 백분위와 월령별 평균 몸무게·키 표까지.',
    path: '/tools/growth-percentile',
  })
  const today = todayISO()
  const [sex, setSex] = useState<Sex | null>(null)
  const [manual, setManual] = useState(false)
  const [y, setY] = useState(''); const [m, setM] = useState(''); const [d, setD] = useState('')
  const [measure, setMeasure] = useState(today)
  const [wt, setWt] = useState(''); const [len, setLen] = useState('')
  const years = Array.from({ length: 4 }, (_, i) => String(new Date().getFullYear() - i))

  const dateInvalid = !!(y && m && d) && !isValidYmd(Number(y), Number(m), Number(d)) // 2/31 등 롤오버 차단 [G1 ★]
  const birthISO = useMemo(() => {
    if (child && !manual) return child.birthDate
    if (y && m && d && !dateInvalid) return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`
    return null
  }, [child, manual, y, m, d, dateInvalid])

  const ageDays = birthISO && measure ? daysBetweenISO(birthISO, measure) : null
  const num = (s: string) => { const v = parseFloat(s.replace(',', '.')); return Number.isFinite(v) && v > 0 ? v : null }
  const wtNum = num(wt); const lenNum = num(len)

  // 가드 3종 — 클램프 금지, 차단·안내 [G0 D6]
  const err = dateInvalid ? '존재하지 않는 날짜예요. 생년월일을 확인해 주세요.'
    : ageDays === null ? null
    : ageDays < 0 ? '측정일이 생년월일보다 빨라요.'
    : measure > today ? '측정일이 미래예요. 오늘까지의 날짜를 넣어주세요.'
    : ageDays > MAX_DAYS ? '이 계산기는 만 24개월(730일)까지의 WHO 표준을 사용해요. 그 이후는 영유아 건강검진 결과를 참고해 주세요.'
    : null
  const softWarn = (wtNum && (wtNum < PLAUSIBLE.weight[0] || wtNum > PLAUSIBLE.weight[1])) || (lenNum && (lenNum < PLAUSIBLE.length[0] || lenNum > PLAUSIBLE.length[1]))

  const ready = sex && ageDays !== null && !err && (wtNum || lenNum)
  const rWt = ready && wtNum ? growthPercentile('weight', sex, ageDays, wtNum) : null
  const rLen = ready && lenNum ? growthPercentile('length', sex, ageDays, lenNum) : null
  const sexLabel = sex === 'boy' ? '남아' : '여아'
  // 결과가 처음 나왔을 때 한 번만 센다. 키·몸무게·생일은 보내지 않는다
  const tracked = useRef(false)
  useEffect(() => { if ((rWt || rLen) && !tracked.current) { tracked.current = true; track('tool_calculate', { tool_name: 'growth_percentile', from_profile: !!(child && !manual) }) } }, [!!(rWt || rLen)]) // eslint-disable-line

  // 전월령 중앙값 표 — 입력 전에도 상시 렌더 [G0 D8·5a]
  const medianRows = useMemo(() => Array.from({ length: 25 }, (_, mo) => {
    const day = Math.min(730, Math.round(30.4375 * mo))
    return {
      mo,
      bw: lmsAt(WHO_WEIGHT.boy, day)[1], bl: lmsAt(WHO_LENGTH.boy, day)[1],
      gw: lmsAt(WHO_WEIGHT.girl, day)[1], gl: lmsAt(WHO_LENGTH.girl, day)[1],
    }
  }), [])

  const resultCard = (label: string, r: NonNullable<typeof rWt>, unit: 'kg' | 'cm', small: string, big: string) => (
    <div className="tool-result" role="status" style={{ marginTop: 10 }}>
      {r.band ? (
        <>
          <p className="tr-main">{label} 백분위 <b>{r.band === 'low' ? '1 미만' : '99 초과'}</b></p>
          <p className="tr-sub" style={{ color: 'var(--danger)' }}>
            <AlertTriangle size={13} style={{ verticalAlign: '-2px' }} /> 또래 범위에서 많이 벗어나 있어요. 측정값을 다시 확인하고, 맞다면 성장 추이를 소아과 전문의와 상담해 보세요.
          </p>
        </>
      ) : (
        <>
          <p className="tr-main">{label} <b>{r.pct}백분위</b> — 또래 {sexLabel} 100명을 {small} 순으로 세우면 약 <b>{r.pct}번째</b></p>
          <p className="tr-sub">
            {r.pct > 75 ? `${big} 편이에요.` : r.pct < 25 ? `${small} 편이에요.` : '중간 범위예요.'} 이 월령 또래 중앙값은 <b>{unit === 'kg' ? fmtKg(r.median) : fmtCm(r.median)}</b>.
            {' '}백분위는 줄 세운 위치일 뿐, 넓은 범위가 모두 건강한 성장이에요.
          </p>
        </>
      )}
    </div>
  )

  return (
    <div className="tool-page">
      <div className="headerbar">
        <button className="h-back" onClick={() => (history.length > 1 ? nav(-1) : nav('/'))} aria-label="뒤로"><ChevronLeft size={24} /></button>
        <span className="h-title">성장 백분위 계산기</span>
      </div>
      <h1 className="tool-title"><Ruler size={22} style={{ color: 'var(--brand)', verticalAlign: '-4px' }} /> 아기 성장 백분위 계산기</h1>
      <p className="tool-lead">
        우리 아기 몸무게·키가 <b>또래 100명 중 몇 번째</b>인지 계산해 드려요. 기준은 <b>WHO 아동 성장 표준</b> —
        한국 영유아 건강검진(2017 소아청소년 성장도표)이 0~24개월 구간에 채택한 것과 같은 기준이에요.
      </p>
      <p style={{ fontSize: 12.5, color: 'var(--warn, #b45309)', lineHeight: 1.6, margin: '0 0 12px' }}>
        ⚠️ 만삭(37주 이상) 출생 기준이에요. <b>이른둥이(조산아)는 교정 연령을 반영하지 않아</b> 백분위가 실제보다 낮게 나올 수 있어요 — 검진 기관과 상의해 주세요.
      </p>

      {/* 입력 */}
      <div className="tool-card" aria-label="아기 정보 입력">
        <p style={{ margin: '0 0 6px', fontSize: 12.5, fontWeight: 800, color: 'var(--text-muted)' }}>성별</p>
        <div style={{ display: 'flex', gap: 6 }}>
          <button className={`chip ${sex === 'boy' ? 'on' : ''}`} aria-pressed={sex === 'boy'} onClick={() => setSex('boy')}>남아</button>
          <button className={`chip ${sex === 'girl' ? 'on' : ''}`} aria-pressed={sex === 'girl'} onClick={() => setSex('girl')}>여아</button>
        </div>

        <p style={{ margin: '12px 0 6px', fontSize: 12.5, fontWeight: 800, color: 'var(--text-muted)' }}>생년월일</p>
        {(!child || manual) ? (
          <>
            <div className="tool-selects">
              <select aria-label="출생 연도" value={y} onChange={(e) => setY(e.target.value)}><option value="">연도</option>{years.map((v) => <option key={v} value={v}>{v}년</option>)}</select>
              <select aria-label="출생 월" value={m} onChange={(e) => setM(e.target.value)}><option value="">월</option>{Array.from({ length: 12 }, (_, i) => String(i + 1)).map((v) => <option key={v} value={v}>{v}월</option>)}</select>
              <select aria-label="출생 일" value={d} onChange={(e) => setD(e.target.value)}><option value="">일</option>{Array.from({ length: 31 }, (_, i) => String(i + 1)).map((v) => <option key={v} value={v}>{v}일</option>)}</select>
            </div>
            {child && <button className="tool-link" style={{ background: 'none', border: 'none', marginTop: 8 }} onClick={() => setManual(false)}>← {child.name ?? '우리 아이'} 정보로</button>}
          </>
        ) : (
          <p style={{ fontSize: 13, margin: 0 }}>등록된 <b>{child.name ?? '우리 아이'}</b> ({child.birthDate}) 기준 <button className="tool-link" style={{ background: 'none', border: 'none', display: 'inline' }} onClick={() => setManual(true)}>다른 날짜로</button></p>
        )}

        <p style={{ margin: '12px 0 6px', fontSize: 12.5, fontWeight: 800, color: 'var(--text-muted)' }}>측정일</p>
        <input type="date" value={measure} max={today} onChange={(e) => setMeasure(e.target.value || today)} aria-label="측정일"
          style={{ height: 40, border: '1px solid var(--border-strong)', borderRadius: 10, padding: '0 10px', fontSize: 13.5, width: 170, background: 'var(--surface)' }} />

        <div style={{ display: 'flex', gap: 10, marginTop: 12 }}>
          <label style={{ fontSize: 12.5, fontWeight: 800, color: 'var(--text-muted)', flex: 1 }}>몸무게 (kg)
            <input type="text" inputMode="decimal" placeholder="예: 8.4" value={wt} onChange={(e) => setWt(e.target.value)} aria-label="몸무게 kg"
              style={{ display: 'block', marginTop: 4, height: 40, border: '1px solid var(--border-strong)', borderRadius: 10, padding: '0 10px', fontSize: 13.5, width: '100%', background: 'var(--surface)' }} />
          </label>
          <label style={{ fontSize: 12.5, fontWeight: 800, color: 'var(--text-muted)', flex: 1 }}>키 (cm)
            <input type="text" inputMode="decimal" placeholder="예: 70.5" value={len} onChange={(e) => setLen(e.target.value)} aria-label="키 cm"
              style={{ display: 'block', marginTop: 4, height: 40, border: '1px solid var(--border-strong)', borderRadius: 10, padding: '0 10px', fontSize: 13.5, width: '100%', background: 'var(--surface)' }} />
          </label>
        </div>
      </div>

      {err && <p className="tool-err" role="alert">{err}</p>}
      {!err && softWarn && <p className="tool-err" role="alert" style={{ background: 'var(--warn-bg, #fff4e5)', color: '#9a5b00' }}>입력값이 일반적인 범위를 벗어나요. 단위(kg·cm)와 숫자를 다시 확인해 주세요.</p>}
      {!err && (wtNum || lenNum) && (!sex || !birthISO) && (
        <p style={{ fontSize: 12.5, color: 'var(--text-muted)', margin: '8px 0 0' }}>
          {!sex ? '성별을 선택하면 백분위를 계산해 드려요. (남아·여아 기준 곡선이 달라요)' : '생년월일을 선택해 주세요.'}
        </p>
      )}

      {rWt && resultCard('몸무게', rWt, 'kg', '가벼운', '무거운')}
      {rLen && resultCard('키', rLen, 'cm', '작은', '큰')}
      {(rWt || rLen) && (
        <p style={{ fontSize: 12, color: 'var(--text-faint)', margin: '8px 0 0', lineHeight: 1.6 }}>
          몸무게 백분위는 몸집의 위치일 뿐 <b>비만·저체중 판정이 아니에요</b>. 한 번의 측정보다 <b>시간에 따른 곡선의 흐름</b>이 중요해요.
        </p>
      )}

      {/* 전월령 중앙값 표 — 상시 렌더(SEO 본문) [G0 D8] */}
      <h2 className="tool-h2">월령별 평균(중앙값) 몸무게·키 표</h2>
      <p style={{ fontSize: 12.5, color: 'var(--text-muted)', margin: '0 0 8px' }}>WHO 표준 50백분위(중앙값) 기준. 우리 아기가 이 값과 달라도 넓은 범위가 모두 건강한 성장이에요.</p>
      <div style={{ overflowY: 'auto', maxHeight: 420, border: '1px solid var(--border-soft)', borderRadius: 12 }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12.5 }}>
          <thead><tr style={{ position: 'sticky', top: 0, background: 'var(--surface-alt)' }}>
            <th style={thS}>월령</th><th style={thS}>남아 몸무게</th><th style={thS}>남아 키</th><th style={thS}>여아 몸무게</th><th style={thS}>여아 키</th></tr></thead>
          <tbody>
            {medianRows.map((r) => (
              <tr key={r.mo} style={{ borderTop: '1px solid var(--border-soft)' }}>
                <td style={{ ...tdS, fontWeight: 700 }}>{r.mo}개월</td>
                <td style={tdS}>{fmtKg(r.bw)}</td><td style={tdS}>{fmtCm(r.bl)}</td>
                <td style={tdS}>{fmtKg(r.gw)}</td><td style={tdS}>{fmtCm(r.gl)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <h2 className="tool-h2">백분위, 이렇게 읽어요</h2>
      <div className="tool-card">
        <p style={{ margin: '0 0 6px' }}><b>백분위</b>는 같은 월령·성별 아기 100명을 줄 세웠을 때의 위치예요. 60백분위 몸무게 = 가벼운 아기부터 세서 60번째쯤.</p>
        <p style={{ margin: '0 0 6px' }}>3~97백분위 사이의 <b>넓은 범위가 모두 건강한 성장</b>이에요. 또래보다 작다고 문제가 아니고, 꾸준히 자기 곡선을 따라가는지가 핵심이에요.</p>
        <p style={{ margin: '0 0 6px' }}>24개월 미만은 <b>눕혀서 잰 키</b>가 기준이에요. 집에서 잰 키는 오차가 크니 정확한 값은 검진(병원·보건소) 측정을 권해요.</p>
        <p style={{ margin: 0 }}>모유 수유 기준의 표준이라, 분유 수유 아기는 후반부 몸무게 백분위가 다소 높게 나오는 경향이 있어요.</p>
      </div>

      {!child && (
        <div className="tool-card" style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
          <CalendarDays size={20} style={{ color: 'var(--brand)', flexShrink: 0 }} />
          <p style={{ margin: 0, fontSize: 13.5 }}>아이를 등록하면 생년월일이 자동으로 들어가요. <Link to="/onboarding" className="tool-link" style={{ display: 'inline' }}>아이 등록하기</Link></p>
        </div>
      )}
      <div className="tr-ctas" style={{ marginTop: 4 }}>
        <Link className="btn ghost" style={ctaStyle} to="/tools/baby-food-stage"><Calculator size={15} /> 이유식 시기 계산기</Link>
        <Link className="btn ghost" style={ctaStyle} to="/tools/allergy-roadmap"><FlaskConical size={15} /> 알러지 도입 로드맵</Link>
      </div>

      <p className="tool-disclaimer">
        ⓘ 이 계산기는 참고용이며 <b>의학적 진단이 아니에요</b>. 백분위가 낮거나 높다는 것만으로 문제가 되지 않지만,
        1백분위 미만·99백분위 초과이거나 곡선을 크게 이탈하는 변화가 보이면 소아과 전문의와 상담하세요.
        기준: WHO Child Growth Standards(0~24개월 · 한국 2017 소아청소년 성장도표 채택 구간).
      </p>
    </div>
  )
}

const thS: React.CSSProperties = { textAlign: 'left', padding: '7px 10px', fontSize: 11.5, color: 'var(--text-faint)', whiteSpace: 'nowrap' }
const tdS: React.CSSProperties = { padding: '6px 10px', whiteSpace: 'nowrap' }
const ctaStyle: React.CSSProperties = { width: 'auto', padding: '0 16px', height: 40, textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 13.5 }
