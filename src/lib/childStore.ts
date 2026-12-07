import { useSyncExternalStore } from 'react'
import { supabase } from './supabase'
import { getUserId, authReady } from './authStore'
import type { Child, Allergen } from '../data/types'

// 비로그인=로컬, 로그인=children(활성1명). 로그인 시 로컬→DB 승계 [D9].
const KEY = 'aibap.child'
const SEL = 'id,name,birth_date,allergies'
let activeChildId: string | null = null
export function getActiveChildId() { return activeChildId }

function readLocal(): Child | null {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) || 'null') as unknown
    if (v && typeof v === 'object' && typeof (v as Child).birthDate === 'string' && Array.isArray((v as Child).allergies)) {
      const c = v as Child
      return { name: c.name, birthDate: c.birthDate, allergies: c.allergies.filter((a) => typeof a === 'string') as Allergen[] }
    }
  } catch { /* noop */ }
  return null
}
function writeLocal(c: Child) { localStorage.setItem(KEY, JSON.stringify(c)) }
function clearLocal() { localStorage.removeItem(KEY) }

let child: Child | null = readLocal()
let currentUid: string | null = null
let gen = 0
const subs = new Set<() => void>()
const emit = () => subs.forEach((f) => f())
const toChild = (r: Record<string, unknown>): Child => ({ name: (r.name as string) ?? undefined, birthDate: r.birth_date as string, allergies: (r.allergies as Allergen[]) ?? [] })

// 다자녀 [0023] — 목록 캐시(활성 전환 시트용)
export interface ChildRow extends Child { id: string; isActive: boolean }
let childrenList: ChildRow[] = []
async function loadList(uid: string) {
  const q = await supabase.from('children').select('id,name,birth_date,allergies,is_active,created_at').eq('user_id', uid).order('created_at')
  if (currentUid !== uid || q.error) return
  childrenList = (q.data ?? []).map((r) => ({ id: r.id as string, isActive: !!r.is_active, ...toChild(r as unknown as Record<string, unknown>) }))
  emit()
}

async function loadForUser(uid: string) {
  currentUid = uid
  const my = ++gen
  const q = await supabase.from('children').select(SEL).eq('user_id', uid).eq('is_active', true).maybeSingle()
  if (my !== gen || currentUid !== uid) return            // 오래된/계정전환 응답 폐기 [C2/C6]
  if (q.error) return                                     // 조회 실패 → 캐시 유지 [C4]
  let row = q.data
  const local = readLocal()
  if (!row && local) {
    const ins = await supabase.from('children').insert({ user_id: uid, name: local.name ?? null, birth_date: local.birthDate, allergies: local.allergies, is_active: true }).select(SEL).single()
    if (my !== gen || currentUid !== uid) return
    if (!ins.error) { row = ins.data; clearLocal() }
    else if (ins.error.code === '23505') {                // 동시 승계로 이미 존재 → 재조회 [C1]
      const re = await supabase.from('children').select(SEL).eq('user_id', uid).eq('is_active', true).maybeSingle()
      if (my !== gen || currentUid !== uid) return
      if (!re.error && re.data) { row = re.data; clearLocal() }
    }
    // else: 삽입 실패(네트워크/RLS) → 로컬 보존, 캐시 미변경 [C3/C1]
  }
  if (my !== gen || currentUid !== uid) return
  activeChildId = (row?.id as string) ?? null
  child = row ? toChild(row) : null
  emit()
  loadList(uid) // 목록은 비동기 후속(활성 반영 후) [0023]
}

/** 활성 아이 전환 [0023] — RPC 원자 플립 후 재조회 */
export async function switchChild(id: string) {
  const uid = getUserId()
  if (!uid || id === activeChildId) return
  const { error } = await supabase.rpc('set_active_child', { p_child_id: id })
  if (error) { console.error('[childStore.switch]', error.message); return }
  await loadForUser(uid)
}

/** 아이 추가 [0023] — 새 아이 insert 후 활성 전환. 로그인 전제(게스트는 1명 로컬) */
export async function addChild(c: Child): Promise<string | null> {
  const uid = getUserId()
  if (!uid) return null
  const { data, error } = await supabase.from('children')
    .insert({ user_id: uid, name: c.name ?? null, birth_date: c.birthDate, allergies: c.allergies, is_active: false })
    .select('id').single()
  if (error) { console.error('[childStore.add]', error.message); return error.message }
  await switchChild(data.id)
  return null
}

supabase.auth.getSession().then(({ data }) => { const u = data.session?.user; if (u) loadForUser(u.id) })
supabase.auth.onAuthStateChange((_e, s) => {
  if (s?.user) loadForUser(s.user.id)
  else { currentUid = null; gen++; activeChildId = null; child = readLocal(); childrenList = []; emit() } // 로그아웃: 진행중 로드 무효화 + 목록 클리어(교차 계정 누수 차단) [C2·최종QC ★]
})

export function getChild() { return child }

// RPC(add/remove allergen 등)로 DB를 직접 바꾼 뒤 활성 아이를 재조회해 반영 [축2 #3]
export async function refreshChild() {
  const uid = getUserId()
  if (uid) await loadForUser(uid)
}

export async function setChild(c: Child) {
  await authReady()                                       // 초기 세션 판정 대기 [C7]
  const uid = getUserId()
  gen++                                                   // 진행중 loadForUser 무효화(stale 덮어쓰기 방지) [G1d race]
  child = c; emit()                                       // 낙관적
  if (uid) {
    const { data: existing } = await supabase.from('children').select('id').eq('user_id', uid).eq('is_active', true).maybeSingle()
    if (existing) {
      activeChildId = existing.id
      const res = await supabase.from('children').update({ name: c.name ?? null, birth_date: c.birthDate, allergies: c.allergies }).eq('id', existing.id)
      if (res.error) console.error('[childStore.setChild]', res.error.message)
    } else {
      const res = await supabase.from('children').insert({ user_id: uid, name: c.name ?? null, birth_date: c.birthDate, allergies: c.allergies, is_active: true }).select('id').single()
      if (res.error) console.error('[childStore.setChild]', res.error.message)
      else activeChildId = res.data.id
    }
  } else {
    writeLocal(c)
  }
}

function subscribe(cb: () => void) { subs.add(cb); return () => { subs.delete(cb) } }
export function useChild() { return useSyncExternalStore(subscribe, () => child, () => null) }
export function useChildren() { return useSyncExternalStore(subscribe, () => childrenList, () => childrenList) }
