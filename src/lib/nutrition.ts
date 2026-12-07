import { supabase } from './supabase'

// R4-3 영양 자동계산 [D26] — 항상 "근사". 파싱은 엄격(g만·전체 소진), 실패=목록 표시(부분 매칭 금지 #10).
export interface NutriFood { id: string; name: string; aliases: string[]; per100g: Record<string, number>; unitGrams: Record<string, number> }
export interface CalcResult {
  matched: { ingredient: string; food: string; grams: number; note?: string }[]
  failed: { ingredient: string; reason: string }[]
  total: { kcal: number; carb: number; protein: number; fat: number } | null
  perServing: boolean // true=1회분 환산됨(servings 파싱 성공), false=재료 전량 총합 [G1 ★2]
  servings: number | null
}

let cache: NutriFood[] | null = null
export async function getNutritionFoods(force = false): Promise<NutriFood[]> {
  if (cache && !force) return cache
  const { data, error } = await supabase.from('nutrition_foods').select('id,name,aliases,per100g,unit_grams').eq('is_active', true)
  if (error) { console.error('[nutrition]', error.message); return cache ?? [] }
  cache = (data ?? []).map((r) => ({ id: r.id, name: r.name, aliases: (r.aliases ?? []) as string[], per100g: r.per100g as Record<string, number>, unitGrams: (r.unit_grams ?? {}) as Record<string, number> }))
  return cache
}

/** amount 파싱(전체 소진) [#10→R4b D30 확장]
 *  "30g"·"1.5g" → g / "150ml" → ml(물 기준 1:1 근사, 유지류는 계산 단계서 거부) / "1/2장"·"2개" → 낱개(unit_grams 환산) */
export type ParsedAmount = { grams: number } | { ml: number } | { count: number; unit: string } | { fail: string }
export function parseAmount(amount?: string): ParsedAmount {
  const t = (amount ?? '').trim()
  if (!t) return { fail: '양 미입력' }
  const g = t.match(/^(\d+(?:\.\d+)?)\s*g$/i)
  if (g) return { grams: parseFloat(g[1]) }
  const ml = t.match(/^(\d+(?:\.\d+)?)\s*ml$/i)
  if (ml) return { ml: parseFloat(ml[1]) }
  const u = t.match(/^(\d+\/\d+|\d+(?:\.\d+)?)\s*(장|개|알|모|쪽)$/) // '줌'은 무게 불명이라 제외 [G0 #10]
  if (u) {
    const frac = u[1].match(/^(\d+)\/(\d+)$/)
    const denom = frac ? parseInt(frac[2], 10) : 1
    if (frac && denom === 0) return { fail: '분수 표기 오류(1/0)' } // Infinity 가드 [G0 #10]
    const count = frac ? parseInt(frac[1], 10) / denom : parseFloat(u[1])
    return { count, unit: u[2] }
  }
  if (/[~-]/.test(t)) return { fail: '범위 표기' }
  return { fail: '해석 불가' }
}
const OILY = /기름|오일|버터|마요네즈|식용유|올리브유/ // ml≈g 근사 금지(밀도≠1 유지류 — 정직성). 재료명·카탈로그명 둘 다 검사 [G1 #8]

/** 재료명 → 카탈로그 매칭. 완전일치 우선, 포함매칭은 2글자 이상 키만('배추'→'배'·'김치'→'김' 오매칭 차단 [G1 #3]). 긴 키 우선. */
function matchFood(name: string, foods: NutriFood[]): NutriFood | null {
  const t = name.trim()
  const candidates: { f: NutriFood; len: number; exact: boolean }[] = []
  for (const f of foods) {
    for (const key of [f.name, ...f.aliases]) {
      if (t === key) candidates.push({ f, len: key.length, exact: true })
      else if (key.length >= 2 && t.includes(key)) candidates.push({ f, len: key.length, exact: false })
    }
  }
  candidates.sort((a, b) => (b.exact ? 1 : 0) - (a.exact ? 1 : 0) || b.len - a.len)
  return candidates[0]?.f ?? null
}

/** servings("2회분") 파싱 — 1회분 환산용 [G1 ★2] */
export function parseServings(servings?: string): number | null {
  const m = (servings ?? '').trim().match(/^(\d+)\s*회분$/)
  return m ? Math.max(1, parseInt(m[1], 10)) : null
}

export async function calcNutrition(ingredients: { name: string; amount?: string }[], servingsText?: string): Promise<CalcResult> {
  const foods = await getNutritionFoods()
  const servings = parseServings(servingsText)
  const matched: CalcResult['matched'] = []
  const failed: CalcResult['failed'] = []
  const total = { kcal: 0, carb: 0, protein: 0, fat: 0 }
  let any = false
  for (const ing of ingredients) {
    if (!ing.name.trim()) continue
    const parsed = parseAmount(ing.amount)
    if ('fail' in parsed) { failed.push({ ingredient: ing.name, reason: parsed.fail }); continue }
    const food = matchFood(ing.name, foods)
    if (!food) { failed.push({ ingredient: ing.name, reason: '재료 카탈로그에 없음' }); continue }
    // 단위 → g 환산 [D30]
    let grams: number
    let note: string | undefined
    if ('grams' in parsed) grams = parsed.grams
    else if ('ml' in parsed) {
      if (OILY.test(food.name) || OILY.test(ing.name)) { failed.push({ ingredient: ing.name, reason: '유지류 ml(밀도≠1) — g로 입력' }); continue }
      grams = parsed.ml; note = 'ml≈g'
    } else {
      const ug = food.unitGrams[parsed.unit]
      if (!ug) { failed.push({ ingredient: ing.name, reason: `'${parsed.unit}' 낱개 무게 미등록` }); continue }
      grams = parsed.count * ug; note = `${parsed.count}${parsed.unit}=${round1(grams)}g`
    }
    const r = grams / 100
    total.kcal += (food.per100g.kcal ?? 0) * r
    total.carb += (food.per100g.carb ?? 0) * r
    total.protein += (food.per100g.protein ?? 0) * r
    total.fat += (food.per100g.fat ?? 0) * r
    matched.push({ ingredient: ing.name, food: food.name, grams: round1(grams), note })
    any = true
  }
  const div = servings ?? 1 // 파싱 실패 시 전량 총합(라벨로 구분 [★2])
  return {
    matched, failed,
    total: any ? { kcal: Math.round(total.kcal / div), carb: round1(total.carb / div), protein: round1(total.protein / div), fat: round1(total.fat / div) } : null,
    perServing: servings !== null,
    servings,
  }
}
const round1 = (n: number) => Math.round(n * 10) / 10
