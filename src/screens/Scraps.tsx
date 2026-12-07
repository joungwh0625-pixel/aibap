import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Bookmark, LogIn, ChevronLeft } from 'lucide-react'
import type { Recipe } from '../data/types'
import { useAuth } from '../lib/authStore'
import { useScraps } from '../lib/scrapStore'
import { useIsDesktop } from '../lib/useIsDesktop'
import { getBySlugs } from '../lib/db'
import { ListRow, DeskCard } from '../components/RecipeCards'
import { EmptyState, Skeleton } from '../components/ui'
import { useMeta } from '../lib/meta'

export default function Scraps() {
  useMeta({ noindex: true }) // 개인 화면 — 색인 금지 [최종QC P2]
  const nav = useNavigate()
  const session = useAuth()
  const scraps = useScraps()
  const isDesktop = useIsDesktop()
  const [recipes, setRecipes] = useState<Recipe[] | null>(null)

  useEffect(() => {
    let alive = true
    if (!scraps.length) { setRecipes([]); return }
    setRecipes(null)
    getBySlugs(scraps).then((r) => alive && setRecipes(r))
    return () => { alive = false }
  }, [scraps])

  // 탭 → MY 하위 진입으로 강등(R4b D28) — 모바일 헤더에 뒤로가기 [G1 참고]
  const heading = isDesktop
    ? <h1 className="desk-section-title" style={{ marginTop: 20 }}>스크랩</h1>
    : (
      <div className="headerbar">
        <button className="h-back" onClick={() => (history.length > 1 ? nav(-1) : nav('/my'))} aria-label="뒤로"><ChevronLeft size={24} /></button>
        <h1 className="h-title">스크랩</h1>
      </div>
    )

  if (!session) {
    return (
      <>
        {heading}
        <div className="empty">
          <span className="em-ic"><Bookmark size={40} /></span>
          <span className="em-title">로그인하고 레시피를 저장하세요</span>
          <span className="em-sub">스크랩한 레시피는 언제든 다시 볼 수 있어요.</span>
          <button className="btn" style={{ width: 'auto', padding: '0 24px', marginTop: 8 }} onClick={() => nav('/login?returnTo=/scraps')}>
            <LogIn size={17} /> 로그인
          </button>
        </div>
      </>
    )
  }
  if (scraps.length === 0) {
    return <>{heading}<EmptyState icon={<Bookmark size={40} />} title="아직 스크랩한 레시피가 없어요" sub="레시피 상세에서 북마크를 눌러 저장해 보세요." /></>
  }

  return (
    <>
      {heading}
      <p style={{ padding: isDesktop ? '4px 0' : '10px var(--pad) 2px', fontSize: 12.5, color: 'var(--text-faint)' }}>저장한 레시피 {scraps.length}개</p>
      {recipes === null ? (
        isDesktop
          ? <div className="desk-grid">{[0, 1, 2].map((i) => <div key={i}><Skeleton style={{ aspectRatio: '16/10', height: 'auto' }} /><Skeleton h={14} style={{ marginTop: 10 }} /></div>)}</div>
          : <div className="list">{[0, 1, 2].map((i) => <Skeleton key={i} h={68} style={{ margin: '12px 0' }} />)}</div>
      ) : isDesktop ? (
        <div className="desk-grid">{recipes.map((r) => <DeskCard key={r.slug} recipe={r} />)}</div>
      ) : (
        <div className="list">{recipes.map((r) => <ListRow key={r.slug} recipe={r} />)}</div>
      )}
    </>
  )
}
