import { useEffect, useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { monthGrid, monthLabel, addMonths, todayISO } from '../lib/week'
import { getPlanDots } from '../lib/mealPlan'
import { useDiary, loadDiaryRange, mealLogKey, POOP_OPTS } from '../lib/diaryStore'
import { useRoadmap, isTestDate } from '../lib/roadmapStore'
import { MEALS } from '../lib/mealPlan'

/** 식단표 월뷰 [R4 D25] — 셀 인코딩 3종(#8): 도트(과거=기록·오늘/미래=계획)+테스트 틴트+오늘 링. 탭→주뷰. */
export default function MonthView({ childId, monthStart, onMonthChange, onPickDay }: {
  childId: string; monthStart: string; onMonthChange: (m: string) => void; onPickDay: (date: string) => void
}) {
  const diary = useDiary()
  const roadmap = useRoadmap()
  const [dots, setDots] = useState<Record<string, number>>({})
  const today = todayISO()
  const grid = monthGrid(monthStart)
  const from = grid[0].date
  const to = grid[grid.length - 1].date

  useEffect(() => {
    let a = true
    loadDiaryRange(childId, from, to) // 그리드 전체 범위 [#2]
    getPlanDots(childId, from, to).then((d) => a && setDots(d))
    return () => { a = false }
  }, [childId, from, to])

  const testEntry = Object.entries(roadmap).find(([, s]) => s.status === 'testing')
  const testStart = testEntry?.[1].testStartDate

  // 날짜별 기록 끼니 수(과거 도트 기준 #8)
  const loggedCount = (date: string) => MEALS.filter((m) => diary.meals[mealLogKey(date, m.key)]).length

  // ── 월 요약 [D27 #4: 분모=기록된 끼니] ──
  const inMonthDates = grid.filter((c) => c.inMonth).map((c) => c.date)
  const logs = inMonthDates.flatMap((d) => MEALS.map((m) => diary.meals[mealLogKey(d, m.key)]).filter(Boolean))
  const fullRate = logs.length ? Math.round((logs.filter((l) => l!.eaten === 'all').length / logs.length) * 100) : null
  const poops = diary.poops.filter((p) => inMonthDates.includes(p.date))
  const poopDist = POOP_OPTS.map((o) => ({ label: o.label, n: poops.filter((p) => p.status === o.key).length }))

  return (
    <div style={{ padding: '4px var(--pad) 0' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '6px 0 10px' }}>
        <button aria-label="이전 달" onClick={() => onMonthChange(addMonths(monthStart, -1))} style={navBtn}><ChevronLeft size={22} /></button>
        <span style={{ fontSize: 15, fontWeight: 800 }}>{monthLabel(monthStart)}</span>
        <button aria-label="다음 달" onClick={() => onMonthChange(addMonths(monthStart, 1))} style={navBtn}><ChevronRight size={22} /></button>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: 4 }}>
        {['월', '화', '수', '목', '금', '토', '일'].map((d) => (
          <span key={d} style={{ textAlign: 'center', fontSize: 11, fontWeight: 700, color: 'var(--text-faint)', padding: '2px 0' }}>{d}</span>
        ))}
        {grid.map((c) => {
          const isToday = c.date === today
          const isPast = c.date < today
          const n = isPast ? loggedCount(c.date) : (dots[c.date] ?? 0) // 과거=기록·오늘/미래=계획 [#8]
          const testing = !!(testStart && isTestDate(testStart, c.date))
          const photo = diary.notePhotos[c.date]?.[0] // 일기 사진 = 셀 썸네일 [GH 7/18]
          const hasNote = !!diary.notes[c.date]
          return (
            <button key={c.date} onClick={() => onPickDay(c.date)} aria-label={`${c.date}${isToday ? ' 오늘' : ''}`}
              style={{
                position: 'relative', overflow: 'hidden',
                minHeight: 52, border: isToday ? '2px solid var(--brand)' : '1px solid var(--border-soft)', borderRadius: 10,
                background: testing ? 'var(--warn-bg, #fff4e5)' : 'var(--surface)', opacity: c.inMonth ? 1 : 0.35,
                display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 4, padding: '6px 0',
              }}>
              {photo && <img src={photo} alt="" aria-hidden style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', opacity: 0.85 }} />}
              <span style={{ position: 'relative', fontSize: 12.5, fontWeight: isToday || photo ? 800 : 600, color: photo ? '#fff' : isToday ? 'var(--brand)' : 'var(--text)', textShadow: photo ? '0 1px 4px rgba(0,0,0,.65)' : undefined }}>
                {c.day}{!photo && hasNote ? <span style={{ fontSize: 8, verticalAlign: 'super', color: 'var(--brand)' }}> ✎</span> : ''}
              </span>
              <span style={{ position: 'relative', display: 'flex', gap: 2 }}>
                {[0, 1, 2].map((i) => <span key={i} style={{ width: 4, height: 4, borderRadius: '50%', background: i < n ? (photo ? '#fff' : 'var(--brand)') : photo ? 'rgba(255,255,255,.45)' : '#d5dbe2' }} />)}
              </span>
            </button>
          )
        })}
      </div>
      <p style={{ margin: '8px 2px 0', fontSize: 11, color: 'var(--text-faint)' }}>
        ● 지난날=기록한 끼니 · 오늘/앞날=계획한 끼니 {testStart ? '· 주황 배경=알러지 테스트 기간' : ''}
      </p>

      {/* 월 요약 [D27] */}
      <div style={{ marginTop: 14, border: '1px solid var(--border-soft)', borderRadius: 14, padding: '12px 14px', display: 'flex', gap: 18 }}>
        <div>
          <div style={{ fontSize: 11.5, color: 'var(--text-faint)', fontWeight: 700 }}>완식률(기록 기준)</div>
          <div style={{ fontSize: 20, fontWeight: 800, color: 'var(--text)', marginTop: 2 }}>{fullRate === null ? '–' : `${fullRate}%`}</div>
          <div style={{ fontSize: 11, color: 'var(--text-faint)' }}>{logs.length}끼 기록</div>
        </div>
        <div style={{ flex: 1 }}>
          <div style={{ fontSize: 11.5, color: 'var(--text-faint)', fontWeight: 700 }}>배변 {poops.length}회</div>
          <div style={{ display: 'flex', gap: 8, marginTop: 6 }}>
            {poopDist.map((d) => (
              <span key={d.label} className="chip" style={{ height: 30, fontSize: 12 }}>{d.label} {d.n}</span>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}

const navBtn: React.CSSProperties = { background: 'none', border: 'none', color: 'var(--text-muted)', padding: 6, display: 'flex' }
