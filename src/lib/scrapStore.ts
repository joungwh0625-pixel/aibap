import { useSyncExternalStore } from 'react'
import { supabase } from './supabase'
import { getUserId } from './authStore'
import { track } from './ga'

// 로그인=scraps(recipe_id), 앱은 slug. 로컬버퍼+pending 스크랩을 로그인 시 DB 승계 [D9].
const KEY = 'aibap.scraps.local'
const PENDING_SCRAP = 'aibap.pendingScrap'

function readLocal(): string[] {
  try { const v = JSON.parse(localStorage.getItem(KEY) || '[]') as unknown; return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [] } catch { return [] }
}
function writeLocal(list: string[]) { if (list.length) localStorage.setItem(KEY, JSON.stringify(list)); else localStorage.removeItem(KEY) }

let scraps: string[] = readLocal()
let currentUid: string | null = null
let gen = 0
const subs = new Set<() => void>()
const emit = () => subs.forEach((f) => f())

async function slugToId(slug: string): Promise<string | null> {
  const { data } = await supabase.from('recipes').select('id').eq('slug', slug).maybeSingle()
  return data?.id ?? null
}

async function loadForUser(uid: string) {
  currentUid = uid
  const my = ++gen
  const local = readLocal()
  let pending: string | null = null
  try { pending = sessionStorage.getItem(PENDING_SCRAP) } catch { /* noop */ }
  const toMigrate = [...new Set([...local, ...(pending ? [pending] : [])])]
  const done = new Set<string>()
  for (const slug of toMigrate) {
    const id = await slugToId(slug)
    if (my !== gen || currentUid !== uid) return
    if (!id) { done.add(slug); continue }              // 해석 불가(미공개/삭제) → 승계 대상서 제외
    const { error } = await supabase.from('scraps').insert({ user_id: uid, recipe_id: id })
    if (!error || error.code === '23505') done.add(slug) // 성공 또는 이미 있음
    // else: 실패 → done 미포함 → 보존 [C3]
  }
  if (my !== gen || currentUid !== uid) return
  writeLocal(local.filter((s) => !done.has(s)))          // 성공분만 제거
  if (pending && done.has(pending)) { try { sessionStorage.removeItem(PENDING_SCRAP) } catch { /* noop */ } }

  const { data, error } = await supabase.from('scraps').select('created_at, recipes(slug)').eq('user_id', uid).order('created_at', { ascending: false })
  if (my !== gen || currentUid !== uid) return
  if (error) return                                      // 조회 실패 → 캐시 유지
  scraps = (data ?? []).map((r) => (r.recipes as { slug?: string } | null)?.slug).filter((s): s is string => !!s)
  emit()
}

supabase.auth.getSession().then(({ data }) => { const u = data.session?.user; if (u) loadForUser(u.id) })
supabase.auth.onAuthStateChange((_e, s) => {
  if (s?.user) loadForUser(s.user.id)
  else { currentUid = null; gen++; scraps = readLocal(); emit() } // 로그아웃: 진행중 로드 무효화 [C2]
})

export function isScrapped(slug: string): boolean { return scraps.includes(slug) }

export async function toggleScrap(slug: string): Promise<boolean> {
  const uid = getUserId()
  const has = scraps.includes(slug)
  const prev = scraps
  gen++                                                    // 진행중 loadForUser 무효화(stale 덮어쓰기 방지) [G1d race]
  scraps = has ? scraps.filter((s) => s !== slug) : [slug, ...scraps] // 낙관적
  emit()
  if (!uid) { writeLocal(scraps); if (!has) track('add_to_wishlist', { item_id: slug, logged_in: false }); return !has }
  const id = await slugToId(slug)
  if (!id) { scraps = prev; emit(); return has }         // 롤백
  const res = has
    ? await supabase.from('scraps').delete().eq('user_id', uid).eq('recipe_id', id)
    : await supabase.from('scraps').insert({ user_id: uid, recipe_id: id })
  if (res.error && res.error.code !== '23505') {         // 실패 → 롤백+비침묵 [C5]
    scraps = prev; emit(); console.error('[scrapStore.toggle]', res.error.message); return has
  }
  if (!has) track('add_to_wishlist', { item_id: slug, logged_in: true })
  return !has
}

function subscribe(cb: () => void) { subs.add(cb); return () => { subs.delete(cb) } }
export function useScraps(): string[] { return useSyncExternalStore(subscribe, () => scraps, () => scraps) }
