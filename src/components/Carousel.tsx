import { useEffect, useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'

const GRADS = [
  'linear-gradient(120deg, #fbe6cf, #f5cfa4)',
  'linear-gradient(120deg, #dff0e6, #c3e6d1)',
  'linear-gradient(120deg, #e7edfb, #cdd9f5)',
]
const GRAD_FG = ['var(--on-tint-warm)', 'var(--on-tint-green)', '#3b4a7a']

export interface Slide { title: string; subtitle?: string; imageUrl?: string } // [R3b #10 · 0028] 카피=코드 오버레이(이미지에 텍스트 금지)

/** 홈 메인 배너 — 자동 롤링 캐러셀 [GH-7]. hover/focus 시 정지(WCAG 2.2.2).
 *  이미지 배너=cover 크롭 + 좌측 스크림 위 타이틀·서브 오버레이 [GH 7/19 — AI 한글 타이포 리스크 회피, 카피는 어드민 수정] */
export function Carousel({ slides, onSlideClick, height }: { slides: (Slide | string)[]; onSlideClick?: (i: number) => void; height?: number }) {
  const [i, setI] = useState(0)
  const [paused, setPaused] = useState(false)
  const items: Slide[] = slides.map((s) => (typeof s === 'string' ? { title: s } : s))
  const n = items.length

  // 슬라이드 수 변화 시 인덱스 클램프 [G1b-하]
  useEffect(() => { if (i >= n) setI(0) }, [n, i])

  useEffect(() => {
    if (n <= 1 || paused) return
    const t = setInterval(() => setI((x) => (x + 1) % n), 4000)
    return () => clearInterval(t)
  }, [n, paused])

  return (
    <div
      className="carousel"
      style={height ? { height } : undefined}
      aria-roledescription="carousel"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocusCapture={() => setPaused(true)}
      onBlurCapture={() => setPaused(false)}
    >
      <div className="carousel-track" style={{ transform: `translateX(-${i * 100}%)` }}>
        {items.map((s, idx) => (
          <button
            key={idx}
            className={`carousel-slide ${s.imageUrl ? 'has-img' : ''}`}
            style={s.imageUrl
              ? { background: `url(${s.imageUrl}) center / cover no-repeat`, height: height ?? undefined }
              : { background: GRADS[idx % GRADS.length], height: height ?? undefined }}
            onClick={() => onSlideClick?.(idx)}
            aria-label={`배너 ${idx + 1}: ${s.title}${s.subtitle ? ` — ${s.subtitle}` : ''}`}
          >
            <span className="carousel-copy" style={s.imageUrl ? undefined : { color: GRAD_FG[idx % GRAD_FG.length] }}>
              <b>{s.title}</b>
              {s.subtitle && <small>{s.subtitle}</small>}
            </span>
          </button>
        ))}
      </div>
      {n > 1 && (
        <>
          <button className="carousel-arrow left" aria-label="이전 배너" onClick={() => setI((i - 1 + n) % n)}><ChevronLeft size={20} /></button>
          <button className="carousel-arrow right" aria-label="다음 배너" onClick={() => setI((i + 1) % n)}><ChevronRight size={20} /></button>
        </>
      )}
      {n > 1 && (
        <div className="carousel-dots">
          {items.map((_, idx) => (
            <button key={idx} className={`carousel-dot ${idx === i ? 'on' : ''}`} onClick={() => setI(idx)} aria-label={`${idx + 1}번 배너로`} />
          ))}
        </div>
      )}
    </div>
  )
}
