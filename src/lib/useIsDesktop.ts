import { useSyncExternalStore } from 'react'

// 뷰포트 분리 [D2]: PC = 데스크탑(www) 레이아웃, 모바일 = 앱뷰(app) 레이아웃.
// 단일 빌드에서 뷰포트로 분기(도메인 리다이렉트 인프라는 R4).
const QUERY = '(min-width: 900px)'

function subscribe(cb: () => void) {
  const mq = window.matchMedia(QUERY)
  mq.addEventListener('change', cb)
  return () => mq.removeEventListener('change', cb)
}
function getSnapshot() {
  return window.matchMedia(QUERY).matches
}
export function useIsDesktop(): boolean {
  return useSyncExternalStore(subscribe, getSnapshot, () => false)
}
