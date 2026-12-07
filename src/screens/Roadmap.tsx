import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { ChevronLeft, AlertTriangle, Check, FlaskConical, Info, X } from 'lucide-react'
import type { MonthStage, Allergen } from '../data/types'
import { STAGES, ROADMAP_DISCLAIMER } from '../data/constants'
import { allergenLabelOf as allergenLabel } from '../lib/allergens'
import { useAuth, useAuthReady } from '../lib/authStore'
import { useChild, getActiveChildId } from '../lib/childStore'
import { useIsDesktop } from '../lib/useIsDesktop'
import { stageOf } from '../lib/monthStage'
import { roadmapGroups, roadmapByStage, roadmapFood, type RoadmapFood } from '../data/allergyRoadmap'
import { useRoadmap, loadRoadmap, activeTest, testDay, testDone, startTest, judge, removeAllergen, cancelTest, TEST_LEN } from '../lib/roadmapStore'
import { removeFutureGenerated, generateEarlyPlan, buildEarlyPlanDays } from '../lib/mealPlan'
import { todayISO } from '../lib/week'
import { ROADMAP_RECIPE, GRAIN_KEYS } from '../data/roadmapRecipeMap'
import { CalendarPlus } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useMeta } from '../lib/meta'

type RStage = RoadmapFood['stage']
const R_STAGES = STAGES.filter((s) => s.key === 'early' || s.key === 'mid' || s.key === 'late') as { key: RStage; label: string; months: string }[]
const asRStage = (s: MonthStage): RStage => (s === 'early' || s === 'mid' || s === 'late' ? s : 'late')

export default function Roadmap() {
  const nav = useNavigate()
  const session = useAuth()
  const ready = useAuthReady()
  const child = useChild()
  const isDesktop = useIsDesktop()
  const status = useRoadmap()
  const childId = getActiveChildId()
  const childStage = child ? stageOf(child.birthDate) : null
  const [stage, setStage] = useState<RStage>('mid')
  const [sheet, setSheet] = useState<string | null>(null)   // 열린 food_key
  const [genOpen, setGenOpen] = useState(false)             // 식단표 생성 시트 [토핑]
  const [toast, setToast] = useState('')

  useEffect(() => { if (childStage) setStage(asRStage(childStage)) }, [childStage])
  useEffect(() => { loadRoadmap(childId) }, [childId])
  // 식단표 NEW 뱃지 → 테스트 시작 시트 직결 딥링크(?test=key) [안전연동 #2]
  const [sp] = useSearchParams()
  const seenTest = useRef<string | null>(null) // 토큰 리프레시(객체 재생성)마다 시트 재오픈 방지 [최종QC P2]
  useEffect(() => {
    const t = sp.get('test')
    if (t && session && child && seenTest.current !== t) { seenTest.current = t; setSheet(t) }
  }, [sp, session, child])

  // SEO 메타 [R5a ②] — /roadmap(app)·/tools/allergy-roadmap(www 랜딩) 동일 화면, canonical은 tools로 통일 [G0 #13]
  useMeta({
    title: '아기 알러지 도입 순서 로드맵 — 이유식 새 재료, 언제 뭘 먼저? | 아이밥',
    description: '이유식 새 재료 도입 순서 37종을 초기·중기·후기 단계별로 정리했어요. 한 번에 한 재료, 3일 관찰 원칙과 재료별 주의사항까지.',
    path: '/tools/allergy-roadmap',
  })

  const header = (
    <div className="headerbar">
      <button className="h-back" onClick={() => (history.length > 1 ? nav(-1) : nav('/'))} aria-label="뒤로"><ChevronLeft size={24} /></button>{/* 검색 직유입 가드 [G1 P2 — 도구 3종 통일] */}
      <h1 className="h-title">알러지 도입 로드맵</h1>
    </div>
  )
  if (!ready) return <>{header}<div style={{ padding: 40, textAlign: 'center', color: 'var(--text-faint)' }}>불러오는 중…</div></>
  // 비로그인/아이 미등록 = 공개 열람 뷰 [R5a ② — "로그인 필요" 빈화면 폐지, 커리큘럼은 누구나 열람] [G0 #13]
  if (!session || !child) return <PublicRoadmap header={header} needsChild={!!session && !child} isDesktop={isDesktop} />

  const foods = roadmapByStage(stage)
  const decided = foods.filter((f) => status[f.key] && status[f.key].status !== 'testing').length
  const nextKey = foods.find((f) => !status[f.key])?.key       // 다음 추천 = 순서상 첫 미시작 [#14]
  const at = activeTest()
  const atFood = at ? roadmapFood(at.foodKey) : null

  return (
    <div style={isDesktop ? { maxWidth: 720, margin: '0 auto' } : undefined}>
      {header}

      {/* 진행 중 테스트 — stage 무관 상단 상시. 카탈로그에서 사라진 food_key(orphan)도 판정 진입 보장 [#6·#8] */}
      {at && (
        <button className="rm-active" onClick={() => setSheet(at.foodKey)}>
          <FlaskConical size={18} />
          <span style={{ flex: 1, textAlign: 'left' }}>
            <b>{atFood?.name ?? '진행 중인 재료'}</b> 테스트 중 · D+{testDay(at.state.testStartDate)}/{TEST_LEN}
            {testDone(at.state.testStartDate) && <span className="rm-active-cta"> 판정하기</span>}
          </span>
          {testDone(at.state.testStartDate) && <span className="badge-warn">판정 대기</span>}
        </button>
      )}

      {/* 초기 식단표 생성기 CTA — early 아이만 [topping-plan-g0 #10] */}
      {childStage === 'early' && (
        <button className="rm-active" style={{ background: 'var(--brand-bg)', color: 'var(--on-tint-green)' }} onClick={() => setGenOpen(true)}>
          <CalendarPlus size={18} />
          <span style={{ flex: 1, textAlign: 'left' }}><b>초기 식단표 만들기</b> · 테스트할 재료를 골라 날짜별로 자동 생성</span>
        </button>
      )}

      <div className="stage-tabs" style={{ marginTop: at ? 4 : 0 }}>
        {R_STAGES.map((s) => (
          <button key={s.key} className={`stage-tab ${stage === s.key ? 'on' : ''}`} aria-pressed={stage === s.key} onClick={() => setStage(s.key)}>{s.label}</button>
        ))}
      </div>

      <div style={{ padding: '12px var(--pad) 0', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <p style={{ margin: 0, fontSize: 13, color: 'var(--text-muted)' }}>{R_STAGES.find((s) => s.key === stage)?.label} · {decided}/{foods.length} 확인</p>
        <button onClick={() => setToast(ROADMAP_DISCLAIMER)} style={{ display: 'flex', alignItems: 'center', gap: 3, background: 'none', border: 'none', color: 'var(--text-faint)', fontSize: 12 }}><Info size={13} /> 안전 안내</button>
      </div>

      {roadmapGroups(stage).map((g) => (
        <section key={g.group} style={{ marginTop: 18 }}>
          <h2 style={{ fontSize: 14, fontWeight: 800, color: 'var(--text)', margin: '0 var(--pad) 8px' }}>{g.group}</h2>
          <div className="list">
            {g.foods.map((f) => (
              <FoodRow key={f.key} food={f} state={status[f.key]} isNext={f.key === nextKey} onOpen={() => setSheet(f.key)} />
            ))}
          </div>
        </section>
      ))}

      {(childStage === 'complete' || childStage === 'toddler') && (
        <p style={{ margin: '18px var(--pad)', fontSize: 12.5, color: 'var(--text-faint)', lineHeight: 1.6 }}>완료기·유아식은 반복 테스트가 강제되지 않아요. 위 로드맵으로 확인된 재료로 다양한 레시피를 자유롭게 시도하세요.</p>
      )}
      <div style={{ height: 24 }} />

      {sheet && (
        <FoodSheet foodKey={sheet} state={status[sheet]} childId={childId} childAllergies={child.allergies}
          onClose={() => setSheet(null)} onToast={setToast} />
      )}
      {genOpen && childId && (
        <GenSheet childId={childId} status={status} active={at ? { key: at.foodKey, remain: Math.max(1, TEST_LEN - testDay(at.state.testStartDate) + 1) } : null}
          onClose={() => setGenOpen(false)} onToast={setToast} onDone={() => { setGenOpen(false); nav('/meal-plan') }} />
      )}
      {toast && <Toast msg={toast} onDone={() => setToast('')} />}
    </div>
  )
}

/** 공개 열람 뷰 [R5a ②] — 커리큘럼 전체 + 도입 원칙(SEO 본문). 개인화(테스트·판정)는 로그인 유도 */
function PublicRoadmap({ header, needsChild, isDesktop }: { header: React.ReactNode; needsChild: boolean; isDesktop: boolean }) {
  const [stage, setStage] = useState<RStage>('early')
  return (
    <div style={isDesktop ? { maxWidth: 720, margin: '0 auto' } : undefined}>
      {header}
      <div style={{ padding: '10px var(--pad) 0' }}>
        <p style={{ fontSize: 14, lineHeight: 1.65, color: 'var(--text-muted)', margin: 0 }}>
          이유식에서 새 재료는 <b>한 번에 한 가지</b>씩, <b>소량으로 시작해 3일간</b> 두드러기·구토·설사 같은 반응을 관찰하며 늘려가요.
          아래는 초기→중기→후기 순서로 정리한 <b>재료 도입 순서표(37종)</b>입니다. 알러지 유발 가능 재료는 오전에 급여하면 반응 확인과 진료가 쉬워요.
        </p>
        <div className="tool-card" style={{ margin: '14px 0', display: 'flex', gap: 10, alignItems: 'center' }}>
          <FlaskConical size={19} style={{ color: 'var(--brand)', flexShrink: 0 }} />
          <p style={{ margin: 0, fontSize: 13.5 }}>
            {needsChild ? '아이 정보를 등록하면' : '회원가입하고 아이를 등록하면'} 재료마다 <b>3일 테스트 시작→판정</b>을 기록하고,
            이상 반응 재료는 <b>레시피·식단표에서 자동 제외</b>돼요. <Link to={needsChild ? '/onboarding' : '/login?returnTo=/roadmap'} className="tool-link" style={{ display: 'inline' }}>{needsChild ? '아이 등록하기' : '시작하기'}</Link>
          </p>
        </div>
      </div>
      <div className="stage-tabs">
        {R_STAGES.map((s) => (
          <button key={s.key} className={`stage-tab ${stage === s.key ? 'on' : ''}`} aria-pressed={stage === s.key} onClick={() => setStage(s.key)}>{s.label} <span style={{ fontSize: 11, color: 'var(--text-faint)' }}>{s.months}</span></button>
        ))}
      </div>
      {roadmapGroups(stage).map((g) => (
        <section key={g.group} style={{ marginTop: 18 }}>
          <h2 style={{ fontSize: 14, fontWeight: 800, margin: '0 var(--pad) 8px' }}>{g.group}</h2>
          <div className="list">
            {g.foods.map((f, i) => (
              <div key={f.key} className="list-row" style={{ cursor: 'default' }}>
                <span style={{ width: 22, fontWeight: 800, color: 'var(--brand)', fontSize: 13 }}>{i + 1}</span>
                <span style={{ flex: 1 }}>
                  <p className="t-title">{f.name}{f.allergen && <span className="badge-allergy" style={{ marginLeft: 6 }}>알러지 주의</span>}</p>
                  <p className="t-sub">{f.baseHint}{f.note ? ` · ${f.note}` : ''}</p>
                  {f.caution && <p className="t-sub" style={{ color: 'var(--danger)' }}>⚠️ {f.caution}</p>}
                </span>
              </div>
            ))}
          </div>
        </section>
      ))}
      <p style={{ margin: '22px var(--pad) 8px', fontSize: 12, color: 'var(--text-faint)', lineHeight: 1.6 }}>{ROADMAP_DISCLAIMER}</p>
      <div style={{ height: 24 }} />
    </div>
  )
}

function statusChip(state?: { status: string; testStartDate?: string }) {
  if (!state) return null
  if (state.status === 'testing') return <span className="rm-chip warn"><FlaskConical size={12} /> 테스트중 D+{testDay(state.testStartDate)}/{TEST_LEN}</span>
  if (state.status === 'safe') return <span className="rm-chip ok"><Check size={12} /> 안전</span>
  return <span className="rm-chip danger"><AlertTriangle size={12} /> 이상 반응</span>
}

function FoodRow({ food, state, isNext, onOpen }: { food: RoadmapFood; state?: { status: string; testStartDate?: string }; isNext: boolean; onOpen: () => void }) {
  return (
    <button className="rm-row" onClick={onOpen}>
      <span style={{ flex: 1, textAlign: 'left', minWidth: 0 }}>
        <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <span style={{ fontSize: 14.5, fontWeight: 600, color: 'var(--text)' }}>{food.name}</span>
          {isNext && !state && <span className="rm-next">다음 추천</span>}
        </span>
        <span style={{ display: 'block', fontSize: 12, color: 'var(--text-faint)', marginTop: 2, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{food.baseHint}</span>
        {food.caution && <span style={{ display: 'flex', alignItems: 'center', gap: 3, fontSize: 11.5, color: 'var(--danger)', marginTop: 3, fontWeight: 600 }}><AlertTriangle size={11} /> {food.caution}</span>}
      </span>
      {statusChip(state) ?? <span className="rm-chip muted">미시작</span>}
    </button>
  )
}

function FoodSheet({ foodKey, state, childId, childAllergies, onClose, onToast }: {
  foodKey: string; state?: { status: string; testStartDate?: string }; childId: string | null
  childAllergies: Allergen[]; onClose: () => void; onToast: (m: string) => void
}) {
  const isDesktop = useIsDesktop()
  const food = roadmapFood(foodKey)
  const [busy, setBusy] = useState(false)
  const [confirm, setConfirm] = useState<null | 'safe' | 'allergic'>(null)
  if (!food) return null
  const st = state?.status
  const done = st === 'testing' && testDone(state?.testStartDate)
  const allergen = food.allergen
  const inList = allergen ? childAllergies.includes(allergen) : false

  const doStart = async () => {
    if (!childId || busy) return
    setBusy(true); const r = await startTest(childId, foodKey); setBusy(false)
    if (r.error) onToast(r.error); else { onToast(`${food.name} 3일 테스트를 시작했어요`); onClose() }
  }
  const doJudge = async (v: 'safe' | 'allergic') => {
    if (!childId || busy) return
    setBusy(true); const r = await judge(childId, foodKey, v); setBusy(false)
    if (r.error) { onToast(r.error); return }
    if (v === 'allergic') {
      onToast(r.allergenAdded ? `이상 반응 기록 · ${allergenLabel(r.allergenAdded)}${inList ? '은(는) 이미 알러지 목록에 있어요' : ' 알러지 목록에 추가했어요'}` : '이상 반응으로 기록했어요. 자동 제외되지 않으니 급여에 주의하세요.')
      // 생성 식단 정리 "제안" [안전연동 — topping-plan-g0 #1: 초기 재료는 allergen 미매핑이라 충돌배지가 못 잡음]
      if (window.confirm(`${food.name}(이)가 담긴 오늘 이후 식단표 항목을 함께 정리할까요?`)) {
        const n = await removeFutureGenerated(childId, foodKey, todayISO())
        if (n > 0) onToast(`앞으로의 식단에서 ${food.name} ${n}개를 정리했어요`)
        else if (n === 0) onToast('정리할 식단 항목이 없었어요')
        else onToast('식단 정리에 실패했어요. 식단표에서 직접 확인해주세요')
      }
    }
    else onToast(`${food.name} 안전으로 확인했어요`)
    onClose()
  }
  const doRemove = async () => {
    if (!childId || !allergen || busy) return
    setBusy(true); const ok = await removeAllergen(childId, allergen); setBusy(false)
    onToast(ok ? `${allergenLabel(allergen)}을(를) 알러지 목록에서 해제했어요` : '해제에 실패했어요'); onClose()
  }
  const doCancel = async () => {
    if (!childId || busy) return
    setBusy(true); const ok = await cancelTest(childId, foodKey); setBusy(false)
    onToast(ok ? `${food.name} 테스트를 취소했어요` : '취소에 실패했어요'); onClose()
  }

  const body = (
    <>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '2px 2px 12px' }}>
        <h2 style={{ flex: 1, fontSize: 17, fontWeight: 800, margin: 0 }}>{food.name}</h2>
        <button aria-label="닫기" onClick={onClose} style={{ background: 'none', border: 'none', color: 'var(--text-faint)', padding: 4 }}><X size={22} /></button>
      </div>

      <div style={{ background: 'var(--surface-alt)', borderRadius: 12, padding: '12px 14px', fontSize: 13, color: 'var(--text)', lineHeight: 1.6 }}>
        <b>테스트 방식</b> · 기존 안전 베이스에 {TEST_LEN}일간 소량으로.<br />{food.baseHint}
        {food.note && <><br /><span style={{ color: 'var(--text-muted)' }}>· {food.note}</span></>}
      </div>
      {food.caution && (
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginTop: 10, padding: '10px 12px', borderRadius: 10, background: 'var(--danger-bg)', color: 'var(--danger)', fontSize: 12.5, fontWeight: 600 }}>
          <AlertTriangle size={15} style={{ flexShrink: 0 }} /> {food.caution}
        </div>
      )}
      {!allergen && (
        <p style={{ margin: '10px 2px 0', fontSize: 12, color: 'var(--text-faint)', lineHeight: 1.55 }}>이 재료는 8대 알러지 표기 항목이 아니라, 이상 반응을 기록해도 레시피에서 <b>자동 제외되지 않아요</b>. 급여 시 직접 주의해 주세요.</p>
      )}
      <p style={{ margin: '10px 2px 14px', fontSize: 11.5, color: 'var(--text-faint)', lineHeight: 1.55 }}>{ROADMAP_DISCLAIMER}</p>

      {/* 액션 — 상태별 */}
      {confirm ? (
        <div style={{ background: confirm === 'allergic' ? 'var(--danger-bg)' : 'var(--brand-bg)', borderRadius: 12, padding: 14 }}>
          <p style={{ margin: '0 0 12px', fontSize: 13.5, fontWeight: 600, color: 'var(--text)', lineHeight: 1.5 }}>
            {confirm === 'allergic'
              ? <>이상 반응으로 기록할까요?{allergen && !inList && <> {allergenLabel(allergen)}이(가) 알러지 목록에 추가돼 관련 레시피가 제외됩니다.</>}</>
              : <>{food.name}을(를) 안전으로 확인할까요?</>}
          </p>
          <div style={{ display: 'flex', gap: 8 }}>
            <button className="btn ghost" style={{ flex: 1 }} onClick={() => setConfirm(null)} disabled={busy}>취소</button>
            <button className="btn" style={{ flex: 1, ...(confirm === 'allergic' ? { background: 'var(--danger)' } : {}) }} onClick={() => doJudge(confirm)} disabled={busy}>확인</button>
          </div>
        </div>
      ) : !st ? (
        <button className="btn" onClick={doStart} disabled={busy}><FlaskConical size={18} /> {busy ? '시작하는 중…' : `${TEST_LEN}일 테스트 시작`}</button>
      ) : st === 'testing' ? (
        <div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button className="btn" style={{ flex: 1, opacity: done ? 1 : 0.5 }} onClick={() => setConfirm('safe')} disabled={busy || !done}><Check size={18} /> 안전{!done && ` (D+${testDay(state?.testStartDate)}/${TEST_LEN})`}</button>
            <button className="btn" style={{ flex: 1, background: 'var(--danger)' }} onClick={() => setConfirm('allergic')} disabled={busy}><AlertTriangle size={18} /> 이상 반응</button>
          </div>
          {!done && <p style={{ margin: '10px 2px 0', fontSize: 12, color: 'var(--text-muted)', lineHeight: 1.5 }}>이상 반응(발진·구토 등)이 있으면 <b>언제든 즉시</b> 기록하세요. 안전 확인은 {TEST_LEN}일 관찰 후 가능해요.</p>}
          <button className="btn ghost" style={{ marginTop: 10 }} onClick={doCancel} disabled={busy}>테스트 취소</button>
        </div>
      ) : st === 'safe' ? (
        <div style={{ textAlign: 'center', padding: 12, background: 'var(--brand-bg)', borderRadius: 12, color: 'var(--on-tint-green)', fontWeight: 700, fontSize: 14 }}><Check size={16} style={{ verticalAlign: '-3px' }} /> 안전 확인됨</div>
      ) : (
        <div>
          <div style={{ textAlign: 'center', padding: 12, background: 'var(--danger-bg)', borderRadius: 12, color: 'var(--danger)', fontWeight: 700, fontSize: 14, marginBottom: 10 }}><AlertTriangle size={16} style={{ verticalAlign: '-3px' }} /> 이상 반응 기록됨 · 소아과 상담 권장</div>
          {allergen && inList && <button className="btn ghost" onClick={doRemove} disabled={busy}>알러지 목록에서 해제 (재확인 시)</button>}
          <button className="btn ghost" style={{ marginTop: 8 }} onClick={doStart} disabled={busy}>다시 테스트</button>
        </div>
      )}
    </>
  )

  return (
    <div className="modal-overlay" style={isDesktop ? undefined : { alignItems: 'flex-end', padding: 0 }} onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label={`${food.name} 테스트`} onClick={(e) => e.stopPropagation()}
        style={isDesktop
          ? { background: 'var(--surface)', borderRadius: 20, width: '100%', maxWidth: 440, padding: 24, maxHeight: '86vh', overflowY: 'auto' }
          : { background: 'var(--surface)', width: '100%', maxWidth: 'var(--app-max)', margin: '0 auto', borderRadius: '20px 20px 0 0', padding: '16px var(--pad) env(safe-area-inset-bottom, 16px)', maxHeight: '86vh', overflowY: 'auto' }}>
        {!isDesktop && <div style={{ width: 40, height: 4, borderRadius: 2, background: 'var(--border-strong)', margin: '0 auto 10px' }} />}
        {body}
      </div>
    </div>
  )
}

function Toast({ msg, onDone }: { msg: string; onDone: () => void }) {
  useEffect(() => { const t = setTimeout(onDone, msg.length > 40 ? 5200 : 2600); return () => clearTimeout(t) }, [msg]) // eslint-disable-line
  return (
    <div role="status" style={{ position: 'fixed', left: '50%', bottom: 'calc(72px + env(safe-area-inset-bottom, 0px))', transform: 'translateX(-50%)', background: 'var(--text)', color: 'var(--surface)', fontSize: 13, fontWeight: 600, padding: '12px 18px', borderRadius: 16, boxShadow: '0 6px 20px rgba(0,0,0,0.22)', zIndex: 60, maxWidth: 'min(92vw, 380px)', textAlign: 'center', lineHeight: 1.5 }}>{msg}</div>
  )
}

/** 초기 식단표 생성 시트 [토핑, docs/topping-plan-g0.md] — 시작일·재료 체크(순서 고정)·미리보기·병합 생성 */
function GenSheet({ childId, status, active, onClose, onToast, onDone }: {
  childId: string; status: Record<string, { status: string; testStartDate?: string }>
  active: { key: string; remain: number } | null
  onClose: () => void; onToast: (m: string) => void; onDone: () => void
}) {
  const today = todayISO()
  const [start, setStart] = useState(today)
  const [busy, setBusy] = useState(false)
  const early = roadmapByStage('early')
  const safeKeys = early.filter((f) => status[f.key]?.status === 'safe').map((f) => f.key)
  const candidates = early.filter((f) => !status[f.key]) // 미시작만(테스트중=자동 선두, 판정완료 제외)
  // 기본 체크 = 30일 수용분 [G0 #11]
  const budget = 30 - (active?.remain ?? 0)
  const [checkedSet, setCheckedSet] = useState<Set<string>>(
    () => new Set(candidates.slice(0, Math.max(1, Math.floor(budget / 3))).map((f) => f.key)))
  const checked = candidates.filter((f) => checkedSet.has(f.key)).map((f) => f.key) // 로드맵 순서 보존
  const foodKeys = active ? [active.key, ...checked] : checked
  const firstLen = active ? active.remain : 3
  const days = useMemo(
    () => (foodKeys.length ? buildEarlyPlanDays(start, foodKeys, safeKeys.filter((k) => ROADMAP_RECIPE[k]), firstLen) : []),
    [start, checkedSet, active?.key]) // eslint-disable-line
  const nameOf = (k: string | null) => (k ? roadmapFood(k)?.name ?? k : '—')
  const isGrainKey = (k: string) => (GRAIN_KEYS as readonly string[]).includes(k)
  const noBase = days.some((d) => !d.baseKey && !isGrainKey(d.newKey)) // 통과·체크 곡류 전무 [G1 P1]

  const run = async () => {
    if (busy || !foodKeys.length) return
    setBusy(true)
    const r = await generateEarlyPlan(childId, start, foodKeys, safeKeys, firstLen)
    setBusy(false)
    if (!r.ok) { onToast(r.error ?? '생성에 실패했어요'); return }
    onToast(`아침 식단 ${r.added}개를 만들었어요${r.skippedDays ? ` · 이미 계획이 있던 ${r.skippedDays}일은 건너뛰었어요` : ''}${r.missing.length ? ` · 레시피 준비 중이라 제외: ${r.missing.map(nameOf).join(', ')}` : ''}`)
    onDone()
  }

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-card" role="dialog" aria-modal="true" aria-label="초기 식단표 만들기" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 520, maxHeight: '86vh', display: 'flex', flexDirection: 'column' }}>
        <div style={{ display: 'flex', alignItems: 'center', marginBottom: 10 }}>
          <h2 style={{ fontSize: 16, fontWeight: 800, margin: 0, flex: 1 }}>초기 식단표 만들기</h2>
          <button className="adm-ic" aria-label="닫기" onClick={onClose}><X size={17} /></button>
        </div>
        <p style={{ margin: '0 0 12px', fontSize: 12.5, color: 'var(--text-muted)', lineHeight: 1.6 }}>
          새 재료는 <b>3일에 하나씩(아침)</b>, 통과한 재료 하나를 곁들여 배치해요. 이미 계획이 있는 날은 건드리지 않아요.
          {active && <> 지금 테스트 중인 <b>{nameOf(active.key)}</b>는 남은 {active.remain}일을 먼저 채워요.</>}
        </p>

        <label style={{ fontSize: 12.5, fontWeight: 800, color: 'var(--text-muted)' }}>시작일
          <input type="date" value={start} min={today} onChange={(e) => setStart(e.target.value || today)}
            style={{ display: 'block', marginTop: 4, height: 40, border: '1px solid var(--border-strong)', borderRadius: 10, padding: '0 10px', fontSize: 13.5, width: 170, background: 'var(--surface)' }} />
        </label>

        <p style={{ margin: '14px 0 6px', fontSize: 12.5, fontWeight: 800, color: 'var(--text-muted)' }}>테스트할 재료 <span style={{ fontWeight: 600 }}>(로드맵 순서 고정 · {checked.length}개 = 약 {checked.length * 3 + (active?.remain ?? 0)}일)</span></p>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
          {candidates.map((f) => (
            <button key={f.key} className={`chip ${checkedSet.has(f.key) ? 'on' : ''}`} aria-pressed={checkedSet.has(f.key)}
              onClick={() => setCheckedSet((s) => { const n = new Set(s); n.has(f.key) ? n.delete(f.key) : n.add(f.key); return n })}>
              {f.name}
            </button>
          ))}
          {candidates.length === 0 && <p style={{ fontSize: 12.5, color: 'var(--text-faint)', margin: 0 }}>초기 재료를 모두 시작했어요.</p>}
        </div>

        <p style={{ margin: '14px 0 6px', fontSize: 12.5, fontWeight: 800, color: 'var(--text-muted)' }}>미리보기 ({days.length}일)</p>
        {noBase && <p style={{ margin: '0 0 6px', fontSize: 12, color: 'var(--warn, #b45309)', lineHeight: 1.5 }}>통과한 곡류가 없어 일부 날은 베이스 죽 없이 큐브만 담겨요. 쌀 등 곡류부터 체크하는 걸 추천해요.</p>}
        <div style={{ overflowY: 'auto', border: '1px solid var(--border-soft)', borderRadius: 12, flex: 1, minHeight: 120 }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12.5 }}>
            <thead><tr style={{ position: 'sticky', top: 0, background: 'var(--surface-alt)' }}>
              <th style={thG}>날짜</th><th style={thG}>베이스</th><th style={thG}>NEW (3일)</th><th style={thG}>곁들임</th></tr></thead>
            <tbody>
              {days.map((d, i) => {
                const isNewDay = i === 0 || (i >= firstLen && (i - firstLen) % 3 === 0) // 첫 블록=firstLen일 [최종QC P2]
                return (
                <tr key={d.date} style={{ borderTop: '1px solid var(--border-soft)', background: isNewDay ? 'var(--brand-bg)' : undefined }}>
                  <td style={tdG}>{d.date.slice(5).replace('-', '.')}</td>
                  <td style={{ ...tdG, color: d.baseKey ? undefined : 'var(--text-muted)' }}>{d.baseKey ? `${nameOf(d.baseKey)}죽` : '—'}</td>
                  <td style={{ ...tdG, fontWeight: isNewDay ? 800 : 500 }}>{isGrainKey(d.newKey) ? `${nameOf(d.newKey)}죽` : `${nameOf(d.newKey)} 큐브`}{isNewDay && <span style={{ marginLeft: 5, fontSize: 9.5, fontWeight: 900, color: 'var(--brand-strong)', border: '1.5px solid var(--brand-strong)', borderRadius: 5, padding: '1px 4px', verticalAlign: '1px' }}>NEW</span>}</td>
                  <td style={tdG}>{d.sideKey ? `${nameOf(d.sideKey)} 큐브` : '—'}</td>
                </tr>
              )})}
            </tbody>
          </table>
        </div>

        <div style={{ display: 'flex', gap: 8, marginTop: 14 }}>
          <button className="btn ghost" style={{ flex: 1 }} onClick={onClose} disabled={busy}>취소</button>
          <button className="btn" style={{ flex: 1.4 }} onClick={run} disabled={busy || !foodKeys.length}>
            {busy ? '생성 중…' : `식단표에 담기 (${days.length}일)`}
          </button>
        </div>
      </div>
    </div>
  )
}

const thG: React.CSSProperties = { textAlign: 'left', padding: '7px 10px', fontSize: 11.5, color: 'var(--text-faint)', whiteSpace: 'nowrap' }
const tdG: React.CSSProperties = { padding: '7px 10px' }
