import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { UtensilsCrossed, ChevronRight, Plus, AlertTriangle } from 'lucide-react'
import { useAuth } from '../lib/authStore'
import { useChild, getActiveChildId } from '../lib/childStore'
import { todayISO, weekStartOf } from '../lib/week'
import { getWeekPlan, slotKey, slotConflicts, slotTitle, MEALS, type WeekPlan } from '../lib/mealPlan'
import { useAllergens } from '../lib/allergens'

/** 홈 "오늘 뭐 먹지" — 오늘 3끼 요약 [R2-D6]. 회원+아이+당일 식단 있을 때만 노출. */
export default function TodayMeals({ style }: { style?: React.CSSProperties }) {
  const nav = useNavigate()
  const session = useAuth()
  const child = useChild()
  const childId = getActiveChildId()
  const [plan, setPlan] = useState<WeekPlan | null>(null)
  useAllergens() // 충돌배지 재렌더 [G1 ★1]
  const today = todayISO()

  useEffect(() => {
    if (!childId) { setPlan(null); return }
    let gen = ++loadGen
    setPlan(null)
    getWeekPlan(childId, weekStartOf()).then((wp) => { if (gen === loadGen && wp !== null) setPlan(wp) }) // 실패 시 미렌더 유지 [최종QC ★]
  }, [childId])

  if (!session || !child) return null

  const filled = MEALS.filter((m) => plan?.[slotKey(today, m.key)]?.length)
  if (plan === null || filled.length === 0) return null // 당일 식단 있을 때만 홈 노출 [GH 7/18 #5]

  return (
    <button className="today-card" onClick={() => nav('/meal-plan')} aria-label="오늘 식단 — 식단표 열기" style={{ marginTop: 0, ...style }}>
        <div className="today-head">
          <span className="today-title"><UtensilsCrossed size={16} style={{ color: 'var(--brand)' }} /> 오늘 뭐 먹지?</span>
          <span className="today-more">식단표 <ChevronRight size={14} /></span>
        </div>
        <div className="today-meals">
          {MEALS.map((m) => {
            const rs = plan?.[slotKey(today, m.key)] ?? []
            const conflict = rs.some((s) => slotConflicts(s, child.allergies).length > 0) // 멀티 슬롯 중 하나라도 [D29]
            return (
              <div key={m.key} className="today-meal">
                <span className="today-meal-label">{m.label}</span>
                {rs.length ? (
                  <span className="today-meal-name" style={conflict ? { color: 'var(--danger)' } : undefined}>
                    {conflict && <AlertTriangle size={11} style={{ verticalAlign: '-1px', marginRight: 2 }} />}
                    {rs[0].deleted && rs.length === 1 ? '삭제된 레시피' : slotTitle(rs)}
                  </span>
                ) : (
                  <span className="today-meal-empty"><Plus size={13} /> 담기</span>
                )}
              </div>
            )
          })}
        </div>
    </button>
  )
}

let loadGen = 0
