import { useSyncExternalStore } from 'react'
import { supabase } from './supabase'
import { getUserId } from './authStore'
import type { MealType } from './mealPlan'

// R4 다이어리 데이터층 — loadRange 단일 병렬 + gen 가드 [G0 #9]. 기록=낙관적 아님(단건 upsert 후 부분 갱신).
export type Eaten = 'all' | 'half' | 'little' | 'none'
export type PoopStatus = 'normal' | 'loose' | 'hard'
export interface MealLog { date: string; mealType: MealType; eaten: Eaten; recipeTitle?: string }
export interface PoopLog { id: string; date: string; atTime?: string; status: PoopStatus }
export interface Supplement { id: string; name: string; timing?: string; isActive: boolean }
export interface DiaryState {
  meals: Record<string, MealLog>          // `${date}|${mealType}`
  poops: PoopLog[]                        // 범위 내 전체
  checks: Record<string, string[]>        // date -> supplement_id[]
  notes: Record<string, string>           // date -> body
  notePhotos: Record<string, string[]>    // date -> 사진 URL[] [다이어리 v2, 0023]
}

export const EATEN_OPTS: { key: Eaten; label: string }[] = [
  { key: 'all', label: '완식' }, { key: 'half', label: '절반' }, { key: 'little', label: '조금' }, { key: 'none', label: '거부' },
]
export const POOP_OPTS: { key: PoopStatus; label: string }[] = [
  { key: 'normal', label: '정상' }, { key: 'loose', label: '묽음' }, { key: 'hard', label: '변비' },
]
export const mealLogKey = (date: string, m: MealType) => `${date}|${m}`

let state: DiaryState = { meals: {}, poops: [], checks: {}, notes: {}, notePhotos: {} }
let supplements: Supplement[] | null = null // 세션 캐시 [#9]
let supplementsChildId: string | null = null // 캐시 소유 아이 [G1 #4]
let gen = 0
const subs = new Set<() => void>()
const emit = () => subs.forEach((f) => f())
type Row = Record<string, any>

// 계정 전환/로그아웃 시 이전 계정 데이터(영양제 이름 등) 잔존 차단 [G1 #4 프라이버시]
supabase.auth.onAuthStateChange(() => {
  gen++
  supplements = null; supplementsChildId = null
  state = { meals: {}, poops: [], checks: {}, notes: {}, notePhotos: {} }
  emit()
})

let supGen = 0 // stale 응답 가드 [G1 #4 — 역순 도착 캐시 오염 차단]
export async function loadSupplements(childId: string, force = false): Promise<Supplement[]> {
  if (supplements && supplementsChildId === childId && !force) return supplements
  const my = ++supGen
  const { data, error } = await supabase.from('supplements').select('id,name,timing,is_active').eq('child_id', childId).order('sort')
  if (my !== supGen) return supplements ?? []
  if (error) { console.error('[diary.sup]', error.message); return supplements ?? [] }
  supplements = (data ?? []).map((r) => ({ id: r.id, name: r.name, timing: r.timing ?? undefined, isActive: r.is_active }))
  supplementsChildId = childId
  emit()
  return supplements
}
export function invalidateSupplements() { supplements = null }

/** 범위 일괄 로드(주뷰=주, 월뷰=그리드 전체 [#2]) — 병렬 1회 + gen 가드 */
export async function loadDiaryRange(childId: string | null, from: string, to: string): Promise<void> {
  const my = ++gen
  if (!childId) { state = { meals: {}, poops: [], checks: {}, notes: {}, notePhotos: {} }; emit(); return }
  const [ml, pl, ck, nt] = await Promise.all([
    supabase.from('meal_logs').select('date,meal_type,eaten,recipe_title').eq('child_id', childId).gte('date', from).lte('date', to),
    supabase.from('poop_logs').select('id,date,at_time,status').eq('child_id', childId).gte('date', from).lte('date', to).order('date').order('at_time', { nullsFirst: true }),
    supabase.from('supplement_checks').select('date,supplement_id').eq('child_id', childId).gte('date', from).lte('date', to),
    supabase.from('day_notes').select('date,body,photos').eq('child_id', childId).gte('date', from).lte('date', to),
  ])
  if (my !== gen) return // stale 응답 폐기
  // 실패를 빈 데이터로 착지시키지 않음 — "기록 없음" 오인→덮어쓰기 파괴 경로 차단 [G1 #9]
  if (ml.error || pl.error || ck.error || nt.error) {
    console.error('[diary.load]', ml.error?.message ?? pl.error?.message ?? ck.error?.message ?? nt.error?.message)
    return
  }
  const meals: DiaryState['meals'] = {}
  for (const r of (ml.data ?? []) as Row[]) meals[mealLogKey(r.date, r.meal_type)] = { date: r.date, mealType: r.meal_type, eaten: r.eaten, recipeTitle: r.recipe_title ?? undefined }
  const checks: DiaryState['checks'] = {}
  for (const r of (ck.data ?? []) as Row[]) (checks[r.date] ??= []).push(r.supplement_id)
  const notes: DiaryState['notes'] = {}
  const notePhotos: DiaryState['notePhotos'] = {}
  for (const r of (nt.data ?? []) as Row[]) {
    notes[r.date] = r.body ?? ''
    if (Array.isArray(r.photos) && r.photos.length) notePhotos[r.date] = r.photos
  }
  state = {
    meals,
    poops: ((pl.data ?? []) as Row[]).map((r) => ({ id: r.id, date: r.date, atTime: r.at_time ?? undefined, status: r.status })),
    checks, notes, notePhotos,
  }
  emit()
}

/** 식사량 — 같은 값 재탭=해제(delete) [#12]. 슬롯 레시피 스냅샷 저장 [#1]. */
export async function setMealLog(childId: string, date: string, meal: MealType, eaten: Eaten, slot?: { recipeId?: string; title?: string }): Promise<boolean> {
  const uid = getUserId(); if (!uid) return false
  const key = mealLogKey(date, meal)
  const cur = state.meals[key]
  if (cur?.eaten === eaten) {
    const { error } = await supabase.from('meal_logs').delete().eq('child_id', childId).eq('date', date).eq('meal_type', meal)
    if (error) { console.error('[diary.meal.del]', error.message); return false }
    const n = { ...state.meals }; delete n[key]; state = { ...state, meals: n }; emit()
    return true
  }
  // 기존 기록의 식사량만 바꿀 땐 원 스냅샷 유지(슬롯 교체 후 정정 시 오염 방지 [G1 참고])
  const snapTitle = cur ? cur.recipeTitle : slot?.title
  const snapId = cur ? undefined : slot?.recipeId
  const row: Row = { user_id: uid, child_id: childId, date, meal_type: meal, eaten }
  if (!cur) { row.recipe_id = snapId ?? null; row.recipe_title = snapTitle ?? null }
  const { error } = await supabase.from('meal_logs').upsert(row, { onConflict: 'child_id,date,meal_type' })
  if (error) { console.error('[diary.meal]', error.message); return false }
  state = { ...state, meals: { ...state.meals, [key]: { date, mealType: meal, eaten, recipeTitle: snapTitle } } }; emit()
  return true
}

export async function addPoop(childId: string, date: string, status: PoopStatus, todayNow: boolean): Promise<boolean> {
  const uid = getUserId(); if (!uid) return false
  const atTime = todayNow ? new Date().toTimeString().slice(0, 5) : null // 과거 날짜는 공란 [#12]
  const { data, error } = await supabase.from('poop_logs').insert({ user_id: uid, child_id: childId, date, at_time: atTime, status }).select('id').single()
  if (error) { console.error('[diary.poop]', error.message); return false }
  state = { ...state, poops: [...state.poops, { id: data.id, date, atTime: atTime ?? undefined, status }] }; emit()
  return true
}
export async function removePoop(id: string): Promise<boolean> {
  const { error } = await supabase.from('poop_logs').delete().eq('id', id)
  if (error) { console.error('[diary.poop.del]', error.message); return false }
  state = { ...state, poops: state.poops.filter((p) => p.id !== id) }; emit()
  return true
}

export async function toggleCheck(childId: string, date: string, supplementId: string): Promise<boolean> {
  const uid = getUserId(); if (!uid) return false
  const cur = state.checks[date] ?? []
  if (cur.includes(supplementId)) {
    const { error } = await supabase.from('supplement_checks').delete().eq('supplement_id', supplementId).eq('date', date)
    if (error) { console.error('[diary.check.del]', error.message); return false }
    state = { ...state, checks: { ...state.checks, [date]: cur.filter((x) => x !== supplementId) } }; emit()
    return true
  }
  const { error } = await supabase.from('supplement_checks').insert({ user_id: uid, child_id: childId, supplement_id: supplementId, date })
  if (error && error.code !== '23505') { console.error('[diary.check]', error.message); return false }
  state = { ...state, checks: { ...state.checks, [date]: [...cur, supplementId] } }; emit()
  return true
}

export async function saveNote(childId: string, date: string, body: string, photos?: string[]): Promise<boolean> {
  const uid = getUserId(); if (!uid) return false
  const pics = photos ?? state.notePhotos[date] ?? [] // 미지정 시 기존 사진 유지 [v2]
  if (!body.trim() && pics.length === 0) {
    const { error } = await supabase.from('day_notes').delete().eq('child_id', childId).eq('date', date)
    if (error) { console.error('[diary.note.del]', error.message); return false }
    const n = { ...state.notes }; delete n[date]
    const p = { ...state.notePhotos }; delete p[date]
    state = { ...state, notes: n, notePhotos: p }; emit()
    return true
  }
  const { error } = await supabase.from('day_notes').upsert({ user_id: uid, child_id: childId, date, body: body.trim(), photos: pics }, { onConflict: 'child_id,date' })
  if (error) { console.error('[diary.note]', error.message); return false }
  state = { ...state, notes: { ...state.notes, [date]: body.trim() }, notePhotos: { ...state.notePhotos, [date]: pics } }; emit()
  return true
}

/** 일기 사진 업로드 [v2, 0024] — 다운스케일 JPEG를 diary/{uid}/ 경로에. 성공 시 public URL 반환 */
export async function uploadDiaryPhoto(date: string, blob: Blob): Promise<string | null> {
  const uid = getUserId(); if (!uid) return null
  const path = `diary/${uid}/${date}-${Date.now().toString(36)}.jpg`
  const { error } = await supabase.storage.from('images').upload(path, blob, { contentType: 'image/jpeg' })
  if (error) { console.error('[diary.photo]', error.message); return null }
  return supabase.storage.from('images').getPublicUrl(path).data.publicUrl
}

export async function addSupplement(childId: string, name: string, timing?: string): Promise<string | null> {
  const uid = getUserId(); if (!uid) return '로그인이 필요해요'
  const { error } = await supabase.from('supplements').insert({ user_id: uid, child_id: childId, name: name.trim(), timing: timing?.trim() || null, sort: supplements?.length ?? 0 })
  if (error) { console.error('[diary.sup.add]', error.message); return '등록에 실패했어요' }
  await loadSupplements(childId, true)
  return null
}
export async function setSupplementActive(childId: string, id: string, active: boolean): Promise<void> {
  const { error } = await supabase.from('supplements').update({ is_active: active }).eq('id', id)
  if (error) console.error('[diary.sup.act]', error.message)
  await loadSupplements(childId, true)
}

function subscribe(cb: () => void) { subs.add(cb); return () => { subs.delete(cb) } }
export function useDiary(): DiaryState { return useSyncExternalStore(subscribe, () => state, () => state) }
export function useSupplements(): Supplement[] | null { return useSyncExternalStore(subscribe, () => supplements, () => supplements) }
