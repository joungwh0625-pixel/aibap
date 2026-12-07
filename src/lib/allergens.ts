import { useEffect, useState } from 'react'
import { supabase } from './supabase'
import type { Allergen } from '../data/types'
import { ALLERGENS as FALLBACK8 } from '../data/constants'

// 알러지 성분 DB화 [R3b S4]. 표시층은 비활성 포함 전체(#7), 선택 UI만 활성 필터.
// implies = 상위 통합키(새우→갑각류). 충돌/제외 비교는 expand()로 양방향 확장(#1 — 안전).
export interface AllergenDef { key: Allergen; label: string; grp: string; implies: Allergen[]; sort: number; isActive: boolean }

let cache: AllergenDef[] | null = null
let inflight: Promise<AllergenDef[]> | null = null

// 시드 22종의 포함관계 정적 사본 [G1 ★1] — DB 캐시 부재 시에도 implies 확장이 죽지 않는 안전망.
// DB에서 어드민이 추가한 관계는 캐시 로드 후 합산(정적∪DB — 초과 확장은 안전측).
const STATIC_IMPLIES: Record<string, string[]> = {
  shrimp: ['crustacean'], crab: ['crustacean'], walnut: ['nut'], pinenut: ['nut'], mackerel: ['fish'],
}
const STATIC_LABELS: Record<string, string> = {
  buckwheat: '메밀', mackerel: '고등어', crab: '게', shrimp: '새우', pork: '돼지고기', peach: '복숭아',
  tomato: '토마토', sulfite: '아황산류', walnut: '호두', chicken: '닭고기', beef: '쇠고기', squid: '오징어', shellfish: '조개류', pinenut: '잣',
}

// 로드 실패 시 정적 8종 폴백(#11 — 빈 목록으로 알러지 0개 저장되는 안전구멍 차단)
const fallback = (): AllergenDef[] => FALLBACK8.map((a, i) => ({ key: a.key, label: a.label, grp: '주요 성분', implies: [], sort: i, isActive: true }))

const subs = new Set<() => void>()
const emit = () => subs.forEach((f) => f())

export async function getAllergens(force = false): Promise<AllergenDef[]> {
  if (cache && !force) return cache
  if (inflight && !force) return inflight
  inflight = (async (): Promise<AllergenDef[]> => {
    const { data, error } = await supabase.from('allergens').select('key,label,grp,implies,sort,is_active').order('sort')
    inflight = null
    if (error || !data?.length) {
      console.error('[allergens]', error?.message ?? 'empty')
      if (!cache) { cache = fallback(); emit() } // [★1] 실패도 캐시 고정 — expand가 세션 내내 무확장으로 죽는 것 방지(정적 implies는 아래서 항상 적용)
      return cache ?? fallback()
    }
    const next = data.map((r) => ({ key: r.key as Allergen, label: r.label as string, grp: r.grp as string, implies: (r.implies ?? []) as Allergen[], sort: r.sort as number, isActive: r.is_active as boolean }))
    cache = next
    emit()
    return next
  })()
  return inflight
}
export function invalidateAllergens() { cache = null }
getAllergens() // 모듈 로드 시 프리로드(동기 expand/label의 캐시 확보)

/** 양방향 확장: keys ∪ 상위(implies) ∪ 하위. 캐시 유무와 무관하게 정적 관계는 항상 적용 [★1 안전]. */
export function expandAllergens(keys: Allergen[]): Allergen[] {
  if (!keys.length) return keys
  const out = new Set(keys)
  for (const k of keys) {
    STATIC_IMPLIES[k]?.forEach((p) => out.add(p))
    for (const [child, parents] of Object.entries(STATIC_IMPLIES)) if (parents.includes(k)) out.add(child)
    if (cache) {
      const def = cache.find((a) => a.key === k)
      def?.implies.forEach((p) => out.add(p))                       // 새우 → 갑각류
      cache.filter((a) => a.implies.includes(k)).forEach((a) => out.add(a.key)) // 갑각류 → 새우·게
    }
  }
  return [...out]
}

/** 라벨 — DB → 정적 사본 → 폴백8종. raw key 노출 금지(#7·G1 #9). */
export function allergenLabelOf(key: Allergen): string {
  return cache?.find((a) => a.key === key)?.label
    ?? STATIC_LABELS[key]
    ?? FALLBACK8.find((a) => a.key === key)?.label
    ?? '기타 성분'
}

/** grp별 묶기(온보딩 UI #11) — 선택용은 활성만 */
export function allergenGroups(defs: AllergenDef[], activeOnly = true): { grp: string; items: AllergenDef[] }[] {
  const out: { grp: string; items: AllergenDef[] }[] = []
  for (const d of defs) {
    if (activeOnly && !d.isActive) continue
    let g = out.find((x) => x.grp === d.grp)
    if (!g) { g = { grp: d.grp, items: [] }; out.push(g) }
    g.items.push(d)
  }
  return out
}

export function useAllergens(): AllergenDef[] | null {
  const [defs, setDefs] = useState<AllergenDef[] | null>(cache)
  useEffect(() => {
    let a = true
    const cb = () => { if (a) setDefs(cache) }
    subs.add(cb)
    getAllergens().then((d) => a && setDefs(d))
    return () => { a = false; subs.delete(cb) }
  }, [])
  return defs
}
