// GA4 — VITE_GA_ID(G-XXXXXXX)가 설정돼 있을 때만 로드 [GH 7/19]
// SPA 라우트 전환 page_view는 App의 ScrollToTop(useLocation)에서 trackPageView 호출.
const GA_ID = import.meta.env.VITE_GA_ID as string | undefined

declare global { interface Window { dataLayer?: unknown[]; gtag?: (...args: unknown[]) => void } }

export function initGA() {
  if (!GA_ID || window.gtag) return
  // 프리렌더 스냅샷에 script 태그가 이미 동결돼 있으면 재주입 생략(gtag 함수 정의는 아래서 계속)
  if (!document.querySelector('script[src*="googletagmanager.com/gtag"]')) {
    const s = document.createElement('script')
    s.async = true
    s.src = `https://www.googletagmanager.com/gtag/js?id=${GA_ID}`
    document.head.appendChild(s)
  }
  window.dataLayer = window.dataLayer || []
  window.gtag = function gtag() { window.dataLayer!.push(arguments) } // eslint-disable-line prefer-rest-params
  window.gtag('js', new Date())
  window.gtag('config', GA_ID, { send_page_view: false }) // SPA — page_view는 라우터에서
}

export function trackPageView(path: string) {
  if (!GA_ID || !window.gtag || path.startsWith('/admin')) return // 운영자 화면은 세지 않는다
  window.gtag('event', 'page_view', { page_path: path, page_location: location.href, page_title: document.title })
}

/** 운영자 화면(/admin)의 활동은 방문자 통계에 섞지 않는다 */
const isAdminPath = () => location.pathname.startsWith('/admin')

export type GaParams = Record<string, string | number | boolean | undefined>

/**
 * 맞춤 이벤트 [2026-12 측정 설계]. GA4 추천 이벤트 이름이 맞는 것은 그 이름을 쓴다.
 *   view_item(레시피 봄) · search(검색) · add_to_wishlist(레시피 저장) · add_to_meal_plan(식단표에 담음)
 *   coupang_click(재료 구매·검색 링크 누름) · sign_up · login · child_profile_complete(아이 정보 등록)
 *   tool_calculate(계산기 결과 봄) · allergy_test_start(알러지 3일 테스트 시작)
 *   login_prompt(로그인해야 쓰는 기능을 눌러 로그인 화면으로 보냄: 저장, 식단표 담기)
 * 개인을 알아볼 수 있는 값(이메일, 아이 이름·생일 등)은 넣지 않는다. GA 가 없으면 아무 일도 하지 않는다.
 */
export function track(event: string, params: GaParams = {}) {
  if (!GA_ID || !window.gtag || isAdminPath()) return
  try { window.gtag('event', event, params) } catch { /* 측정 실패가 화면을 막지 않게 */ }
}
