import { supabase } from './supabase'
import { getUserId } from './authStore'
import { invalidateCategories } from './categories'

// 어드민 데이터층 [R3 D20] — 실방어는 RLS(is_admin)·RPC 내부 가드. 여기 함수는 admin 세션 전제.
type Row = Record<string, any>

/** profiles.role 자기조회 — UI 게이트용(실방어는 RLS) */
export async function fetchIsAdmin(): Promise<boolean> {
  const uid = getUserId(); if (!uid) return false
  const { data } = await supabase.from('profiles').select('role').eq('id', uid).maybeSingle()
  return data?.role === 'admin'
}

export async function adminStats(): Promise<Row | null> {
  const { data, error } = await supabase.rpc('admin_stats')
  if (error) {
    // 페이지 이탈 중 fetch abort는 실패가 아님 — 실 에러만 error로
    if (/Failed to fetch|aborted/i.test(error.message)) console.warn('[admin.stats] abort:', error.message)
    else console.error('[admin.stats]', error.message)
    return null
  }
  return data as Row
}

// ── 레시피 ──
export interface AdminRecipeRow { id: string; slug: string; title: string; monthStage: string; category?: string; isPublished: boolean; viewCount: number; featuredAt: string | null }
export async function adminListRecipes(q = '', stage = '', pub: '' | 'y' | 'n' = '', allergen = ''): Promise<AdminRecipeRow[]> {
  let query = supabase.from('recipes').select('id,slug,title,month_stage,category,is_published,view_count,featured_at').order('created_at', { ascending: false })
  if (q.trim()) query = query.ilike('title', `%${q.trim()}%`)
  if (stage) query = query.eq('month_stage', stage)
  if (pub) query = query.eq('is_published', pub === 'y')
  if (allergen) query = query.contains('allergen_flags', [allergen]) // 대시보드 알러지 드릴다운 [GH 7/17]
  const { data, error } = await query
  if (error) { console.error('[admin.list]', error.message); return [] }
  return (data ?? []).map((r) => ({ id: r.id, slug: r.slug, title: r.title, monthStage: r.month_stage, category: r.category ?? undefined, isPublished: r.is_published, viewCount: r.view_count ?? 0, featuredAt: r.featured_at }))
}

export interface AdminRecipeDetail {
  id?: string; slug: string; title: string; thumbnailUrl?: string; monthStage: string
  categoryId?: string; mainIngredientId?: string; servings?: string; cookMinutes?: number
  difficulty?: number; summary?: string; nutrition: Record<string, string>; allergenFlags: string[]
  isPublished: boolean
  ingredients: { name: string; amount?: string; coupangUrl?: string }[]
  steps: { body: string; imageUrl?: string }[]
}
export async function adminGetRecipe(id: string): Promise<AdminRecipeDetail | null> {
  const { data, error } = await supabase.from('recipes')
    .select('id,slug,title,thumbnail_url,month_stage,category_id,main_ingredient_id,servings,cook_minutes,difficulty,summary,nutrition,allergen_flags,is_published,recipe_ingredients(name,amount,coupang_url,sort),recipe_steps(step_no,body,image_url)')
    .eq('id', id).maybeSingle()
  if (error || !data) { if (error) console.error('[admin.get]', error.message); return null }
  const r = data as Row
  return {
    id: r.id, slug: r.slug, title: r.title, thumbnailUrl: r.thumbnail_url ?? undefined, monthStage: r.month_stage,
    categoryId: r.category_id ?? undefined, mainIngredientId: r.main_ingredient_id ?? undefined,
    servings: r.servings ?? undefined, cookMinutes: r.cook_minutes ?? undefined, difficulty: r.difficulty ?? undefined,
    summary: r.summary ?? undefined, nutrition: r.nutrition ?? {}, allergenFlags: r.allergen_flags ?? [], isPublished: r.is_published,
    ingredients: (r.recipe_ingredients ?? []).sort((a: Row, b: Row) => a.sort - b.sort).map((i: Row) => ({ name: i.name, amount: i.amount ?? undefined, coupangUrl: i.coupang_url ?? undefined })),
    steps: (r.recipe_steps ?? []).sort((a: Row, b: Row) => a.step_no - b.step_no).map((s: Row) => ({ body: s.body, imageUrl: s.image_url ?? undefined })),
  }
}

/** 원자 저장 RPC [G0 #1]. 성공 시 id, 실패 시 error 메시지. */
export async function adminSaveRecipe(d: AdminRecipeDetail): Promise<{ id?: string; error?: string }> {
  const payload = {
    id: d.id ?? null, slug: d.slug, title: d.title, thumbnail_url: d.thumbnailUrl ?? '',
    month_stage: d.monthStage, category_id: d.categoryId ?? '', main_ingredient_id: d.mainIngredientId ?? '',
    servings: d.servings ?? '', cook_minutes: d.cookMinutes != null ? String(d.cookMinutes) : '',
    difficulty: d.difficulty != null ? String(d.difficulty) : '', summary: d.summary ?? '',
    nutrition: d.nutrition, allergen_flags: d.allergenFlags, is_published: d.isPublished,
    ingredients: d.ingredients.map((i) => ({ name: i.name, amount: i.amount ?? '', coupang_url: i.coupangUrl ?? '' })),
    steps: d.steps.map((s) => ({ body: s.body, image_url: s.imageUrl ?? '' })),
  }
  const { data, error } = await supabase.rpc('admin_save_recipe', { p: payload })
  if (error) { console.error('[admin.save]', error.message); return { error: translateDbError(error.message) } }
  return { id: data as string }
}

export async function adminSetPublished(id: string, v: boolean): Promise<boolean> {
  const { error } = await supabase.from('recipes').update({ is_published: v }).eq('id', id)
  if (error) console.error('[admin.pub]', error.message)
  return !error
}
export async function adminSetFeatured(id: string, v: boolean): Promise<boolean> {
  const { error } = await supabase.from('recipes').update({ featured_at: v ? new Date().toISOString() : null }).eq('id', id)
  if (error) console.error('[admin.feat]', error.message)
  return !error
}
/** 복제 [G0 #10]: slug 재생성·view 0·핀 해제·비공개 고정 */
export async function adminDuplicateRecipe(id: string): Promise<{ id?: string; error?: string }> {
  const src = await adminGetRecipe(id)
  if (!src) return { error: '원본을 찾을 수 없어요' }
  return adminSaveRecipe({ ...src, id: undefined, slug: `${src.slug}-copy-${Date.now().toString(36)}`, title: `${src.title} (복사)`, isPublished: false })
}
export async function adminDeleteRecipe(id: string): Promise<boolean> {
  const { error } = await supabase.from('recipes').delete().eq('id', id)
  if (error) console.error('[admin.del]', error.message)
  return !error
}

// ── 카테고리 ──
export async function adminAddCategory(name: string, parentId: string | null, emoji?: string): Promise<string | null> {
  const { error } = await supabase.from('categories').insert({ name: name.trim(), parent_id: parentId, emoji: emoji || null, sort: 999 })
  if (error) { console.error('[admin.cat.add]', error.message); return translateDbError(error.message) }
  invalidateCategories(); return null
}
export async function adminUpdateCategory(id: string, patch: { name?: string; emoji?: string | null; icon_url?: string | null; sort?: number; is_active?: boolean }): Promise<string | null> {
  const { error } = await supabase.from('categories').update(patch).eq('id', id)
  if (error) { console.error('[admin.cat.upd]', error.message); return translateDbError(error.message) }
  invalidateCategories(); return null
}
/** 실삭제 — 소속 레시피 있으면 FK restrict가 거부(G0 #3) → 에러 문구로 안내 */
export async function adminDeleteCategory(id: string): Promise<string | null> {
  const { error } = await supabase.from('categories').delete().eq('id', id)
  if (error) { console.error('[admin.cat.del]', error.message); return translateDbError(error.message) }
  invalidateCategories(); return null
}

// ── 배너 ──
export interface AdminBanner { id?: string; title: string; subtitle?: string; imageUrl?: string; imageUrlDesktop?: string; linkPath: string; sort: number; isActive: boolean; startsAt?: string | null; endsAt?: string | null }
export async function adminListBanners(): Promise<AdminBanner[]> {
  const { data, error } = await supabase.from('banners').select('*').order('sort')
  if (error) { console.error('[admin.bn.list]', error.message); return [] }
  return (data ?? []).map((b: Row) => ({ id: b.id, title: b.title, subtitle: b.subtitle ?? undefined, imageUrl: b.image_url ?? undefined, imageUrlDesktop: b.image_url_desktop ?? undefined, linkPath: b.link_path, sort: b.sort, isActive: b.is_active, startsAt: b.starts_at, endsAt: b.ends_at }))
}
export async function adminSaveBanner(b: AdminBanner): Promise<string | null> {
  const row = { title: b.title, subtitle: b.subtitle || null, image_url: b.imageUrl || null, image_url_desktop: b.imageUrlDesktop || null, link_path: b.linkPath || '/explore', sort: b.sort, is_active: b.isActive, starts_at: b.startsAt || null, ends_at: b.endsAt || null }
  const { error } = b.id
    ? await supabase.from('banners').update(row).eq('id', b.id)
    : await supabase.from('banners').insert(row)
  if (error) { console.error('[admin.bn.save]', error.message); return translateDbError(error.message) }
  return null
}
export async function adminDeleteBanner(id: string): Promise<boolean> {
  const { error } = await supabase.from('banners').delete().eq('id', id)
  if (error) console.error('[admin.bn.del]', error.message)
  return !error
}

/** 선택 일괄 공개/비공개 [GH 7/17 — 검토 편의]. 성공 시 대상 수 반환 */
export async function adminBulkSetPublished(ids: string[], v: boolean): Promise<number | null> {
  if (!ids.length) return 0
  const { error } = await supabase.from('recipes').update({ is_published: v }).in('id', ids)
  if (error) { console.error('[admin.bulkpub]', error.message); return null }
  return ids.length
}

// ── 재료 쿠팡링크 중앙 관리 [0020, 위스키 GH 7/17] ──
export interface IngredientLinkRow {
  name: string; recipeCount: number; linkedRecipes: number
  masterUrl: string | null; urls: string[]
}
export async function adminListIngredients(): Promise<IngredientLinkRow[] | null> {
  const { data, error } = await supabase.rpc('admin_ingredient_list')
  if (error) { console.error('[admin.ing.list]', error.message); return null }
  return ((data as Row[]) ?? []).map((r) => ({
    name: r.name, recipeCount: r.recipe_count ?? 0, linkedRecipes: r.linked_recipes ?? 0,
    masterUrl: r.master_url ?? null, urls: (r.urls as string[]) ?? [],
  }))
}
/** 저장=마스터 upsert+전 레시피 일괄 적용(적용 행 수 반환) / url ''=마스터만 삭제(기존 행 유지) */
export async function adminSetIngredientUrl(name: string, url: string): Promise<{ n: number } | { err: string }> {
  const { data, error } = await supabase.rpc('admin_set_ingredient_url', { p_name: name, p_url: url })
  if (error) { console.error('[admin.ing.set]', error.message); return { err: translateDbError(error.message) } }
  return { n: (data as number) ?? 0 }
}

// ── 에러 한글화(주요 케이스) ──
function translateDbError(msg: string): string {
  if (/duplicate key.*slug/i.test(msg)) return 'slug가 이미 존재해요. 다른 값으로 바꿔주세요.'
  if (/duplicate key.*categories/i.test(msg)) return '같은 이름의 카테고리가 이미 있어요.'
  if (/violates foreign key.*parent_id/i.test(msg)) return '하위(2차) 카테고리가 있어 삭제할 수 없어요. 2차를 먼저 정리해 주세요.'
  if (/violates foreign key.*categor/i.test(msg)) return '이 카테고리에 소속된 레시피가 있어 삭제할 수 없어요. 먼저 비활성화하거나 레시피를 옮겨주세요.'
  if (/coupang_url/i.test(msg)) return '쿠팡 링크는 coupang.com 또는 link.coupang.com 주소만 저장돼요.'
  if (/권한이 없습니다/.test(msg)) return '관리자 권한이 없어요.'
  if (/2단|자기 자신|강등|메인 재료/.test(msg)) return msg
  return `저장 실패: ${msg}`
}
