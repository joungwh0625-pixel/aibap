import { supabase } from './supabase'
import { getUserId } from './authStore'
import { expandAllergens } from './allergens'
import type { MonthStage, Allergen } from '../data/types'
import { addWeeks, weekDays, ymd } from './week'
import { listRecipes } from './db'

export type MealType = 'breakfast' | 'lunch' | 'dinner'
export const MEALS: { key: MealType; label: string }[] = [
  { key: 'breakfast', label: '아침' },
  { key: 'lunch', label: '점심' },
  { key: 'dinner', label: '저녁' },
]

export interface SlotRecipe { slug: string; title: string; monthStage: MonthStage; cookMinutes?: number; category?: string; deleted?: boolean; allergens: Allergen[]; recipeId?: string }
// [R4b D29] 한 끼 = 레시피 배열(큐브 조합). key = `${date}|${mealType}`
export type WeekPlan = Record<string, SlotRecipe[]>
export const slotKey = (date: string, m: MealType) => `${date}|${m}`
/** 끼니 표시명(축약): "A" 또는 "A 외 N" — 정렬은 getWeekPlan(created_at) 기준 [G0 #2] */
export const slotTitle = (rs: SlotRecipe[] | undefined): string | undefined =>
  rs?.length ? (rs.length === 1 ? rs[0].title : `${rs[0].title} 외 ${rs.length - 1}`) : undefined
/** 끼니 전체명(스냅샷용): "A·B·C" 200자 컷 — 판정 참고가 은닉되지 않게 [G0 #8] */
export const slotFullTitle = (rs: SlotRecipe[] | undefined): string | undefined =>
  rs?.length ? rs.map((r) => r.title).join('·').slice(0, 200) : undefined
/** 멀티 슬롯 충돌 union — 첫 레시피만 보는 오수정 금지 [G0 ★1] */
export const slotConflictsAll = (rs: SlotRecipe[] | undefined, childAllergies: Allergen[]): Allergen[] => {
  if (!rs?.length) return []
  const out = new Set<Allergen>()
  for (const r of rs) slotConflicts(r, childAllergies).forEach((a) => out.add(a))
  return [...out]
}

type Row = Record<string, any>
function mapRecipe(r: Row | null): SlotRecipe {
  if (!r) return { slug: '', title: '삭제된 레시피', monthStage: 'early', deleted: true, allergens: [] } // 미공개/삭제 [R2-D8]
  return { slug: r.slug, title: r.title, monthStage: r.month_stage, cookMinutes: r.cook_minutes, category: r.category, allergens: (r.allergen_flags ?? []) as Allergen[] }
}

/** 슬롯 레시피가 아이 알러지와 충돌하는 성분 [#1 안전배지]. implies 양방향 확장(새우⊂갑각류, S4) */
export const slotConflicts = (slot: SlotRecipe, childAllergies: Allergen[]): Allergen[] => {
  const expanded = expandAllergens(childAllergies)
  return slot.allergens.filter((a) => expanded.includes(a))
}

export async function getWeekPlan(childId: string, weekStart: string): Promise<WeekPlan | null> {
  const { data, error } = await supabase.from('meal_plan_items')
    .select('date, meal_type, recipe_id, created_at, recipes(slug,title,month_stage,cook_minutes,category,allergen_flags)')
    .eq('child_id', childId).gte('date', weekStart).lt('date', addWeeks(weekStart, 1))
    .order('created_at').order('id') // 슬롯 내 순서 결정적 — "A 외 N"의 A 고정 [G0 #2]
  if (error) { console.error('[mealPlan.getWeekPlan]', error.message); return null } // 실패≠빈 식단 [최종QC ★]
  const out: WeekPlan = {}
  for (const it of data ?? []) {
    const k = slotKey(it.date as string, it.meal_type as MealType)
    ;(out[k] ??= []).push({ ...mapRecipe(it.recipes as Row | null), recipeId: it.recipe_id as string })
  }
  return out
}

/** 월뷰 도트: 날짜별 채워진 끼니 수(0~3, distinct meal_type — 멀티 레시피여도 끼니 1) [R4 D25 #2·D29] */
export async function getPlanDots(childId: string, from: string, to: string): Promise<Record<string, number>> {
  const { data, error } = await supabase.from('meal_plan_items')
    .select('date, meal_type').eq('child_id', childId).gte('date', from).lte('date', to)
  if (error) { console.error('[mealPlan.getPlanDots]', error.message); return {} }
  const sets: Record<string, Set<string>> = {}
  for (const it of data ?? []) (sets[it.date as string] ??= new Set()).add(it.meal_type as string)
  return Object.fromEntries(Object.entries(sets).map(([d, s]) => [d, s.size]))
}

/** 끼니에 레시피 추가 [R4b D29 — 교체형 폐기]. 이미 담긴 레시피(23505)는 성공 취급. 상한 초과는 에러 메시지. */
export async function addToSlot(childId: string, date: string, meal: MealType, recipeId: string): Promise<{ ok: boolean; error?: string }> {
  const uid = getUserId(); if (!uid) return { ok: false, error: '로그인이 필요해요' }
  const { error } = await supabase.from('meal_plan_items')
    .insert({ user_id: uid, child_id: childId, date, meal_type: meal, recipe_id: recipeId })
  if (error) {
    if (error.code === '23505') return { ok: true } // 이미 담김(새로 담은 것이 아니라 세지 않는다)
    console.error('[mealPlan.addToSlot]', error.message)
    // errcode로 판별(메시지 문자열 의존 금지 [G0 #4]) — 23514 = 슬롯 상한 트리거
    return { ok: false, error: error.code === '23514' ? '한 끼에는 레시피를 8개까지 담을 수 있어요' : '담기에 실패했어요' }
  }
  track('add_to_meal_plan', { item_id: recipeId, meal_type: meal })
  return { ok: true }
}

/** 끼니에서 특정 레시피 제거 [D29] */
export async function removeSlot(childId: string, date: string, meal: MealType, recipeId: string): Promise<boolean> {
  const uid = getUserId(); if (!uid) return false
  const { error } = await supabase.from('meal_plan_items').delete()
    .eq('user_id', uid).eq('child_id', childId).eq('date', date).eq('meal_type', meal).eq('recipe_id', recipeId)
  if (error) { console.error('[mealPlan.removeSlot]', error.message); return false }
  return true
}

/** 지난주(또는 임의 주) → 대상 주로 복사 — 기존 계획에 **병합**(D29). 반환 -1=에러(0=원본 없음과 구분 [G0 #4]). */
export async function copyWeek(childId: string, fromWeekStart: string, toWeekStart: string): Promise<number> {
  const uid = getUserId(); if (!uid) return -1
  const { data, error: se } = await supabase.from('meal_plan_items')
    .select('date, meal_type, recipe_id, recipes(is_published)')
    .eq('child_id', childId).gte('date', fromWeekStart).lt('date', addWeeks(fromWeekStart, 1))
  if (se) { console.error('[mealPlan.copyWeek.select]', se.message); return -1 } // 에러≠원본없음 [G0 #4·최종QC ★]
  const pub = (data ?? []).filter((it) => (it.recipes as Row | null)?.is_published)
  if (!pub.length) return 0
  const shift = Math.round((new Date(toWeekStart).getTime() - new Date(fromWeekStart).getTime()) / 86400000)
  let rows = pub.map((it) => {
    const d = new Date((it.date as string) + 'T00:00:00'); d.setDate(d.getDate() + shift)
    return { user_id: uid, child_id: childId, date: ymd(d), meal_type: it.meal_type, recipe_id: it.recipe_id as string }
  })
  // [G1 #5] 대상 끼니 cap(8) 초과분은 사전 필터 — 한 행의 23514가 주간 복사 전체를 롤백시키는 것 방지
  const target = await getWeekPlan(childId, toWeekStart)
  if (target === null) return -1
  const used: Record<string, number> = {}
  for (const [k, v] of Object.entries(target)) used[k] = v.length
  const existIds = new Set(Object.entries(target).flatMap(([k, v]) => v.map((r) => `${k}|${r.recipeId}`)))
  rows = rows.filter((r) => {
    const k = slotKey(r.date, r.meal_type as MealType)
    if (existIds.has(`${k}|${r.recipe_id}`)) return true // 중복은 conflict-skip이 처리
    if ((used[k] ?? 0) >= 8) { console.warn('[copyWeek] cap 초과 스킵:', k); return false }
    used[k] = (used[k] ?? 0) + 1
    return true
  })
  if (!rows.length) return 0
  const { error } = await supabase.from('meal_plan_items').upsert(rows, { onConflict: 'user_id,child_id,date,meal_type,recipe_id', ignoreDuplicates: true })
  if (error) { console.error('[mealPlan.copyWeek]', error.message); return -1 }
  return rows.length
}

export interface ShopItem { name: string; count: number; coupangUrl?: string; amounts: string[] }
/** 주간 식단 → 재료 집계. count = 레시피 등장횟수(수량 근사, P8). coupangUrl = 재료명당 대표(P4). */
export async function getShoppingList(childId: string, weekStart: string): Promise<ShopItem[] | null> {
  const { data: items, error: ie } = await supabase.from('meal_plan_items')
    .select('recipe_id, recipes(is_published)')
    .eq('child_id', childId).gte('date', weekStart).lt('date', addWeeks(weekStart, 1))
  if (ie) { console.error('[mealPlan.shopping]', ie.message); return null } // 실패≠빈 목록 [최종QC ★]
  const occ: Record<string, number> = {}
  for (const it of items ?? []) if ((it.recipes as Row | null)?.is_published) occ[it.recipe_id as string] = (occ[it.recipe_id as string] || 0) + 1
  const ids = Object.keys(occ)
  if (!ids.length) return []
  const { data: ings, error: ge } = await supabase.from('recipe_ingredients').select('name, amount, coupang_url, recipe_id').in('recipe_id', ids)
  if (ge) { console.error('[mealPlan.shopping.ings]', ge.message); return null }
  const byName = new Map<string, { name: string; count: number; coupangUrl?: string; amounts: Set<string> }>()
  const seen = new Set<string>() // (recipe_id|name) 중복 재료 행 방지 [codex C9]
  for (const ing of ings ?? []) {
    const c = occ[ing.recipe_id as string] || 0
    if (!c) continue
    const dedup = `${ing.recipe_id}|${ing.name}`
    if (seen.has(dedup)) continue
    seen.add(dedup)
    const e = byName.get(ing.name as string) ?? { name: ing.name as string, count: 0, amounts: new Set<string>() }
    e.count += c
    if (!e.coupangUrl && ing.coupang_url) e.coupangUrl = ing.coupang_url as string
    if (ing.amount) e.amounts.add(ing.amount as string)
    byName.set(ing.name as string, e)
  }
  return [...byName.values()]
    .map((e) => ({ name: e.name, count: e.count, coupangUrl: e.coupangUrl, amounts: [...e.amounts] }))
    .sort((a, b) => (b.coupangUrl ? 1 : 0) - (a.coupangUrl ? 1 : 0) || a.name.localeCompare(b.name))
}

/** 빈 끼니만 월령 추천으로 자동 채우기 [콜드스타트 방지, R2-D3].
 *  [G0 #5] D29로 meal 단위 유니크가 사라져 DB 원자 보장이 약화됨 — 실행 직전 fresh 재조회로 stale existing 오염 최소화(완전 원자 아님, 스펙 명시). */
export async function autoFillWeek(childId: string, weekStart: string, stage: MonthStage, excludeAllergens: Allergen[], _existing: WeekPlan): Promise<number> {
  const uid = getUserId(); if (!uid) return 0
  const existing = await getWeekPlan(childId, weekStart) // fresh
  if (existing === null) return 0
  const recs = await listRecipes({ stage, excludeAllergens, sort: 'popular' })
  if (!recs.length) return 0
  const rows: Row[] = []
  let i = 0
  for (const day of weekDays(weekStart)) {
    for (const m of MEALS) {
      if (existing[slotKey(day.date, m.key)]?.length) continue // 이미 담긴 끼니 보존 [D29 배열]
      rows.push({ user_id: uid, child_id: childId, date: day.date, meal_type: m.key, recipe_id: recs[i % recs.length].id, is_gen: true }) // 자동 담기도 일괄삭제 대상 [최종QC P2]
      i++
    }
  }
  if (!rows.length) return 0
  // 빈 슬롯만 원자적으로(기존 슬롯 덮어쓰기 방지) [codex C1]
  const { error } = await supabase.from('meal_plan_items').upsert(rows, { onConflict: 'user_id,child_id,date,meal_type,recipe_id', ignoreDuplicates: true })
  if (error) { console.error('[mealPlan.autoFillWeek]', error.message); return 0 }
  return rows.length
}

// ── 초기 식단표 생성기 [토핑 v2 — 베이스+NEW큐브+곁들임큐브, 7/19] ──────────────────
import { ROADMAP_RECIPE, GRAIN_KEYS } from '../data/roadmapRecipeMap'
import { track } from './ga'

const dayShift = (iso: string, n: number) => { const d = new Date(iso + 'T00:00:00'); d.setDate(d.getDate() + n); return ymd(d) }
const daysBetween = (a: string, b: string) => Math.round((new Date(b + 'T00:00:00').getTime() - new Date(a + 'T00:00:00').getTime()) / 86400000)
const isGrain = (k: string) => (GRAIN_KEYS as readonly string[]).includes(k)

export interface GenDay { date: string; newKey: string; baseKey: string | null; sideKey: string | null }
/** 순수 계획 빌더 v2 — 토핑이유식 구조 [G0 #6: 베이스=통과 곡류 최신, 하드코딩 금지]
 *  곡류 NEW 날: 그날의 베이스 자체가 NEW(찹쌀죽 베이스 테스트) → baseKey=null
 *  비곡류 NEW 날: [최신 통과 곡류 베이스] + [NEW 큐브] + [통과 토핑 큐브 1(로테이션)] */
export function buildEarlyPlanDays(startISO: string, foodKeys: string[], safeKeys: string[], firstBlockLen = 3): GenDay[] {
  const days: GenDay[] = []
  let cursor = startISO
  const passed = [...safeKeys]
  let lastSide: string | null = null
  const latestGrain = () => [...passed].reverse().find(isGrain) ?? null // 통과 곡류 최신
  foodKeys.forEach((key, bi) => {
    const len = bi === 0 ? firstBlockLen : 3
    for (let i = 0; i < len; i++) {
      const base = isGrain(key) ? null : latestGrain() // 곡류 NEW면 베이스=NEW 자신
      const pool = passed.filter((k) => !isGrain(k) && k !== key && k !== lastSide) // 곁들임은 비곡류 토핑만
      const side = pool.length ? pool[(days.length + i) % pool.length] : (passed.find((k) => !isGrain(k) && k !== key) ?? null)
      days.push({ date: cursor, newKey: key, baseKey: base, sideKey: side })
      lastSide = side
      cursor = dayShift(cursor, 1)
    }
    if (!passed.includes(key)) passed.push(key) // 블록 종료 = 통과 가정(계획 전제 — 실판정은 로드맵)
  })
  return days
}

export interface GenResult { ok: boolean; added: number; skippedDays: number; missing: string[]; error?: string }
/** 생성 실행 — published 사전필터 + 겹치는 날 건너뛰기(병합) + 단일 upsert [G0 #3·#4].
 *  activeTest 잔여 블록은 start_date를 (3-잔여)일 역보정해 저장 → 파생은 3일 균등 [#7 트릭, genNewKeyFor 참조] */
export async function generateEarlyPlan(childId: string, startISO: string, foodKeys: string[], safeKeys: string[], firstBlockLen = 3): Promise<GenResult> {
  const uid = getUserId(); if (!uid) return { ok: false, added: 0, skippedDays: 0, missing: [], error: '로그인이 필요해요' }
  // 매핑·공개 확인 → 미공개/미매핑 재료는 제외하고 고지 [G0 #12]
  const allKeys = [...new Set([...foodKeys, ...safeKeys])]
  const slugs = allKeys.map((k) => ROADMAP_RECIPE[k]).filter(Boolean)
  const { data: recs, error: re } = await supabase.from('recipes').select('id,slug').in('slug', slugs).eq('is_published', true)
  if (re) return { ok: false, added: 0, skippedDays: 0, missing: [], error: re.message }
  const idBySlug = new Map((recs ?? []).map((r) => [r.slug as string, r.id as string]))
  const idOf = (key: string) => idBySlug.get(ROADMAP_RECIPE[key] ?? '') ?? null
  const missing = foodKeys.filter((k) => !idOf(k))
  const usable = foodKeys.filter((k) => idOf(k))
  if (!usable.length) return { ok: false, added: 0, skippedDays: 0, missing, error: '생성할 수 있는 재료가 없어요' }
  // firstBlockLen은 foodKeys[0](활성 테스트 잔여) 전용 — 필터로 드롭되면 3일 복원 [G1 P1]
  const firstLen = usable[0] === foodKeys[0] ? firstBlockLen : 3

  const days = buildEarlyPlanDays(startISO, usable, safeKeys.filter((k) => idOf(k)), firstLen)
  // 병합: 기간 내 아침 슬롯이 이미 있는 날은 건너뛰기 [G0 #4]
  const from = days[0].date, to = days[days.length - 1].date
  const { data: exist } = await supabase.from('meal_plan_items').select('date').eq('child_id', childId)
    .eq('meal_type', 'breakfast').gte('date', from).lte('date', to)
  const taken = new Set((exist ?? []).map((r) => r.date as string))
  const fresh = days.filter((d) => !taken.has(d.date))

  const rows: Row[] = []
  for (const d of fresh) {
    const ids = [d.baseKey ? idOf(d.baseKey) : null, idOf(d.newKey), d.sideKey ? idOf(d.sideKey) : null]
    const seen = new Set<string>()
    for (const rid of ids) {
      if (!rid || seen.has(rid)) continue
      seen.add(rid)
      rows.push({ user_id: uid, child_id: childId, date: d.date, meal_type: 'breakfast', recipe_id: rid, is_gen: true }) // 출처 마킹 [0026]
    }
  }
  if (rows.length) {
    const { error } = await supabase.from('meal_plan_items').upsert(rows, { onConflict: 'user_id,child_id,date,meal_type,recipe_id', ignoreDuplicates: true })
    if (error) return { ok: false, added: 0, skippedDays: days.length - fresh.length, missing, error: error.message }
  }
  // 파생용 파라미터 저장 — 첫 블록 잔여(firstLen<3) 시 시작일 역보정 [#7]. 0건 담김이면 유령 계획 방지 위해 저장 안 함 [G1 P2]
  if (rows.length) {
    const storedStart = dayShift(startISO, -(3 - firstLen))
    const { error: ge } = await supabase.from('meal_plan_gen').upsert(
      { child_id: childId, user_id: uid, start_date: storedStart, food_keys: usable }, { onConflict: 'child_id' })
    if (ge) console.error('[gen.save]', ge.message)
  }
  return { ok: true, added: rows.length, skippedDays: days.length - fresh.length, missing }
}

export interface GenParams { startDate: string; foodKeys: string[] }
export async function loadGen(childId: string): Promise<GenParams | null> {
  const { data } = await supabase.from('meal_plan_gen').select('start_date,food_keys').eq('child_id', childId).maybeSingle()
  return data ? { startDate: data.start_date as string, foodKeys: (data.food_keys as string[]) ?? [] } : null
}
/** 날짜의 계획된 NEW 재료(3일 균등 파생 — 역보정된 start_date 전제) */
export function genNewKeyFor(gen: GenParams | null, date: string): string | null {
  if (!gen) return null
  const diff = daysBetween(gen.startDate, date)
  if (diff < 0) return null
  return gen.foodKeys[Math.floor(diff / 3)] ?? null
}
/** 오늘 이후 자동 생성분 일괄 삭제 [GH 7/18 #2] — 수동 담기(is_gen=false)는 보존, gen 파라미터도 제거(뱃지·경고 파생 소멸). -1=에러 */
export async function removeAllGenerated(childId: string, fromDate: string): Promise<number> {
  const { data: rows, error } = await supabase.from('meal_plan_items').delete()
    .eq('child_id', childId).eq('is_gen', true).gte('date', fromDate).select('id')
  if (error) { console.error('[gen.clear]', error.message); return -1 }
  const { error: ge } = await supabase.from('meal_plan_gen').delete().eq('child_id', childId)
  if (ge) console.error('[gen.clear.params]', ge.message)
  return rows?.length ?? 0
}
/** allergic 판정 재료의 오늘 이후 슬롯 정리 [안전연동 #1] — 의도적으로 is_gen 불문(위험 재료는 수동 담기도 제거). 대상 수 반환(-1=에러) */
export async function removeFutureGenerated(childId: string, foodKey: string, fromDate: string): Promise<number> {
  const slug = ROADMAP_RECIPE[foodKey]; if (!slug) return 0
  const { data: rec } = await supabase.from('recipes').select('id').eq('slug', slug).maybeSingle()
  if (!rec) return 0
  const { data: rows, error } = await supabase.from('meal_plan_items').delete()
    .eq('child_id', childId).eq('recipe_id', rec.id).gte('date', fromDate).select('id')
  if (error) { console.error('[gen.cleanup]', error.message); return -1 }
  return rows?.length ?? 0
}
