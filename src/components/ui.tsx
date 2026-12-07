import { useRef, useState, useEffect, type ReactNode } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import type { Recipe, MonthStage } from '../data/types'
import { CATEGORIES, stageLabel, AFFILIATE_DISCLOSURE } from '../data/constants'

const EMOJI: Record<string, string> = Object.fromEntries(CATEGORIES.map((c) => [c.key, c.emoji]))
function emojiFor(r: Pick<Recipe, 'category'>): string {
  return (r.category && EMOJI[r.category]) || '🍚'
}

export function Thumb({ recipe, warm, className = '' }: { recipe: Pick<Recipe, 'category'> & { thumbnailUrl?: string }; warm?: boolean; className?: string }) {
  // 실사진 썸네일 우선(어드민 업로드, R3b S1), 없으면 이모지 fallback
  if (recipe.thumbnailUrl) {
    return <div className={`thumb ${className}`} aria-hidden style={{ backgroundImage: `url(${recipe.thumbnailUrl})`, backgroundSize: 'cover', backgroundPosition: 'center' }} />
  }
  return <div className={`thumb ${warm ? 'warm' : ''} ${className}`} aria-hidden>{emojiFor(recipe)}</div>
}

/** 데스크탑 가로 리스트 — 스크롤바 대신 좌우 화살표 페이지 이동 [GH 7/17 #2] */
export function DeskScroller({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  const [can, setCan] = useState({ l: false, r: false })
  const update = () => {
    const el = ref.current
    if (!el) return
    setCan({ l: el.scrollLeft > 4, r: el.scrollLeft + el.clientWidth < el.scrollWidth - 4 })
  }
  useEffect(() => {
    update()
    const el = ref.current
    el?.addEventListener('scroll', update, { passive: true })
    window.addEventListener('resize', update)
    return () => { el?.removeEventListener('scroll', update); window.removeEventListener('resize', update) }
  }, [])
  const page = (dir: -1 | 1) => ref.current?.scrollBy({ left: dir * ref.current.clientWidth * 0.85, behavior: 'smooth' })
  return (
    <div className="desk-scroller">
      {can.l && <button className="desk-arrow left" aria-label="이전" onClick={() => page(-1)}><ChevronLeft size={18} /></button>}
      <div ref={ref} className="desk-hscroll no-bar" onLoad={update}>{children}</div>
      {can.r && <button className="desk-arrow right" aria-label="다음" onClick={() => page(1)}><ChevronRight size={18} /></button>}
    </div>
  )
}

export function StageBadge({ stage }: { stage: MonthStage }) {
  return <span className="badge-stage">{stageLabel(stage)}</span>
}

export function AllergyBadge({ count }: { count: number }) {
  if (count === 0) return <span className="badge-allergy safe">알러지 표기 없음</span>
  return <span className="badge-allergy">알러지 {count}종 포함</span>
}

export function EmptyState({ icon, title, sub }: { icon: ReactNode; title: string; sub?: string }) {
  return (
    <div className="empty">
      <span className="em-ic">{icon}</span>
      <span className="em-title">{title}</span>
      {sub && <span className="em-sub">{sub}</span>}
    </div>
  )
}

export function Skeleton({ h = 96, style }: { h?: number; style?: React.CSSProperties }) {
  return <div className="skel" style={{ height: h, ...style }} />
}

// 쿠팡 제휴 고지 — 쿠팡 링크와 분리불가 공통 컴포넌트(D10·codex 강제). data-affiliate-note로 E2E 단언.
export function AffiliateNote({ style }: { style?: React.CSSProperties }) {
  return (
    <p data-affiliate-note style={{ margin: '20px var(--pad)', fontSize: 11, color: 'var(--text-faint)', lineHeight: 1.6, padding: '10px 12px', background: 'var(--surface-alt)', borderRadius: 8, ...style }}>
      {AFFILIATE_DISCLOSURE}
    </p>
  )
}
