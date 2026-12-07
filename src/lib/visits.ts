import { supabase } from './supabase'
import { authReady, getUserId } from './authStore'
import { todayISO } from './week'

// 방문 트래킹 [R3b S3 #12] — 정의: KST 자정 경계, 앱 세션 시작 시 1회 upsert.
// 로컬 last-visit 캐시로 호출 억제, 서버 부분유니크(0009)가 최종 방어. 실패는 무시(지표는 참고치).
const LAST = 'aibap.lastVisit'
const ANON = 'aibap.anonId'

function anonId(): string {
  try {
    let v = localStorage.getItem(ANON)
    if (!v) { v = crypto.randomUUID(); localStorage.setItem(ANON, v) }
    return v
  } catch { return 'anon-unknown' }
}

let inflight: Promise<void> | null = null // 마운트 중복 발사(LAST 설정 전 동시 insert→409) 가드

export function trackVisit(): Promise<void> {
  if (inflight) return inflight
  inflight = (async () => {
    try {
      const today = todayISO()
      await authReady()
      const uid = getUserId()
      // LAST 키에 신원 포함 [G1 #12] — anon→회원 전환일에도 회원 방문이 기록됨(last_visit 정확, dau +1 오차는 참고치)
      const mark = `${today}:${uid ?? 'anon'}`
      if (localStorage.getItem(LAST) === mark) return
      // RPC(on conflict do nothing) — 중복 방문도 200, 콘솔 409 노이즈 없음
      const { error } = await supabase.rpc('record_visit', { p_anon: uid ? null : anonId() })
      if (!error) localStorage.setItem(LAST, mark)
    } catch { /* 지표는 best-effort */ }
  })().finally(() => { inflight = null })
  return inflight
}
