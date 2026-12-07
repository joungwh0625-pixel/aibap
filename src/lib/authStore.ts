import { useSyncExternalStore } from 'react'
import { supabase } from './supabase'
import { track } from './ga'

// 실 Supabase 인증 [연동]. 동기 캐시를 onAuthStateChange로 갱신 + 초기화 완료 게이트(authReady).
export interface Session {
  id: string
  email: string
  name?: string
}

let session: Session | null = null
let ready = false
let resolveReady!: () => void
const readyPromise = new Promise<void>((r) => { resolveReady = r })
const markReady = () => { if (!ready) { ready = true; resolveReady() } }

const subs = new Set<() => void>()
const emit = () => subs.forEach((f) => f())

type SbUser = { id: string; email?: string; user_metadata?: { display_name?: string } } | null | undefined
function fromUser(u: SbUser): Session | null {
  return u ? { id: u.id, email: u.email ?? '', name: u.user_metadata?.display_name } : null
}

supabase.auth.getSession().then(({ data }) => { session = fromUser(data.session?.user); markReady(); emit() })
supabase.auth.onAuthStateChange((_e, s) => { session = fromUser(s?.user); markReady(); emit() })

export function getSession() { return session }
export function getUserId() { return session?.id ?? null }
/** 초기 세션 판정 완료를 기다림 — mutator가 로컬/DB 오판하지 않도록 [G1-C7] */
export const authReady = () => readyPromise

export interface AuthResult { error?: string; needsConfirm?: boolean }

export async function signUpEmail(email: string, password: string, name?: string): Promise<AuthResult> {
  // consent_version: 가입 트랜잭션에 동의 포함 → handle_new_user가 profiles.consented_at 기록 [G1 #3 민감정보 입증]
  const { data, error } = await supabase.auth.signUp({ email, password, options: { data: { display_name: name, consent_version: '2026-07-16' } } })
  if (error) return { error: translateAuthError(error.message) }
  // 이메일 확인 ON 환경: 세션 없이 성공 → 로그인 완료 아님 [G1-C8]
  track('sign_up', { method: 'email' }) // 메일 확인을 기다리는 경우에도 가입 자체는 된 것
  if (!data.session) return { needsConfirm: true }
  return {}
}
export async function signInEmail(email: string, password: string): Promise<AuthResult> {
  const { error } = await supabase.auth.signInWithPassword({ email, password })
  if (!error) track('login', { method: 'email' })
  return error ? { error: translateAuthError(error.message) } : {}
}
export async function signOut() { await supabase.auth.signOut() }

function translateAuthError(msg: string): string {
  const m = msg.toLowerCase()
  if (m.includes('already registered') || m.includes('already been')) return '이미 가입된 이메일이에요.'
  if (m.includes('invalid login')) return '이메일 또는 비밀번호가 올바르지 않아요.'
  if (m.includes('email not confirmed')) return '이메일 인증이 필요해요. 메일함을 확인해 주세요.'
  if (m.includes('password')) return '비밀번호는 6자 이상이어야 해요.'
  return msg
}

function subscribe(cb: () => void) { subs.add(cb); return () => { subs.delete(cb) } }
export function useAuth() { return useSyncExternalStore(subscribe, () => session, () => null) }
/** 초기 세션 판정 완료 여부(리액티브) — 판정 전 !session을 로그아웃으로 오판 방지 [G1d-D1] */
export function useAuthReady() { return useSyncExternalStore(subscribe, () => ready, () => false) }
