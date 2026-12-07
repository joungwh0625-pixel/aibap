import { useEffect, useMemo, useRef, useState } from 'react'
import { track } from '../../lib/ga'
import { Link, useNavigate } from 'react-router-dom'
import { Calculator, FlaskConical, CalendarDays, ChevronRight, ChevronDown, ChevronLeft, Check } from 'lucide-react'
import type { MonthStage, Recipe } from '../../data/types'
import { STAGES } from '../../data/constants'
import { kstToday, monthsFromBirth, stageOf } from '../../lib/monthStage'
import { isValidYmd } from '../../lib/growth'
import { listRecipes } from '../../lib/db'
import { useChild } from '../../lib/childStore'
import { roadmapByStage } from '../../data/allergyRoadmap'
import { Thumb } from '../../components/ui'
import { useMeta } from '../../lib/meta'

// 이유식 시기 계산기 v2 [7/18 위스키 QC: 등록 아이 무시·단계표 정보중복]
// — 등록 아이는 무입력 즉시 결과 · 킬러 아웃풋 = "생일 기준 5단계 일정표" · 단계 상세는 현재만 펼친 아코디언(+인기 레시피 실연결)

const BOUNDARY_M: Record<MonthStage, number> = { early: 4, mid: 7, late: 10, complete: 13, toddler: 19 }
const GUIDE: Record<MonthStage, { texture: string; meals: string; tip: string }> = {
  early: { texture: '곱게 갈아 묽게 흘러내리는 미음(10배죽)', meals: '하루 1끼 + 수유 병행', tip: '쌀미음으로 시작해 소고기·채소를 한 가지씩. 새 재료는 한 번에 하나, 3일 간격으로 오전에.' },
  mid: { texture: '곱게 다진 부드러운 죽(7배죽)', meals: '하루 2끼 + 수유 병행', tip: '노른자·두부·흰살생선 등 단백질을 본격 도입해요. 덩어리는 아주 잘게.' },
  late: { texture: '잘게 썬 무른 덩어리가 있는 진밥', meals: '하루 3끼 + 간식 1회', tip: '잇몸으로 으깰 수 있는 크기가 기준. 식사 리듬을 어른과 비슷하게 맞춰가요.' },
  complete: { texture: '진밥에서 일반 밥으로, 유아 반찬', meals: '하루 3끼 + 간식 1~2회', tip: '간은 최소한으로. 스스로 먹는 연습(핑거푸드·숟가락)을 늘려주세요.' },
  toddler: { texture: '순한 간의 유아식 한 그릇', meals: '하루 3끼 + 간식 2회', tip: '가족 식사와 비슷해지지만 짠맛·단맛은 절제. 다양한 식감 경험이 편식 예방에 좋아요.' },
}
const fmt = (d: Date) => `${d.getFullYear()}.${d.getMonth() + 1}.${d.getDate()}`
const stageStart = (birth: Date, stage: MonthStage) => { const d = new Date(birth); d.setMonth(d.getMonth() + BOUNDARY_M[stage]); return d }

export default function StageCalculator() {
  const nav = useNavigate()
  const child = useChild()
  useMeta({
    title: '이유식 시기 계산기 — 초기·중기·후기 언제부터? | 아이밥',
    description: '아기 생년월일만 넣으면 초기·중기·후기·완료기·유아식 시작일을 전부 날짜로 계산해 드려요. 단계별 하루 끼니 수·질감 가이드와 월령별 레시피까지.',
    path: '/tools/baby-food-stage',
  })
  const now = kstToday()
  const [y, setY] = useState('')
  const [m, setM] = useState('')
  const [d, setD] = useState('')
  const [manual, setManual] = useState(false) // 등록 아이 있어도 다른 날짜로 계산
  const years = Array.from({ length: 4 }, (_, i) => String(now.getFullYear() - i))

  // 등록 아이 우선 — 무입력 즉시 결과 [QC #1]
  const birthISO = useMemo(() => {
    if (child && !manual) return child.birthDate
    if (y && m && d) return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`
    return null
  }, [child, manual, y, m, d])

  const r = useMemo(() => {
    if (!birthISO) return null
    const [by, bm, bd] = birthISO.split('-').map(Number)
    if (!isValidYmd(by, bm, bd)) return { error: '존재하지 않는 날짜예요. 생년월일을 확인해 주세요.' } as const // 2/31 롤오버 차단 [G1 ★ 승계]
    const birth = new Date(birthISO + 'T00:00:00')
    if (isNaN(birth.getTime()) || birth > now) return { error: '생년월일을 확인해 주세요.' } as const
    const months = monthsFromBirth(birthISO, now)
    return { birth, months, stage: stageOf(birthISO, now), preStart: months < 4 } as const
  }, [birthISO, now])

  // 결과가 처음 나왔을 때 한 번만 센다(값을 고칠 때마다 세지 않는다). 생일은 보내지 않는다
  const tracked = useRef(false)
  useEffect(() => { if (r && !('error' in r) && !tracked.current) { tracked.current = true; track('tool_calculate', { tool_name: 'baby_food_stage', from_profile: !!(child && !manual) }) } }, [r]) // eslint-disable-line

  const [open, setOpen] = useState<MonthStage | null>(null)
  useEffect(() => { if (r && !('error' in r)) setOpen(r.preStart ? 'early' : r.stage) }, [r && !('error' in r) ? r.stage : null])

  return (
    <div className="tool-page">
      {/* 뒤로가기 헤더 — 로드맵과 동일 패턴 [GH 7/18 #3] */}
      <div className="headerbar">
        <button className="h-back" onClick={() => (history.length > 1 ? nav(-1) : nav('/'))} aria-label="뒤로"><ChevronLeft size={24} /></button>{/* 검색 직유입(히스토리 無)이면 홈으로 [G1 P2] */}
        <span className="h-title">이유식 시기 계산기</span>
      </div>
      <h1 className="tool-title"><Calculator size={22} style={{ color: 'var(--brand)', verticalAlign: '-4px' }} /> 이유식 시기 계산기</h1>
      <p className="tool-lead">
        이유식은 보통 <b>생후 4~6개월</b> 사이, 아기가 목을 가누고 어른 식사에 관심을 보일 때 시작해요.
        생년월일을 넣으면 <b>초기부터 유아식까지 전 단계 시작일</b>을 우리 아이 날짜로 계산해 드립니다.
      </p>

      {/* 입력 — 등록 아이 있으면 접힘 [QC #1] */}
      {(!child || manual) && (
        <div className="tool-card" aria-label="생년월일 입력">
          <div className="tool-selects">
            <select aria-label="출생 연도" value={y} onChange={(e) => setY(e.target.value)}>
              <option value="">연도</option>{years.map((v) => <option key={v} value={v}>{v}년</option>)}
            </select>
            <select aria-label="출생 월" value={m} onChange={(e) => setM(e.target.value)}>
              <option value="">월</option>{Array.from({ length: 12 }, (_, i) => String(i + 1)).map((v) => <option key={v} value={v}>{v}월</option>)}
            </select>
            <select aria-label="출생 일" value={d} onChange={(e) => setD(e.target.value)}>
              <option value="">일</option>{Array.from({ length: 31 }, (_, i) => String(i + 1)).map((v) => <option key={v} value={v}>{v}일</option>)}
            </select>
          </div>
          {child && <button className="tool-link" style={{ background: 'none', border: 'none', marginTop: 10 }} onClick={() => setManual(false)}>← {child.name ?? '우리 아이'} 정보로 계산</button>}
        </div>
      )}
      {child && !manual && (
        <p style={{ fontSize: 12.5, color: 'var(--text-faint)', margin: '0 0 4px' }}>
          등록된 <b>{child.name ?? '우리 아이'}</b> 생년월일 기준이에요. <button className="tool-link" style={{ background: 'none', border: 'none', display: 'inline' }} onClick={() => setManual(true)}>다른 날짜로 계산</button>
        </p>
      )}

      {r && 'error' in r && <p className="tool-err" role="alert">{r.error}</p>}

      {r && !('error' in r) && (
        <>
          {/* 헤드라인 결과 */}
          <div className="tool-result" role="status" style={{ marginTop: 10 }}>
            {r.preStart ? (
              <>
                <p className="tr-main">{child && !manual ? `${child.name ?? '우리 아이'}는 ` : ''}지금 <b>{r.months}개월</b> — 이유식 시작 전이에요.</p>
                <p className="tr-sub">초기 시작 권장 시기: <b>{fmt(stageStart(r.birth, 'early'))} ~ {fmt(stageStart(r.birth, 'mid'))}</b> 사이. 아래 일정표로 전체 흐름을 미리 봐두세요.</p>
              </>
            ) : (
              <p className="tr-main">{child && !manual ? `${child.name ?? '우리 아이'}는 ` : ''}지금 <b>{r.months}개월</b> · <b>{STAGES.find((s) => s.key === r.stage)?.label}</b> 단계예요.</p>
            )}
          </div>

          {/* 킬러 아웃풋: 우리 아이 이유식 일정표 [QC #2] */}
          <h2 className="tool-h2">우리 아이 이유식 일정표</h2>
          <div className="tl">
            {STAGES.map((s) => {
              const start = stageStart(r.birth, s.key)
              const NEXT_M: Record<MonthStage, number> = { early: 7, mid: 10, late: 13, complete: 19, toddler: 999 }
              const isPast = !r.preStart && NEXT_M[s.key] <= r.months // 단계 길이 하드코딩(+3) 오류 — 완료기 6개월 [최종QC P2]
              const isNow = !r.preStart && r.stage === s.key
              const dday = Math.ceil((start.getTime() - now.getTime()) / 86400000)
              return (
                <div key={s.key} className={`tl-row ${isNow ? 'now' : ''} ${isPast ? 'past' : ''}`}>
                  <span className="tl-dot">{isPast ? <Check size={12} /> : isNow ? '●' : ''}</span>
                  <span className="tl-stage"><b>{s.label}</b> <span className="tool-months">{s.months}</span></span>
                  <span className="tl-date">
                    {isNow ? '진행 중' : isPast ? '지남' : <>{fmt(start)} <b>D-{dday}</b></>}
                  </span>
                </div>
              )
            })}
          </div>

          <div className="tr-ctas" style={{ marginTop: 12 }}>
            <Link className="btn" style={ctaStyle} to={`/explore?stage=${r.preStart ? 'early' : r.stage}`}>
              {STAGES.find((s) => s.key === (r.preStart ? 'early' : r.stage))?.label} 레시피 보기 <ChevronRight size={15} />
            </Link>
            <Link className="btn ghost" style={ctaStyle} to="/tools/allergy-roadmap"><FlaskConical size={15} /> 재료 도입 순서 보기</Link>
            <Link className="btn ghost" style={ctaStyle} to="/tools/topping-guide">토핑이유식 가이드 <ChevronRight size={15} /></Link>
            <Link className="btn ghost" style={ctaStyle} to="/tools/growth-percentile">성장 백분위 계산기 <ChevronRight size={15} /></Link>
          </div>
        </>
      )}

      {/* 단계별 가이드 — 현재 단계만 펼침, 나머지 접힘(본문은 DOM 유지 = SEO) [QC #3] */}
      <h2 className="tool-h2">단계별 가이드</h2>
      {STAGES.map((s) => {
        const isOpen = open === s.key
        const foods = s.key === 'early' || s.key === 'mid' || s.key === 'late' ? roadmapByStage(s.key) : []
        return (
          <section key={s.key} className={`tool-acc ${isOpen ? 'open' : ''}`}>
            <button className="tool-acc-head" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : s.key)}>
              <b>{s.label}</b> <span className="tool-months">{s.months} · {GUIDE[s.key].meals}</span>
              <ChevronDown size={16} style={{ marginLeft: 'auto', transform: isOpen ? 'rotate(180deg)' : undefined, transition: 'transform .15s' }} />
            </button>
            <div className="tool-acc-body" style={isOpen ? undefined : { display: 'none' }}>
              <p><b>질감</b> · {GUIDE[s.key].texture}</p>
              <p>{GUIDE[s.key].tip}</p>
              {foods.length > 0 && <p><b>이 단계 새 재료</b> · {foods.map((f) => f.name).join(', ')}</p>}
              <StageRecipes stage={s.key} active={isOpen} />
              <Link to={`/explore?stage=${s.key}`} className="tool-link">{s.label} 레시피 전체 보기 <ChevronRight size={13} /></Link>
            </div>
          </section>
        )
      })}

      {!child && (
        <div className="tool-card" style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
          <CalendarDays size={20} style={{ color: 'var(--brand)', flexShrink: 0 }} />
          <p style={{ margin: 0, fontSize: 13.5 }}>아이를 등록하면 이 일정표가 홈·식단표·알러지 로드맵에 자동 반영돼요. <Link to="/onboarding" className="tool-link" style={{ display: 'inline' }}>아이 등록하기</Link></p>
        </div>
      )}

      <p className="tool-disclaimer">
        ⓘ 월령 경계는 일반적인 기준이며 아기마다 발달 속도가 달라요. 시작 시기와 진행은 아기의 준비 신호(목 가누기·앉기·음식에 대한 관심)를 함께 보고,
        궁금한 점은 소아과 전문의와 상의하세요.
      </p>
    </div>
  )
}

/** 단계 인기 레시피 3개 — 실콘텐츠 연결(내부링크·전환) [QC #3] */
function StageRecipes({ stage, active }: { stage: MonthStage; active: boolean }) {
  const [list, setList] = useState<Recipe[] | null>(null)
  useEffect(() => {
    if (!active || list) return
    let a = true
    listRecipes({ stage, sort: 'popular' }).then((r) => a && setList(r.slice(0, 3)))
    return () => { a = false }
  }, [active, stage, list])
  if (!active || !list?.length) return null
  return (
    <div className="tool-recipes">
      {list.map((r) => (
        <Link key={r.slug} className="tool-recipe" to={`/recipe/${r.slug}`}>
          <Thumb recipe={r} className="sm" />
          <span>{r.title}</span>
        </Link>
      ))}
    </div>
  )
}

const ctaStyle: React.CSSProperties = { width: 'auto', padding: '0 16px', height: 40, textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 13.5 }
