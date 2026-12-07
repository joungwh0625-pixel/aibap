import { supabase } from './supabase'
import type { Recipe, MonthStage, Allergen } from '../data/types'
import { getAllergens, expandAllergens } from './allergens'

// R1 데이터 접근 계층 — 실 Supabase(anon 키, RLS 적용: 공개 레시피만).
// 화면 코드는 이 함수 시그니처에만 의존(구현 스왑 완료: mock → supabase).

const RECIPE_COLS =
  'id,slug,title,thumbnail_url,hero_url,month_stage,category,servings,cook_minutes,difficulty,summary,nutrition,allergen_flags,is_published,view_count'
const DETAIL_COLS = `${RECIPE_COLS},recipe_ingredients(name,amount,coupang_url,sort),recipe_steps(step_no,body,image_url),recipe_reviews(rating,body)`

type Row = Record<string, any>
function toRecipe(r: Row): Recipe {
  const ing = (r.recipe_ingredients ?? []).slice().sort((a: Row, b: Row) => (a.sort ?? 0) - (b.sort ?? 0))
  const steps = (r.recipe_steps ?? []).slice().sort((a: Row, b: Row) => (a.step_no ?? 0) - (b.step_no ?? 0))
  return {
    id: r.id,
    slug: r.slug,
    title: r.title,
    thumbnailUrl: r.thumbnail_url ?? undefined,
    heroUrl: r.hero_url ?? undefined,
    monthStage: r.month_stage,
    category: r.category ?? undefined,
    servings: r.servings ?? undefined,
    cookMinutes: r.cook_minutes ?? undefined,
    difficulty: r.difficulty ?? undefined,
    summary: r.summary ?? undefined,
    nutrition: r.nutrition ?? {},
    allergenFlags: (r.allergen_flags ?? []) as Allergen[],
    isPublished: r.is_published,
    viewCount: r.view_count ?? 0,
    ingredients: ing.map((i: Row) => ({ name: i.name, amount: i.amount ?? undefined, coupangUrl: i.coupang_url ?? undefined })),
    steps: steps.map((s: Row) => ({ stepNo: s.step_no, body: s.body, imageUrl: s.image_url ?? undefined })),
    reviews: (r.recipe_reviews ?? []).map((v: Row) => ({ rating: v.rating, body: v.body })),
  }
}

export type SortKey = 'recommend' | 'latest' | 'popular'
export interface ListParams {
  stage?: MonthStage
  category?: string
  categoryId?: string       // 1차 카테고리 FK [R3 D22]
  ingredientId?: string     // 2차(메인 재료) FK [R3 D22]
  ingredientIds?: string[]  // 동명 재료 그룹(전 1차 통합) — 후기+ 재료 우선 탐색 [C안 7/18]
  excludeAllergens?: Allergen[]
  sort?: SortKey
}

export async function listRecipes(p: ListParams = {}): Promise<Recipe[]> {
  let q = supabase.from('recipes').select(RECIPE_COLS).eq('is_published', true)
  if (p.stage) q = q.eq('month_stage', p.stage)
  if (p.category) q = q.eq('category', p.category)
  if (p.categoryId) q = q.eq('category_id', p.categoryId)
  if (p.ingredientId) q = q.eq('main_ingredient_id', p.ingredientId)
  if (p.ingredientIds?.length) q = q.in('main_ingredient_id', p.ingredientIds)
  if (p.excludeAllergens?.length) {
    await getAllergens() // implies 확장용 캐시 확보 [S4 #1 — 새우⊂갑각류 양방향]
    q = q.not('allergen_flags', 'ov', `{${expandAllergens(p.excludeAllergens).join(',')}}`)
  }
  if (p.sort === 'popular') q = q.order('view_count', { ascending: false })
  else if (p.sort === 'latest') q = q.order('created_at', { ascending: false })
  else q = q.order('featured_at', { ascending: false, nullsFirst: false }).order('view_count', { ascending: false }) // recommend = 어드민 핀 우선 → 인기 [D19]
  const { data, error } = await q
  if (error) { console.error('[db.listRecipes]', error.message); return [] }
  return (data ?? []).map(toRecipe)
}

// ── 배너(DB 캐러셀) [R3 D18] — 활성+기간내를 쿼리로도 명시(어드민 세션은 RLS 예외가 있어 클라 필터 필수 [G1 #8]).
export interface Banner { id: string; title: string; subtitle?: string; imageUrl?: string; imageUrlDesktop?: string; linkPath: string }
export async function loadBanners(): Promise<Banner[]> {
  const { data, error } = await supabase.from('banners').select('id,title,subtitle,image_url,image_url_desktop,link_path,is_active,starts_at,ends_at').order('sort')
  if (error) { console.error('[db.loadBanners]', error.message); return [] }
  const now = Date.now()
  return (data ?? [])
    .filter((b) => b.is_active
      && (!b.starts_at || new Date(b.starts_at as string).getTime() <= now)
      && (!b.ends_at || new Date(b.ends_at as string).getTime() > now))
    .map((b) => ({
      id: b.id as string, title: b.title as string, subtitle: (b.subtitle as string) ?? undefined,
      imageUrl: (b.image_url as string) ?? undefined, imageUrlDesktop: (b.image_url_desktop as string) ?? undefined,
      linkPath: (b.link_path as string) || '/explore',
    }))
}

export async function getRecipe(slug: string): Promise<Recipe | null> {
  const { data, error } = await supabase.from('recipes').select(DETAIL_COLS).eq('slug', slug).eq('is_published', true).maybeSingle()
  if (error) { console.error('[db.getRecipe]', error.message); return null }
  return data ? toRecipe(data) : null
}

export async function searchRecipes(q: string): Promise<Recipe[]> {
  const t = q.trim()
  if (!t) return []
  // 제목 매칭 + 재료명 매칭(재료→recipe_id) 합집합
  const [byTitle, byIng] = await Promise.all([
    supabase.from('recipes').select(RECIPE_COLS).eq('is_published', true).ilike('title', `%${t}%`),
    supabase.from('recipe_ingredients').select('recipe_id').ilike('name', `%${t}%`),
  ])
  const ids = [...new Set((byIng.data ?? []).map((r) => r.recipe_id))]
  let ingRecipes: Row[] = []
  if (ids.length) {
    const { data } = await supabase.from('recipes').select(RECIPE_COLS).eq('is_published', true).in('id', ids)
    ingRecipes = data ?? []
  }
  const merged = new Map<string, Row>()
  ;[...(byTitle.data ?? []), ...ingRecipes].forEach((r) => merged.set(r.id, r))
  return [...merged.values()].map(toRecipe)
}

export async function recommendFor(stage: MonthStage | null, excludeAllergens: Allergen[] = []): Promise<Recipe[]> {
  return listRecipes({ stage: stage ?? 'early', excludeAllergens, sort: 'popular' })
}

export async function popularByStage(stage?: MonthStage, excludeAllergens: Allergen[] = []): Promise<Recipe[]> {
  // [G1-C2] 인기 랭킹도 아이 알러지 충돌 제외(아기 안전)
  const list = await listRecipes({ stage, excludeAllergens, sort: 'popular' })
  return list.slice(0, 5)
}

/** [C2] 조회수 = SECURITY DEFINER RPC. fire-and-forget — 이동 중 abort 등은 조용히 무시. */
export async function incrementView(recipeId: string): Promise<void> {
  try {
    await supabase.rpc('increment_recipe_view', { p_recipe_id: recipeId })
  } catch {
    /* 네트워크 abort/실패는 무시(조회수는 best-effort) */
  }
}

export async function getBySlugs(slugs: string[]): Promise<Recipe[]> {
  if (!slugs.length) return []
  const { data, error } = await supabase.from('recipes').select(RECIPE_COLS).in('slug', slugs).eq('is_published', true)
  if (error) { console.error('[db.getBySlugs]', error.message); return [] }
  // 스크랩 순서(slugs) 유지
  const bySlug = new Map((data ?? []).map((r) => [r.slug, toRecipe(r)]))
  return slugs.map((s) => bySlug.get(s)).filter(Boolean) as Recipe[]
}

// ── 최근 검색어(로컬 유지) ──
const RK = 'aibap.recent'
// 인기 검색어 [R4c GH] — 자동: 최근 7일 실검색 집계(2회 이상), 데이터 부족 시 기본값 폴백
export const POPULAR_TERMS = ['소고기', '애호박', '간식', '단호박', '두부'] // 폴백(초기 콜드스타트)
export async function getPopularTerms(): Promise<string[]> {
  const { data, error } = await supabase.rpc('popular_search_terms', { p_limit: 5 })
  if (error || !Array.isArray(data) || data.length === 0) return POPULAR_TERMS
  return data as string[]
}
/** 검색어 기록(RPC — 익명 term만, 인기 집계용) */
export function recordSearch(q: string): void {
  const t = q.trim()
  if (t) supabase.rpc('record_search', { p_term: t }).then(({ error }) => { if (error) console.warn('[db.recordSearch]', error.message) })
}
export function getRecentSearches(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(RK) || '[]') as unknown
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []
  } catch {
    return []
  }
}
export function pushRecentSearch(q: string) {
  const t = q.trim()
  if (!t) return
  const list = [t, ...getRecentSearches().filter((x) => x !== t)].slice(0, 8)
  localStorage.setItem(RK, JSON.stringify(list))
}
export function clearRecentSearches() {
  localStorage.removeItem(RK)
}
