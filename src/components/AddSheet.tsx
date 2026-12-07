import { useEffect, useState } from 'react'
import { X, Search as SearchIcon } from 'lucide-react'
import type { MonthStage, Allergen, Recipe } from '../data/types'
import { listRecipes, searchRecipes, getBySlugs } from '../lib/db'
import { expandAllergens } from '../lib/allergens'
import { useScraps } from '../lib/scrapStore'
import { useIsDesktop } from '../lib/useIsDesktop'
import { MEALS, type MealType } from '../lib/mealPlan'
import { Thumb, EmptyState, Skeleton } from './ui'
import { SearchX } from 'lucide-react'

const DOW = ['일', '월', '화', '수', '목', '금', '토']
function slotLabel(dateISO: string, meal: MealType): string {
  const d = new Date(dateISO + 'T00:00:00')
  const ml = MEALS.find((m) => m.key === meal)?.label ?? ''
  return `${d.getMonth() + 1}/${d.getDate()}(${DOW[d.getDay()]}) ${ml}에 담기`
}

export default function AddSheet({ date, meal, stage, allergies, addedIds = [], onClose, onPick }: {
  date: string; meal: MealType; stage: MonthStage; allergies: Allergen[]
  addedIds?: string[] // 이미 담긴 레시피 — '담김' 비활성(시트 유지형 재탭 방지 [R4b G0 #9])
  onClose: () => void; onPick: (r: Recipe) => void
}) {
  const isDesktop = useIsDesktop()
  const scraps = useScraps()
  const [tab, setTab] = useState<'recommend' | 'scrap'>('recommend')
  const [q, setQ] = useState('')
  const [dq, setDq] = useState('') // 디바운스된 검색어 [codex C10]
  const [list, setList] = useState<Recipe[] | null>(null)
  const allergyKey = allergies.join(',')

  useEffect(() => { const t = setTimeout(() => setDq(q.trim()), 280); return () => clearTimeout(t) }, [q])

  useEffect(() => {
    let alive = true
    setList(null)
    // [codex C3] 모든 경로에서 아이 알러지 레시피 제외(안전) — 검색·스크랩도. implies 확장(S4)
    const expanded = expandAllergens(allergies)
    const excl = (rs: Recipe[]) => rs.filter((r) => !r.allergenFlags.some((a) => expanded.includes(a)))
    const run = async (): Promise<Recipe[]> => {
      if (dq) return excl(await searchRecipes(dq))
      if (tab === 'scrap') return excl(await getBySlugs(scraps))
      return excl(await listRecipes({ stage, excludeAllergens: allergies, sort: 'popular' }))
    }
    run().then((r) => { if (alive) setList(r) })
    return () => { alive = false }
  }, [tab, dq, stage, allergyKey, scraps]) // eslint-disable-line

  const body = (
    <>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '4px 4px 12px' }}>
        <h2 style={{ flex: 1, fontSize: 16, fontWeight: 800, margin: 0 }}>{slotLabel(date, meal)}</h2>
        <button aria-label="닫기" onClick={onClose} style={{ background: 'none', border: 'none', color: 'var(--text-faint)', padding: 4 }}><X size={22} /></button>
      </div>
      <div className="search-pill" style={{ background: 'var(--surface-alt)', marginBottom: 10, flex: '0 0 auto', height: 40 }}>
        <SearchIcon size={16} />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="레시피 검색" aria-label="레시피 검색"
          style={{ flex: 1, border: 'none', background: 'none', fontSize: 14, color: 'var(--text)', outline: 'none' }} />
      </div>
      {!q && (
        <div className="stage-tabs" style={{ border: 'none', gap: 16, marginBottom: 4 }}>
          <button className={`stage-tab ${tab === 'recommend' ? 'on' : ''}`} onClick={() => setTab('recommend')}>추천</button>
          <button className={`stage-tab ${tab === 'scrap' ? 'on' : ''}`} onClick={() => setTab('scrap')}>스크랩</button>
        </div>
      )}
      <div style={{ overflowY: 'auto', flex: 1, minHeight: 0 }}>
        {list === null ? (
          <div style={{ padding: 8 }}>{[0, 1, 2].map((i) => <Skeleton key={i} h={64} style={{ margin: '8px 0' }} />)}</div>
        ) : list.length ? (
          list.map((r) => (
            <div key={r.slug} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 4px', borderBottom: '1px solid var(--border-soft)' }}>
              <Thumb recipe={r} className="" />
              <span style={{ flex: 1 }}>
                <span style={{ display: 'block', fontSize: 14, fontWeight: 600, color: 'var(--text)' }}>{r.title}</span>
                <span style={{ display: 'block', fontSize: 12, color: 'var(--text-faint)', marginTop: 2 }}>{r.cookMinutes}분</span>
              </span>
              {addedIds.includes(r.id) ? (
                <span className="chip" style={{ height: 32, opacity: 0.55 }}>담김</span>
              ) : (
                <button className="chip on" style={{ height: 32 }} onClick={() => onPick(r)}>담기</button>
              )}
            </div>
          ))
        ) : (
          <EmptyState icon={<SearchX size={36} />} title={tab === 'scrap' && !q ? '스크랩한 레시피가 없어요' : '레시피가 없어요'} />
        )}
      </div>
    </>
  )

  if (isDesktop) {
    return (
      <div className="modal-overlay" onClick={onClose}>
        <div className="modal-card" role="dialog" aria-modal="true" aria-label="레시피 담기" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 460, maxHeight: '80vh', display: 'flex', flexDirection: 'column' }}>{body}</div>
      </div>
    )
  }
  return (
    <div className="modal-overlay" style={{ alignItems: 'flex-end', padding: 0 }} onClick={onClose}>
      <div onClick={(e) => e.stopPropagation()} style={{ background: 'var(--surface)', width: '100%', maxWidth: 'var(--app-max)', margin: '0 auto', borderRadius: '20px 20px 0 0', padding: '16px var(--pad) env(safe-area-inset-bottom, 16px)', maxHeight: '80vh', display: 'flex', flexDirection: 'column' }}>
        <div style={{ width: 40, height: 4, borderRadius: 2, background: 'var(--border-strong)', margin: '0 auto 10px' }} />
        {body}
      </div>
    </div>
  )
}
