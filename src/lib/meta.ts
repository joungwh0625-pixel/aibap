import { useEffect } from 'react'

const ORIGIN = 'https://www.aibap.kr' // canonical은 항상 www [R5a #9]

function setTag(selector: string, create: () => HTMLElement, attr: string, value: string) {
  let el = document.head.querySelector(selector) as HTMLElement | null
  if (!el) { el = create(); document.head.appendChild(el) }
  el.setAttribute(attr, value)
}

/** 라우트별 title·description·canonical·(선택)robots 주입 [R5a] — 프리렌더 시점에 정적 HTML로 동결됨 */
export function useMeta(o: { title?: string; description?: string; path?: string; noindex?: boolean; image?: string }) {
  useEffect(() => {
    const prevTitle = document.title
    if (o.title) document.title = o.title
    if (o.description) {
      setTag('meta[name="description"]', () => Object.assign(document.createElement('meta'), { name: 'description' }), 'content', o.description)
      setTag('meta[property="og:description"]', () => { const m = document.createElement('meta'); m.setAttribute('property', 'og:description'); return m }, 'content', o.description)
    }
    if (o.title) setTag('meta[property="og:title"]', () => { const m = document.createElement('meta'); m.setAttribute('property', 'og:title'); return m }, 'content', o.title)
    if (o.image) setTag('meta[property="og:image"]', () => { const m = document.createElement('meta'); m.setAttribute('property', 'og:image'); return m }, 'content', o.image)
    if (o.path !== undefined) setTag('link[rel="canonical"]', () => Object.assign(document.createElement('link'), { rel: 'canonical' }), 'href', `${ORIGIN}${o.path}`)
    const robots = document.head.querySelector('meta[name="robots"]')
    if (o.noindex) setTag('meta[name="robots"]', () => Object.assign(document.createElement('meta'), { name: 'robots' }), 'content', 'noindex')
    else robots?.remove() // 라우트 이탈 후에도 noindex가 남지 않게 [soft-404 방어의 짝]
    return () => { document.title = prevTitle }
  }, [o.title, o.description, o.path, o.noindex])
}
