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
  if (!GA_ID || !window.gtag) return
  window.gtag('event', 'page_view', { page_path: path, page_location: location.href, page_title: document.title })
}
