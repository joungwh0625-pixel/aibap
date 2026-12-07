import { useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { SearchX } from 'lucide-react'
import type { MonthStage, Recipe } from '../data/types'
import { STAGES } from '../data/constants'
import { useChild } from '../lib/childStore'
import { useIsDesktop } from '../lib/useIsDesktop'
import { stageOf } from '../lib/monthStage'
import { listRecipes, type SortKey } from '../lib/db'
import { useCategories, rootsOf, subsOf } from '../lib/categories'
import { useMeta } from '../lib/meta'
import TopBar from '../components/TopBar'
import { CardG, DeskCard } from '../components/RecipeCards'
import { EmptyState, Skeleton } from '../components/ui'

// 레거시 ?category=미음 (text key) → 1차 name 변환 [G0 #7 · 7/18 C안 재편: 미음·죽→미음/죽·진밥, 진밥→죽·진밥]
const LEGACY_MAP: Record<string, string> = { 죽: '죽·진밥', '미음·죽': '미음', 진밥: '죽·진밥' }

const SORTS: { key: SortKey; label: string }[] = [
  { key: 'recommend', label: '추천순' },
  { key: 'latest', label: '최신순' },
  { key: 'popular', label: '인기순' },
]

export default function Explore() {
  useMeta({
    title: '이유식·유아식 레시피 탐색 — 월령·재료·카테고리별 | 아이밥',
    description: '초기·중기·후기·완료기·유아식 레시피를 월령과 재료, 카테고리(미음·큐브·죽·진밥·밥·국·탕·반찬·간식)별로 찾아보세요.',
    path: '/explore',
  }) // 최상위 공개 허브 메타 부재 → 홈 메타 상속되던 결함 [최종QC ★]
  const [sp, setSp] = useSearchParams()
  const child = useChild()
  const isDesktop = useIsDesktop()

  const cats = useCategories()

  const rawStage = sp.get('stage')
  // 'all'도 URL 값으로 인정 — 홈 퀵메뉴는 전체 연령으로 진입(콘텐츠 적을 때 빈 화면 방지) [GH 7/19]
  const urlStage = rawStage === 'all' ? ('all' as const) : STAGES.some((s) => s.key === rawStage) ? (rawStage as MonthStage) : null // [G1-C11]
  const [stage, setStage] = useState<MonthStage | 'all'>(urlStage ?? (child ? stageOf(child.birthDate) : 'all'))
  const [excludeAllergy, setExcludeAllergy] = useState<boolean>(!!child?.allergies.length)
  const touchedExclude = useRef(false) // 사용자가 직접 토글하면 자동 동기화 중단
  // 안전 기본값이 mount 타이밍에 좌우되지 않게 — child 늦게 로드돼도 알러지 있으면 ON [최종QC ★]
  useEffect(() => { if (!touchedExclude.current && child?.allergies.length) setExcludeAllergy(true) }, [child])
  const [sort, setSort] = useState<SortKey>('recommend')
  const [list, setList] = useState<Recipe[] | null>(null)

  const excluded = useMemo(() => (excludeAllergy ? child?.allergies ?? [] : []), [excludeAllergy, child])

  // 카테고리 필터 = URL 단일 소스 (cat=1차 id, ing=2차 id). 해석 불가 id는 드롭 [G0 #12]
  const roots = useMemo(() => (cats ? rootsOf(cats).filter((c) => c.isActive) : []), [cats])
  const catId = useMemo(() => {
    const v = sp.get('cat')
    return v && roots.some((c) => c.id === v) ? v : null
  }, [sp, roots])
  const subs = useMemo(() => (cats && catId ? subsOf(cats, catId).filter((c) => c.isActive) : []), [cats, catId])
  const ingId = useMemo(() => {
    const v = sp.get('ing')
    return v && subs.some((c) => c.id === v) ? v : null
  }, [sp, subs])

  // 레거시 ?category=미음 → cat id로 1회 변환 [G0 #7]
  useEffect(() => {
    const legacy = sp.get('category')
    if (!legacy || !cats) return
    const name = LEGACY_MAP[legacy] ?? legacy
    const root = rootsOf(cats).find((c) => c.name === name)
    const n = new URLSearchParams(sp)
    n.delete('category')
    if (root) n.set('cat', root.id)
    setSp(n, { replace: true })
  }, [sp, cats]) // eslint-disable-line

  const setCat = (id: string | null) => {
    const n = new URLSearchParams(sp)
    n.delete('ing')
    if (id) n.set('cat', id); else n.delete('cat')
    setSp(n, { replace: true })
  }
  const setIng = (id: string | null) => {
    const n = new URLSearchParams(sp)
    if (id) n.set('ing', id); else n.delete('ing')
    setSp(n, { replace: true })
  }

  // 후기+ = 재료 우선 탐색 [C안 7/18 — 위스키: 후기·완료기부터는 재료별이 편함]
  const lateStage = stage === 'late' || stage === 'complete' || stage === 'toddler'
  // 스테이지는 URL에도 기록 — ?ingn 딥링크가 수신 환경에서 무시되는 것 방지 [G1 ★1]
  const pickStage = (s: MonthStage | 'all') => {
    setStage(s)
    const n = new URLSearchParams(sp)
    if (s === 'all') n.delete('stage'); else n.set('stage', s)
    if (!(s === 'late' || s === 'complete' || s === 'toddler')) n.delete('ingn')
    setSp(n, { replace: true })
  }
  const ingGroups = useMemo(() => {
    if (!cats) return []
    const act = new Set(cats.filter((c) => !c.parentId && c.isActive).map((c) => c.id)) // 부모 1차 비활성 시 하위도 숨김 [G1 P2]
    const m = new Map<string, string[]>()
    for (const c of cats) if (c.parentId && c.isActive && act.has(c.parentId)) m.set(c.name, [...(m.get(c.name) ?? []), c.id])
    return [...m.entries()].map(([name, ids]) => ({ name, ids }))
  }, [cats])
  const ingName = useMemo(() => {
    const v = sp.get('ingn')
    return v && ingGroups.some((g) => g.name === v) ? v : null
  }, [sp, ingGroups])
  const setIngName = (name: string | null) => {
    const n = new URLSearchParams(sp)
    n.delete('ing')
    if (name) n.set('ingn', name); else n.delete('ingn')
    setSp(n, { replace: true })
  }

  useEffect(() => {
    let alive = true
    setList(null)
    // 카테고리 딥링크는 cats 로드까지 조회 보류 — 전체목록 깜빡임 방지 [G1 #11]
    if ((sp.get('cat') || sp.get('category') || sp.get('ingn')) && !cats) return // ingn 딥링크도 cats 대기 [G1 ★2]
    const grp = lateStage && ingName ? ingGroups.find((g) => g.name === ingName) : null
    listRecipes({ stage: stage === 'all' ? undefined : stage, categoryId: catId ?? undefined, ingredientId: !lateStage && ingId ? ingId : undefined, ingredientIds: grp?.ids, excludeAllergens: excluded, sort })
      .then((r) => alive && setList(r))
    return () => { alive = false }
  }, [stage, catId, ingId, ingName, excluded, sort, cats]) // eslint-disable-line

  const filters = (
    <>
      <div className="filterbar">
        <button className={`chip ${stage === 'all' ? 'on' : ''}`} aria-pressed={stage === 'all'} onClick={() => pickStage('all')}>전체 연령</button>
        {STAGES.map((s) => (
          <button key={s.key} className={`chip ${stage === s.key ? 'on' : ''}`} aria-pressed={stage === s.key} onClick={() => pickStage(s.key)}>{s.label}</button>
        ))}
      </div>
      {/* 후기+ = 재료 칩을 1차보다 위로 승격(전 1차 통합 이름 그룹) [C안 7/18] */}
      {lateStage && ingGroups.length > 0 && (
        <div className="filterbar" style={{ paddingTop: 0 }}>
          <button className={`chip ${!ingName ? 'on' : ''}`} aria-pressed={!ingName} onClick={() => setIngName(null)}>재료 전체</button>
          {ingGroups.map((g) => (
            <button key={g.name} className={`chip ${ingName === g.name ? 'on' : ''}`} aria-pressed={ingName === g.name} onClick={() => setIngName(ingName === g.name ? null : g.name)}>
              {g.name}
            </button>
          ))}
        </div>
      )}
      {roots.length > 0 && (
        <div className="filterbar" style={{ paddingTop: 0 }}>
          <button className={`chip ${!catId ? 'on' : ''}`} aria-pressed={!catId} onClick={() => setCat(null)}>전체</button>
          {roots.map((c) => (
            <button key={c.id} className={`chip ${catId === c.id ? 'on' : ''}`} aria-pressed={catId === c.id} onClick={() => setCat(catId === c.id ? null : c.id)}>
              {c.name}{/* 탐색 칩은 글만 — 아이콘 박스가 칩 안에서 어색 [GH 7/18 #5] */}
            </button>
          ))}
        </div>
      )}
      {!lateStage && catId && subs.length > 0 && (
        <div className="filterbar" style={{ paddingTop: 0 }}>
          <button className={`chip ${!ingId ? 'on' : ''}`} aria-pressed={!ingId} onClick={() => setIng(null)}>재료 전체</button>
          {subs.map((c) => (
            <button key={c.id} className={`chip ${ingId === c.id ? 'on' : ''}`} aria-pressed={ingId === c.id} onClick={() => setIng(ingId === c.id ? null : c.id)}>
              {c.name}
            </button>
          ))}
        </div>
      )}
      <div className="filterbar" style={{ paddingTop: 0, alignItems: 'center' }}>
        {!!child?.allergies.length && (
          <button className={`chip ${excludeAllergy ? 'on' : ''}`} aria-pressed={excludeAllergy} onClick={() => { touchedExclude.current = true; setExcludeAllergy((v) => !v) }}>
            알러지 제외 {excludeAllergy ? 'ON' : 'OFF'}
          </button>
        )}
        <span style={{ flex: 1 }} />
        {SORTS.map((s) => (
          <button key={s.key} onClick={() => setSort(s.key)} aria-pressed={sort === s.key}
            style={{ background: 'none', border: 'none', fontSize: 12.5, fontWeight: sort === s.key ? 800 : 600, color: sort === s.key ? 'var(--text)' : 'var(--text-faint)', flexShrink: 0, minHeight: 40, padding: '0 6px' }}>
            {s.label}
          </button>
        ))}
      </div>
    </>
  )

  const empty = <EmptyState icon={<SearchX size={40} />} title="조건에 맞는 레시피가 없어요" sub="연령·알러지 필터를 조절해 보세요." />

  if (isDesktop) {
    return (
      <div style={{ paddingTop: 20 }}>
        <h2 className="desk-section-title">레시피 탐색</h2>
        {filters}
        {list === null ? (
          <div className="desk-grid">{[0, 1, 2, 3, 4, 5].map((i) => <div key={i}><Skeleton style={{ aspectRatio: '16/10', height: 'auto' }} /><Skeleton h={14} style={{ marginTop: 10 }} /></div>)}</div>
        ) : list.length ? (
          <div className="desk-grid">{list.map((r) => <DeskCard key={r.slug} recipe={r} />)}</div>
        ) : empty}
      </div>
    )
  }

  return (
    <>
      <TopBar />
      {filters}
      {list === null ? (
        <div className="grid2">{[0, 1, 2, 3].map((i) => <div key={i}><Skeleton style={{ aspectRatio: '4 / 3', height: 'auto' }} /><Skeleton h={12} style={{ marginTop: 8 }} /></div>)}</div>
      ) : list.length ? (
        <div className="grid2">{list.map((r) => <CardG key={r.slug} recipe={r} />)}</div>
      ) : empty}
    </>
  )
}
