import { useState } from 'react'
import { X, Check, CalendarDays, AlertTriangle } from 'lucide-react'
import { getActiveChildId } from '../lib/childStore'
import { useIsDesktop } from '../lib/useIsDesktop'
import { weekStartOf, weekDays, todayISO } from '../lib/week'
import { addToSlot, MEALS, type MealType } from '../lib/mealPlan'

/** 상세/카드에서 특정 레시피를 식단 슬롯(날짜·끼니)에 담기 [R2-D5] */
export default function AddToMealSheet({ recipeId, title, warn, onClose, onDone }: {
  recipeId: string; title: string; warn?: string; onClose: () => void; onDone: (msg: string) => void
}) {
  const isDesktop = useIsDesktop()
  const [weekStart] = useState(() => weekStartOf())
  const [date, setDate] = useState(() => todayISO())
  const [meal, setMeal] = useState<MealType>('breakfast')
  const [busy, setBusy] = useState(false)
  const days = weekDays(weekStart)

  const submit = async () => {
    const childId = getActiveChildId()
    if (!childId || busy) return
    setBusy(true)
    const res = await addToSlot(childId, date, meal, recipeId) // 추가(교체 아님) [R4b D29]
    setBusy(false)
    if (res.ok) {
      const d = new Date(date + 'T00:00:00')
      const ml = MEALS.find((m) => m.key === meal)?.label
      onDone(`${d.getMonth() + 1}/${d.getDate()} ${ml}에 담았어요`)
      onClose()
    } else onDone(res.error ?? '담기에 실패했어요. 다시 시도해 주세요.')
  }

  const body = (
    <>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '4px 4px 14px' }}>
        <CalendarDays size={18} style={{ color: 'var(--brand)' }} />
        <h2 style={{ flex: 1, fontSize: 16, fontWeight: 800, margin: 0 }}>식단에 담기</h2>
        <button aria-label="닫기" onClick={onClose} style={{ background: 'none', border: 'none', color: 'var(--text-faint)', padding: 4 }}><X size={22} /></button>
      </div>
      <p style={{ fontSize: 13, color: 'var(--text-muted)', margin: '0 0 12px' }}>{title}</p>

      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
        <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-muted)' }}>이번 주</span>
        <span style={{ fontSize: 12, color: 'var(--text-faint)' }}>{days[0].md} ~ {days[6].md}</span>
      </div>
      <div style={{ display: 'flex', gap: 6, marginBottom: 16 }}>
        {days.map((d) => {
          const on = d.date === date
          return (
            <button key={d.date} onClick={() => setDate(d.date)} aria-pressed={on}
              style={{ flex: 1, minHeight: 54, border: on ? '1.5px solid var(--brand)' : '1px solid var(--border-soft)', borderRadius: 10, background: on ? 'var(--brand-bg)' : 'var(--surface)', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2, padding: '6px 0' }}>
              <span style={{ fontSize: 10.5, color: on ? 'var(--on-tint-green)' : 'var(--text-faint)', fontWeight: 700 }}>{d.dow}</span>
              <span style={{ fontSize: 13, fontWeight: 800, color: 'var(--text)' }}>{d.md.split('/')[1]}</span>
            </button>
          )
        })}
      </div>

      <div style={{ display: 'flex', gap: 8, marginBottom: 18 }}>
        {MEALS.map((m) => (
          <button key={m.key} className={`chip ${meal === m.key ? 'on' : ''}`} aria-pressed={meal === m.key} onClick={() => setMeal(m.key)} style={{ flex: 1, justifyContent: 'center', height: 44 }}>{m.label}</button>
        ))}
      </div>

      {warn && (
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', padding: '10px 12px', marginBottom: 12, borderRadius: 10, background: 'var(--danger-bg)', color: 'var(--danger)', fontSize: 12.5, fontWeight: 600 }}>
          <AlertTriangle size={15} style={{ flexShrink: 0 }} /> 우리 아이 알러지 성분 포함: {warn}. 도입 여부를 확인하고 담아주세요.
        </div>
      )}
      <button className="btn" disabled={busy} onClick={submit}><Check size={18} /> {busy ? '담는 중…' : '이 슬롯에 담기'}</button>
    </>
  )

  return (
    <div className="modal-overlay" style={isDesktop ? undefined : { alignItems: 'flex-end', padding: 0 }} onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label="식단에 담기" onClick={(e) => e.stopPropagation()}
        style={isDesktop
          ? { background: 'var(--surface)', borderRadius: 20, width: '100%', maxWidth: 420, padding: 24 }
          : { background: 'var(--surface)', width: '100%', maxWidth: 'var(--app-max)', margin: '0 auto', borderRadius: '20px 20px 0 0', padding: '16px var(--pad) env(safe-area-inset-bottom, 16px)' }}>
        {!isDesktop && <div style={{ width: 40, height: 4, borderRadius: 2, background: 'var(--border-strong)', margin: '0 auto 10px' }} />}
        {body}
      </div>
    </div>
  )
}
