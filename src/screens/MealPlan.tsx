import { useEffect, useState, useCallback, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { ChevronLeft, ChevronRight, Plus, X, ShoppingCart, Sparkles, CopyPlus, CalendarDays, LogIn, Baby, AlertTriangle, FlaskConical } from 'lucide-react'
import { useAuth, useAuthReady } from '../lib/authStore'
import { useChild, getActiveChildId } from '../lib/childStore'
import { useIsDesktop } from '../lib/useIsDesktop'
import { stageOf, monthsFromBirth } from '../lib/monthStage'
import { weekStartOf, addWeeks, weekDays, weekLabel, todayISO, isPastWeek } from '../lib/week'
import type { Recipe } from '../data/types'
import { getWeekPlan, addToSlot, removeSlot, copyWeek, autoFillWeek, removeAllGenerated, MEALS, slotKey, slotConflicts, loadGen, genNewKeyFor, type GenParams, type WeekPlan, type MealType } from '../lib/mealPlan'
import { roadmapFood } from '../data/allergyRoadmap'
import { useRoadmap, loadRoadmap, activeTest, isTestDate, testDay, TEST_LEN } from '../lib/roadmapStore'
import { allergenLabelOf as allergenLabel, useAllergens } from '../lib/allergens'
import { Thumb } from '../components/ui'
import AddSheet from '../components/AddSheet'
import { useMeta } from '../lib/meta'

// [R4b D28] 식단표 = 순수 계획 화면(기록·월뷰는 /diary로 분리). [D29] 한 끼 = 레시피 여러 개(큐브 조합).
export default function MealPlan() {
  useMeta({ noindex: true }) // 개인 화면 — 색인 금지 [최종QC P2]
  const nav = useNavigate()
  const session = useAuth()
  const ready = useAuthReady()
  const child = useChild()
  const isDesktop = useIsDesktop()

  const [weekStart, setWeekStart] = useState(() => weekStartOf())
  const [selectedDate, setSelectedDate] = useState(() => todayISO())
  const [plan, setPlan] = useState<WeekPlan | null>(null)
  const [sheet, setSheet] = useState<{ date: string; meal: MealType } | null>(null)
  const [busy, setBusy] = useState(false)

  const childId = getActiveChildId()
  const stage = child ? stageOf(child.birthDate) : 'early'
  const days = weekDays(weekStart)
  const roadmap = useRoadmap()
  useAllergens() // 충돌배지 재렌더(캐시 도착 시) [G1 ★1]
  useEffect(() => { loadRoadmap(childId) }, [childId])
  // 생성 파라미터 → NEW 뱃지·불일치 경고 파생 [토핑 안전연동]
  const [gen, setGen] = useState<GenParams | null>(null)
  useEffect(() => { let a = true; if (childId) loadGen(childId).then((g) => a && setGen(g)); else setGen(null); return () => { a = false } }, [childId])

  const genRef = useRef(0)
  const [loadErr, setLoadErr] = useState(false)
  const load = useCallback(async (silent = false) => {
    if (!childId) { setPlan({}); return }
    const my = ++genRef.current // 주/아이 빠른 전환 stale 응답 폐기 [codex C5]
    if (!silent) setPlan(null)
    const data = await getWeekPlan(childId, weekStart)
    if (my !== genRef.current) return
    setLoadErr(data === null) // 실패=거짓 빈 식단 금지 [최종QC ★]
    if (data !== null) setPlan(data)
    else setPlan((p) => p ?? {}) // 첫 로드 실패 시에도 스켈레톤 무한 방지
  }, [childId, weekStart])
  const silentReload = useCallback(() => load(true), [load])

  useEffect(() => { load() }, [load])
  // 주가 바뀌면 선택일을 그 주로 클램프
  useEffect(() => { if (!days.some((d) => d.date === selectedDate)) setSelectedDate(days[0].date) }, [weekStart]) // eslint-disable-line

  // 게이트 화면에도 모바일 페이지 헤더 유지 [GH 7/17 — early return이 헤더를 빼먹던 결함]
  const pageTitle = !isDesktop && <h1 style={{ fontSize: 18, fontWeight: 800, margin: 0, padding: '16px var(--pad) 0' }}>식단표</h1>
  if (!ready) return <>{pageTitle}<div style={{ padding: 40, textAlign: 'center', color: 'var(--text-faint)' }}>불러오는 중…</div></>
  if (!session) return <>{pageTitle}<Gate icon={<CalendarDays size={40} />} title="로그인하고 식단표를 짜보세요" sub="우리 아이 주간 식단과 장보기를 한 곳에서." cta="로그인" onCta={() => nav('/login?returnTo=/meal-plan')} /></>
  if (!child) return <>{pageTitle}<Gate icon={<Baby size={40} />} title="아이 정보를 등록해 주세요" sub="월령에 맞춘 식단을 추천해 드려요." cta="아이 정보 등록" onCta={() => nav('/onboarding')} /></>

  const past = isPastWeek(weekStart)

  const onAutoFill = async () => {
    if (!childId || busy || plan === null) return // 로딩 중 실행 시 기존 슬롯 덮어쓰기 방지 [codex C1]
    // 이유식 시작 전(4개월 미만) 아이에게 랜덤 식단 담기 방지 [GH 7/18 #2]
    const months = monthsFromBirth(child.birthDate)
    if (months < 4) { alert(`${child.name ?? '우리 아이'}는 지금 ${months}개월 — 아직 이유식 시작 전이에요.\n보통 4~6개월 사이에 시작해요. 시기 계산기에서 일정을 미리 확인해 보세요.`); return }
    setBusy(true)
    await autoFillWeek(childId, weekStart, stage, child.allergies, plan)
    await silentReload(); setBusy(false)
  }
  // 자동 생성분 일괄 삭제 [GH 7/18 #2] — 수동 담기는 보존, 오늘 이후만
  const onClearGen = async () => {
    if (!childId || busy) return
    if (!confirm('식단표 생성기로 담긴 항목을 오늘부터 모두 삭제할까요?\n(직접 담은 레시피는 그대로 남아요)')) return
    setBusy(true)
    const n = await removeAllGenerated(childId, todayISO())
    await silentReload(); setBusy(false)
    if (n === -1) alert('삭제에 실패했어요. 잠시 후 다시 시도해 주세요.')
    else { setGen(null); alert(n ? `자동 생성분 ${n}개를 삭제했어요.` : '삭제할 자동 생성분이 없어요.') }
  }
  const onCopyLast = async () => {
    if (!childId || busy) return
    // 병합 의미 고지 [G0 #7] — 기존 계획 위에 추가됨
    const hasAny = plan && Object.values(plan).some((rs) => rs.length)
    if (hasAny && !confirm('지난주 식단을 이번 주에 추가할까요?\n(이미 담긴 계획은 유지되고 위에 더해져요)')) return
    setBusy(true)
    const n = await copyWeek(childId, addWeeks(weekStart, -1), weekStart)
    await silentReload(); setBusy(false)
    if (n === 0) alert('지난주에 담긴 식단이 없어요.')
    else if (n === -1) alert('복사에 실패했어요. 잠시 후 다시 시도해 주세요.') // 에러≠원본없음 [G0 #4]
  }
  // 낙관적 반영 + DB 실패 시 **항목 단위** 되돌리기 [G1 ★2 — 전체 스냅샷 복원은 병행 성공분을 유실]
  const onRemove = (date: string, meal: MealType, recipeId?: string) => {
    if (!childId || !recipeId) return
    const key = slotKey(date, meal)
    const removed = plan?.[key]?.find((x) => x.recipeId === recipeId)
    setPlan((p) => ({ ...p, [key]: (p?.[key] ?? []).filter((x) => x.recipeId !== recipeId) }))
    removeSlot(childId, date, meal, recipeId).then((ok) => {
      if (!ok && removed) setPlan((p) => ({ ...p, [key]: [...(p?.[key] ?? []), removed] })) // 그 항목만 복원
    })
  }
  const onPicked = (r: Recipe) => {
    if (!childId || !sheet) return
    const { date, meal } = sheet
    const key = slotKey(date, meal)
    setPlan((p) => {
      const cur = p?.[key] ?? []
      if (cur.some((x) => x.recipeId === r.id)) return p // 중복 담기 무시(phantom 방지 [G0 #9])
      return { ...p, [key]: [...cur, { slug: r.slug, title: r.title, monthStage: r.monthStage, cookMinutes: r.cookMinutes, category: r.category, allergens: r.allergenFlags, recipeId: r.id }] }
    })
    // 시트 유지 [G0 #9] — 실패 시 그 항목만 제거(병행 담기 성공분 보존 [★2], plan null 케이스 포함)
    addToSlot(childId, date, meal, r.id).then((res) => {
      if (!res.ok) {
        setPlan((p) => ({ ...p, [key]: (p?.[key] ?? []).filter((x) => x.recipeId !== r.id) }))
        if (res.error) alert(res.error)
      }
    })
  }

  return (
    <div style={isDesktop ? { maxWidth: 720, margin: '0 auto', paddingTop: 12 } : undefined}>
      {pageTitle}
      {/* 주 이동 */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '14px var(--pad) 8px' }}>
        <button aria-label="이전 주" onClick={() => setWeekStart(addWeeks(weekStart, -1))} style={navBtn}><ChevronLeft size={22} /></button>
        <div style={{ textAlign: 'center' }}>
          <div style={{ fontSize: 15, fontWeight: 800 }}>{weekStart === weekStartOf() ? '이번 주' : weekLabel(weekStart)}</div>
          <div style={{ fontSize: 11.5, color: 'var(--text-faint)' }}>{weekStart === weekStartOf() ? weekLabel(weekStart) : (past ? '지난 주' : '')}</div>
        </div>
        <button aria-label="다음 주" onClick={() => setWeekStart(addWeeks(weekStart, 1))} style={navBtn}><ChevronRight size={22} /></button>
      </div>

      {loadErr && (
        <div role="alert" style={{ margin: '0 var(--pad) 8px', background: 'var(--danger-bg)', color: 'var(--danger)', borderRadius: 12, padding: '10px 12px', fontSize: 12.5, fontWeight: 700 }}>
          식단을 불러오지 못했어요. 네트워크 확인 후 새로고침해 주세요. (표시된 내용이 최신이 아닐 수 있어요)
        </div>
      )}
      {/* 날짜 드리프트 경고 — 진행 중 테스트 ≠ 오늘 계획 NEW [토핑 안전연동 #2] */}
      {(() => {
        const todayNew = genNewKeyFor(gen, todayISO())
        const at = activeTest()
        if (!at || !todayNew || at.foodKey === todayNew) return null
        return (
          <div style={{ margin: '0 var(--pad) 8px', background: 'var(--warn-bg, #fff4e5)', color: '#9a5b00', borderRadius: 12, padding: '10px 12px', fontSize: 12.5, lineHeight: 1.55 }}>
            ⚠ 오늘 식단표의 새 재료는 <b>{roadmapFood(todayNew)?.name ?? todayNew}</b>인데, 진행 중인 테스트는 <b>{roadmapFood(at.foodKey)?.name ?? at.foodKey}</b>예요.
            새 재료는 한 번에 하나만 — <button onClick={() => nav('/roadmap')} style={{ background: 'none', border: 'none', color: 'inherit', fontWeight: 800, textDecoration: 'underline', padding: 0 }}>로드맵에서 판정</button> 후 진행하세요.
          </div>
        )
      })()}

      {/* 요일 7칸 */}
      <div style={{ display: 'flex', gap: 6, padding: '4px var(--pad) 8px' }}>
        {days.map((d) => {
          const on = d.date === selectedDate
          const isToday = d.date === todayISO()
          const filled = plan ? MEALS.filter((m) => plan[slotKey(d.date, m.key)]?.length).length : 0
          return (
            <button key={d.date} onClick={() => setSelectedDate(d.date)} aria-pressed={on} aria-current={isToday ? 'date' : undefined} aria-label={`${d.md} ${d.dow}요일${isToday ? ' 오늘' : ''}`}
              style={{ flex: 1, minHeight: 62, border: on ? '1.5px solid var(--brand)' : '1px solid var(--border-soft)', borderRadius: 12, background: on ? 'var(--brand-bg)' : 'var(--surface)', padding: '8px 0', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 3 }}>
              <span style={{ fontSize: 11, color: on ? 'var(--on-tint-green)' : 'var(--text-faint)', fontWeight: 700 }}>{d.dow}</span>
              <span style={{ fontSize: 13.5, fontWeight: 800, color: isToday ? 'var(--brand)' : 'var(--text)', borderBottom: isToday ? '2px solid var(--brand)' : '2px solid transparent', lineHeight: 1.1 }}>{d.md.split('/')[1]}</span>
              <span style={{ display: 'flex', gap: 2 }}>{[0, 1, 2].map((i) => <span key={i} style={{ width: 4, height: 4, borderRadius: '50%', background: i < filled ? 'var(--brand)' : '#c2cad3' }} />)}</span>
            </button>
          )
        })}
      </div>

      {/* 액션 */}
      {!past && (
        <div style={{ display: 'flex', gap: 8, padding: '4px var(--pad) 8px' }}>
          <button className="chip" disabled={busy} onClick={onAutoFill} style={{ flex: 1, justifyContent: 'center', height: 38 }}><Sparkles size={15} /> 추천 식단 자동 담기</button>
          <button className="chip" disabled={busy} onClick={onCopyLast} style={{ flex: 1, justifyContent: 'center', height: 38 }}><CopyPlus size={15} /> 지난주 복사</button>
        </div>
      )}
      {/* 생성기 사용 흔적이 있을 때만 — 일괄 되돌리기 [GH 7/18 #2] */}
      {!past && gen && (
        <button disabled={busy} onClick={onClearGen} style={{ display: 'block', margin: '0 var(--pad) 8px', marginLeft: 'auto', background: 'none', border: 'none', fontSize: 12.5, fontWeight: 700, color: 'var(--text-faint)', textDecoration: 'underline', padding: '2px 4px' }}>
          자동 생성분 일괄 삭제
        </button>
      )}

      {/* 진행 중 알러지 테스트가 이 날짜에 걸쳐 있으면 배지 [D14] */}
      {(() => {
        const entry = Object.entries(roadmap).find(([, s]) => s.status === 'testing')
        if (!entry) return null
        const [foodKey, st] = entry
        const f = roadmapFood(foodKey)
        if (!f || !st.testStartDate || !isTestDate(st.testStartDate, selectedDate)) return null
        return (
          <button className="rm-active" style={{ margin: '4px var(--pad) 0' }} onClick={() => nav('/roadmap')}>
            <FlaskConical size={16} />
            <span style={{ flex: 1, textAlign: 'left' }}><b>{f.name}</b> 알러지 테스트 중 · D+{testDay(st.testStartDate)}/{TEST_LEN} — 이 기간엔 새 재료를 하나만</span>
            <ChevronRight size={16} />
          </button>
        )
      })()}

      {/* 선택일 3끼 슬롯 — 끼니당 레시피 여러 개 [D29] */}
      <div style={{ padding: '8px var(--pad) 0', display: 'flex', flexDirection: 'column', gap: 12 }}>
        {MEALS.map((m) => {
          const rs = plan?.[slotKey(selectedDate, m.key)] ?? []
          const newKey = m.key === 'breakfast' && rs.length ? genNewKeyFor(gen, selectedDate) : null // 생성분 NEW [안전연동]
          const newFood = newKey ? roadmapFood(newKey) : null
          return (
            <div key={m.key}>
              <div style={{ fontSize: 13, fontWeight: 800, color: 'var(--text-muted)', marginBottom: 6, display: 'flex', alignItems: 'center', gap: 6 }}>
                {m.label}{rs.length > 1 ? ` · ${rs.length}개` : ''}
                {newFood && (
                  <button onClick={() => nav(`/roadmap?test=${newKey}`)} title="탭하면 로드맵에서 3일 테스트를 시작·판정할 수 있어요"
                    style={{ border: 'none', background: 'var(--warn-bg, #fff4e5)', color: '#9a5b00', fontSize: 11, fontWeight: 800, borderRadius: 8, padding: '3px 8px' }}>
                    NEW · {newFood.name} 테스트
                  </button>
                )}
              </div>
              {rs.length > 0 && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginBottom: 6 }}>
                  {rs.map((r) => {
                    const conflicts = slotConflicts(r, child.allergies)
                    return (
                      <div key={r.recipeId ?? r.slug} style={{ border: `1px solid ${conflicts.length ? 'var(--danger)' : 'var(--border-soft)'}`, borderRadius: 12, background: 'var(--surface)', overflow: 'hidden' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '8px 12px' }}>
                          <button onClick={() => !r.deleted && nav(`/recipe/${r.slug}`)} style={{ display: 'flex', alignItems: 'center', gap: 12, flex: 1, background: 'none', border: 'none', textAlign: 'left' }}>
                            <Thumb recipe={r} className="" />
                            <span style={{ fontSize: 14, fontWeight: 600, color: r.deleted ? 'var(--text-faint)' : 'var(--text)' }}>{r.title}</span>
                          </button>
                          {!past && <button aria-label={`${r.title} 제거`} onClick={() => onRemove(selectedDate, m.key, r.recipeId)} style={{ background: 'none', border: 'none', color: 'var(--text-faint)', padding: 11, margin: -4 }}><X size={18} /></button>}
                        </div>
                        {conflicts.length > 0 && (
                          <div style={{ display: 'flex', gap: 6, alignItems: 'center', padding: '7px 12px', background: 'var(--danger-bg)', color: 'var(--danger)', fontSize: 12, fontWeight: 600 }}>
                            <AlertTriangle size={13} style={{ flexShrink: 0 }} /> 알러지 성분 포함: {conflicts.map(allergenLabel).join(', ')} — 급여 주의
                          </div>
                        )}
                        {r.deleted && (
                          <div style={{ display: 'flex', gap: 6, alignItems: 'center', padding: '7px 12px', background: 'var(--surface-alt)', color: 'var(--text-muted)', fontSize: 12, fontWeight: 600 }}>
                            <AlertTriangle size={13} style={{ flexShrink: 0 }} /> 성분 확인 불가 — 급여 전 원래 레시피를 확인하세요
                          </div>
                        )}
                      </div>
                    )
                  })}
                </div>
              )}
              {past ? (
                rs.length === 0 && <div style={{ padding: '14px 12px', border: '1px dashed var(--border-strong)', borderRadius: 12, color: 'var(--text-faint)', fontSize: 13 }}>비어있음</div>
              ) : (
                <button onClick={() => setSheet({ date: selectedDate, meal: m.key })}
                  style={{ width: '100%', padding: rs.length ? '9px 12px' : '14px 12px', border: '1.5px dashed var(--border-strong)', borderRadius: 12, background: 'none', color: 'var(--text-muted)', fontSize: 13, fontWeight: 600, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
                  <Plus size={15} /> {rs.length ? '레시피 추가' : '담기'}
                </button>
              )}
            </div>
          )
        })}
      </div>

      {/* 오늘 먹인 기록은 다이어리로 [D28] */}
      <button onClick={() => nav('/diary')} style={{ margin: '14px var(--pad) 0', width: 'calc(100% - var(--pad) * 2)', display: 'flex', alignItems: 'center', gap: 8, padding: '11px 14px', border: '1px solid var(--border-soft)', borderRadius: 12, background: 'var(--surface-alt)', color: 'var(--text-muted)', fontSize: 12.5, fontWeight: 600 }}>
        <Baby size={15} /> 식사량·배변·영양제 기록은 <b>다이어리</b>에서 <ChevronRight size={14} style={{ marginLeft: 'auto' }} />
      </button>

      {/* 장보기 */}
      <div style={{ padding: '20px var(--pad)' }}>
        <button className="btn warm" onClick={() => nav(`/shopping?week=${weekStart}`)}><ShoppingCart size={18} /> 이번 주 장보기 리스트</button>
      </div>

      {sheet && <AddSheet date={sheet.date} meal={sheet.meal} stage={stage} allergies={child.allergies}
        addedIds={(plan?.[slotKey(sheet.date, sheet.meal)] ?? []).map((x) => x.recipeId!).filter(Boolean)}
        onClose={() => setSheet(null)} onPick={onPicked} />}
      <div style={{ height: 12 }} />
    </div>
  )
}

function Gate({ icon, title, sub, cta, onCta }: { icon: React.ReactNode; title: string; sub: string; cta: string; onCta: () => void }) {
  return (
    <div className="empty">
      <span className="em-ic">{icon}</span>
      <span className="em-title">{title}</span>
      <span className="em-sub">{sub}</span>
      <button className="btn" style={{ width: 'auto', padding: '0 24px', marginTop: 8 }} onClick={onCta}><LogIn size={17} /> {cta}</button>
    </div>
  )
}

const navBtn: React.CSSProperties = { background: 'none', border: 'none', color: 'var(--text-muted)', padding: 6, display: 'flex' }
