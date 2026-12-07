import { useSyncExternalStore } from 'react'
import { supabase } from './supabase'
import { getUserId } from './authStore'
import { refreshChild } from './childStore'
import { todayISO } from './week'
import { roadmapFood } from '../data/allergyRoadmap'
import type { Allergen } from '../data/types'
import { track } from './ga'

// 알러지 도입 로드맵 상태 [R2-D12]. DB=child_food_status, 커리큘럼=정적 카탈로그.
export type FoodStatus = 'testing' | 'safe' | 'allergic'
export interface FoodState { status: FoodStatus; testStartDate?: string; decidedAt?: string }
export type StatusMap = Record<string, FoodState> // food_key -> state

const TEST_DAYS = 3
let statusMap: StatusMap = {}
let loadGen = 0
const subs = new Set<() => void>()
const emit = () => subs.forEach((f) => f())
const nowISO = () => new Date().toISOString()

export async function loadRoadmap(childId: string | null) {
  const gen = ++loadGen
  if (!childId) { statusMap = {}; emit(); return }
  const { data, error } = await supabase.from('child_food_status')
    .select('food_key,status,test_start_date,decided_at').eq('child_id', childId)
  if (gen !== loadGen) return                              // stale/아이전환 폐기
  if (error) { console.error('[roadmap.load]', error.message); return }
  const m: StatusMap = {}
  for (const r of data ?? []) m[r.food_key as string] = { status: r.status as FoodStatus, testStartDate: (r.test_start_date as string) ?? undefined, decidedAt: (r.decided_at as string) ?? undefined }
  statusMap = m; emit()
}

/** 현재 testing 중인 재료(있으면). 한 번에 한 재료 원칙 [#4]. */
export function activeTest(): { foodKey: string; state: FoodState } | null {
  const e = Object.entries(statusMap).find(([, s]) => s.status === 'testing')
  return e ? { foodKey: e[0], state: e[1] } : null
}

/** KST 기준 테스트 경과일: 시작일=1일차, 최대 TEST_DAYS. [#9] */
export function testDay(testStartDate?: string): number {
  if (!testStartDate) return 0
  const start = new Date(testStartDate + 'T00:00:00')
  const today = new Date(todayISO() + 'T00:00:00')
  const diff = Math.round((today.getTime() - start.getTime()) / 86400000)
  return Math.min(Math.max(diff + 1, 1), TEST_DAYS)
}
export function testDone(testStartDate?: string): boolean {
  if (!testStartDate) return false
  const start = new Date(testStartDate + 'T00:00:00')
  const today = new Date(todayISO() + 'T00:00:00')
  return Math.round((today.getTime() - start.getTime()) / 86400000) >= TEST_DAYS
}
/** date가 이 테스트의 활성 구간(시작 ≤ date < +TEST_DAYS)인지 — 식단표 배지 [D14] */
export function isTestDate(testStartDate: string, date: string): boolean {
  const s = new Date(testStartDate + 'T00:00:00').getTime()
  const d = new Date(date + 'T00:00:00').getTime()
  return d >= s && d < s + TEST_DAYS * 86400000
}
export const TEST_LEN = TEST_DAYS

export async function startTest(childId: string, foodKey: string): Promise<{ error?: string }> {
  const uid = getUserId(); if (!uid) return { error: '로그인이 필요해요' }
  const cur = activeTest()
  if (cur && cur.foodKey !== foodKey) {
    const nm = roadmapFood(cur.foodKey)?.name ?? '다른 재료'
    return { error: `이미 '${nm}' 테스트가 진행 중이에요. 먼저 판정해 주세요.` }
  }
  const { error } = await supabase.from('child_food_status')
    .upsert({ user_id: uid, child_id: childId, food_key: foodKey, status: 'testing', test_start_date: todayISO(), decided_at: null, updated_at: nowISO() }, { onConflict: 'child_id,food_key' })
  if (error) {
    // 부분유니크(testing 1개) 위반 = 다른 탭/기기서 이미 시작 [#4]
    if (error.code === '23505') return { error: '이미 진행 중인 테스트가 있어요. 새로고침 후 확인해 주세요.' }
    console.error('[roadmap.startTest]', error.message)
    return { error: '테스트 시작에 실패했어요.' }
  }
  track('allergy_test_start', { food_key: foodKey })
  await loadRoadmap(childId)
  return {}
}

/** 3일 테스트 판정. allergic + 8대 매핑 재료면 children.allergies에 원자적 추가 [#3]. */
export async function judge(childId: string, foodKey: string, verdict: 'safe' | 'allergic'): Promise<{ error?: string; allergenAdded?: Allergen }> {
  const uid = getUserId(); if (!uid) return { error: '로그인이 필요해요' }
  const food = roadmapFood(foodKey)
  // 안전-우선 순서: 제외(RPC)를 먼저. 실패 시 status를 바꾸지 않아 "판정됐는데 제외 안 됨"(위험) 불일치 차단 [G1 ★2].
  let allergenAdded: Allergen | undefined
  if (verdict === 'allergic' && food?.allergen) {
    const { error: e2 } = await supabase.rpc('add_child_allergen', { p_child_id: childId, p_allergen: food.allergen })
    if (e2) { console.error('[roadmap.add_allergen]', e2.message); return { error: '알러지 목록 저장에 실패했어요. 다시 시도해 주세요.' } }
    allergenAdded = food.allergen; await refreshChild()
  }
  const { error } = await supabase.from('child_food_status')
    .upsert({ user_id: uid, child_id: childId, food_key: foodKey, status: verdict, decided_at: nowISO(), updated_at: nowISO() }, { onConflict: 'child_id,food_key' })
  if (error) { console.error('[roadmap.judge]', error.message); return { error: '판정 저장에 실패했어요. (알러지 제외는 이미 적용됨)' } }
  await loadRoadmap(childId)
  return { allergenAdded }
}

/** 진행 중 테스트 취소 — 행 삭제로 미시작 복귀(잘못 시작 되돌리기). testing 행만. */
export async function cancelTest(childId: string, foodKey: string): Promise<boolean> {
  const uid = getUserId(); if (!uid) return false
  const { error } = await supabase.from('child_food_status').delete()
    .eq('child_id', childId).eq('food_key', foodKey).eq('status', 'testing')
  if (error) { console.error('[roadmap.cancelTest]', error.message); return false }
  await loadRoadmap(childId)
  return true
}

/** safe 재테스트 후 사람이 명시적으로 알러지 목록에서 해제(자동 제거 안 함, #7). */
export async function removeAllergen(childId: string, allergen: string): Promise<boolean> {
  const uid = getUserId(); if (!uid) return false
  const { error } = await supabase.rpc('remove_child_allergen', { p_child_id: childId, p_allergen: allergen })
  if (error) { console.error('[roadmap.remove_allergen]', error.message); return false }
  await refreshChild()
  return true
}

function subscribe(cb: () => void) { subs.add(cb); return () => { subs.delete(cb) } }
export function useRoadmap(): StatusMap { return useSyncExternalStore(subscribe, () => statusMap, () => statusMap) }
