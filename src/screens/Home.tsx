import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ChevronRight, Sparkles, Calculator, FlaskConical, Soup, Ruler } from 'lucide-react'
import type { MonthStage, Recipe } from '../data/types'
import { STAGES, CATEGORIES } from '../data/constants'
import { useChild } from '../lib/childStore'
import { useIsDesktop } from '../lib/useIsDesktop'
import { stageOf } from '../lib/monthStage'
import { listRecipes, loadBanners, type Banner } from '../lib/db'
import { useCategories, rootsOf } from '../lib/categories'
import TopBar from '../components/TopBar'
import { Carousel } from '../components/Carousel'
import { CardH, DeskCard, RankRow } from '../components/RecipeCards'
import { Skeleton, DeskScroller } from '../components/ui'
import TodayMeals from '../components/TodayMeals'
import RoadmapEntry from '../components/RoadmapEntry'
import NoticeBar from '../components/NoticeBar'
import { useMeta } from '../lib/meta'

const bannerSlides = (stageLabelKo?: string) => [
  stageLabelKo && stageLabelKo !== '전체' ? `우리 아이 ${stageLabelKo} 레시피, 매주 새롭게` : '우리 아이 레시피, 매주 새롭게', // '전체' 삽입 어색 [G1]
  '연령별 인기 레시피 모아보기',
]

export default function Home() {
  useMeta({ path: '/' }) // canonical — 셸 하드코딩 제거의 짝 [G1 P2: 미프리렌더 라우트가 홈 canonical 상속하던 문제]
  const nav = useNavigate()
  const child = useChild()
  const isDesktop = useIsDesktop()
  const childStage = child ? stageOf(child.birthDate) : null
  // ''=전체. 아이 미등록자는 디폴트 전체 [GH 7/17 #1]
  const [stage, setStage] = useState<MonthStage | ''>(childStage ?? '')

  useEffect(() => { if (childStage) setStage(childStage) }, [childStage])

  const [rec, setRec] = useState<Recipe[] | null>(null)
  const [pop, setPop] = useState<Recipe[] | null>(null)
  const [banners, setBanners] = useState<Banner[] | null>(null)
  const cats = useCategories()
  useEffect(() => { let a = true; loadBanners().then((b) => a && setBanners(b)); return () => { a = false } }, [])

  useEffect(() => {
    let alive = true
    setRec(null); setPop(null)
    // [G1b-중] 추천·인기가 동일 쿼리 → 한 번 조회 후 파생. 추천=핀 우선(recommend, R3 D19)·인기=조회수 재정렬
    listRecipes({ stage: stage || undefined, excludeAllergens: child?.allergies ?? [], sort: 'recommend' }).then((r) => {
      if (!alive) return
      setRec(r)
      setPop([...r].sort((a, b) => b.viewCount - a.viewCount).slice(0, 5))
    })
    return () => { alive = false }
  }, [stage, child])

  const stageLabelKo = stage ? STAGES.find((s) => s.key === stage)?.label : '전체'
  const stageChips = [{ key: '' as const, label: '전체' }, ...STAGES]
  const childName = child?.name
  // 배너: DB(활성+기간내) 우선, 0개면 기본 문구 fallback [R3 D18]. PC는 전용 이미지 우선 [0028]
  const slides = banners?.length
    ? banners.map((b) => ({ title: b.title, subtitle: b.subtitle, imageUrl: (isDesktop ? b.imageUrlDesktop : undefined) ?? b.imageUrl }))
    : bannerSlides(stageLabelKo)
  const onBanner = (i: number) => nav(banners?.length ? (banners[i]?.linkPath || '/explore') : '/explore')
  // 카테고리: DB 1차(활성) 우선, 로딩 전엔 상수 fallback [R3 D22]
  const roots = cats ? rootsOf(cats).filter((c) => c.isActive) : null
  // 퀵메뉴는 전체 연령으로 진입 — 월령 필터로 몇 개 안 보이는 것 방지 [GH 7/19]
  const catItems = roots?.length
    ? roots.map((c) => ({ key: c.id, label: c.name, emoji: c.emoji ?? '🍚', iconUrl: c.iconUrl, to: `/explore?cat=${c.id}&stage=all` }))
    : CATEGORIES.map((c) => ({ key: c.key, label: c.label, emoji: c.emoji, iconUrl: undefined as string | undefined, to: `/explore?category=${encodeURIComponent(c.key)}&stage=all` }))
  const recSub = child
    ? `${childName ? childName + ' · ' : '우리 아이 '}${stageLabelKo}${child.allergies.length ? ` · 알러지 ${child.allergies.length}종 제외` : ''}`
    : `${stageLabelKo} 인기 레시피`

  // ── 데스크탑(www) 레이아웃 ──
  if (isDesktop) {
    return (
      <>
        <NoticeBar />
        <Carousel slides={slides} height={180} onSlideClick={onBanner} />
        <div className="desk-stage-tabs">
          {stageChips.map((s) => (
            <button key={s.key} className={`chip ${stage === s.key ? 'on' : ''}`} aria-pressed={stage === s.key} onClick={() => setStage(s.key)}>{s.label}</button>
          ))}
        </div>
        <div className="desk-body">
          <aside className="desk-side">
            <h3>카테고리</h3>
            {catItems.map((c) => (
              <Link key={c.key} className="side-item" to={c.to}>
                {c.iconUrl ? <img className="cat-ic-img sm" src={c.iconUrl} alt="" /> : c.emoji} {c.label}
              </Link>
            ))}
            {/* PC LNB — 도구는 사이드로 이동 [GH 7/18 #5] */}
            <h3 style={{ marginTop: 18 }}>도구</h3>
            <Link className="side-item" to="/roadmap"><FlaskConical size={15} style={{ color: 'var(--brand)' }} /> 알러지 도입 로드맵</Link>
            <Link className="side-item" to="/tools/baby-food-stage"><Calculator size={15} style={{ color: 'var(--brand)' }} /> 이유식 시기 계산기</Link>
            <Link className="side-item" to="/tools/topping-guide"><Soup size={15} style={{ color: 'var(--brand)' }} /> 토핑이유식 가이드</Link>
            <Link className="side-item" to="/tools/growth-percentile"><Ruler size={15} style={{ color: 'var(--brand)' }} /> 성장 백분위 계산기</Link>
          </aside>
          <main className="desk-main">
            <TodayMeals style={{ marginBottom: 12 }} />
            <RoadmapEntry style={{ marginBottom: 8 }} />
            <h2 className="desk-section-title" style={{ marginTop: 8 }}><Sparkles size={17} style={{ color: 'var(--brand)', verticalAlign: '-3px', marginRight: 6 }} />이번 주 추천</h2>
            <p className="section-sub">{recSub}</p>
            {rec === null ? (
              <div className="desk-hscroll">{[0, 1, 2, 3].map((i) => <div key={i} style={{ flex: '0 0 218px' }}><Skeleton style={{ aspectRatio: '16/10', height: 'auto' }} /><Skeleton h={14} style={{ marginTop: 10 }} /></div>)}</div>
            ) : rec.length ? (
              <>
                <DeskScroller>{rec.slice(0, 10).map((r) => <DeskCard key={r.slug} recipe={r} />)}</DeskScroller>
                <button className="desk-more" onClick={() => nav('/explore')}>추천 레시피 전체보기 <ChevronRight size={15} /></button>
              </>
            ) : <p style={{ color: 'var(--text-faint)', marginTop: 16 }}>추천할 레시피를 준비 중이에요.</p>}

            <h2 className="desk-section-title" style={{ marginTop: 40 }}>{stageLabelKo} 인기 레시피</h2>
            <div className="rank" style={{ padding: '16px 0 0', maxWidth: 560 }}>
              {(pop ?? []).map((r, i) => <RankRow key={r.slug} recipe={r} rank={i + 1} />)}
            </div>
          </main>
        </div>
      </>
    )
  }

  // ── 모바일(app) 레이아웃 ──
  return (
    <>
      <TopBar />
      <NoticeBar />
      <Carousel slides={slides} onSlideClick={onBanner} />

      {/* 래퍼는 좌우 패딩만 — 컴포넌트 null 시 세로 여백 잔존 방지 [G1 P2] */}
      <div style={{ padding: '0 var(--pad)' }}><TodayMeals style={{ marginTop: 16 }} /></div>
      <div style={{ padding: '0 var(--pad)' }}><RoadmapEntry style={{ marginTop: 12 }} /></div>

      <div className="cats">
        {catItems.map((c) => (
          <Link key={c.key} className="cat" to={c.to}>
            <span className="circ" aria-hidden>{c.iconUrl ? <img className="cat-ic-img" src={c.iconUrl} alt="" /> : c.emoji}</span>
            <span className="lb">{c.label}</span>
          </Link>
        ))}
      </div>

      {/* 스테이지 탭 — 추천·인기 섹션 바로 위로(탭이 뭘 바꾸는지 보이게) [GH 7/18 #1] · 섹션 간격 [GH 7/19] */}
      <div className="stage-tabs" style={{ marginTop: 22 }}>
        {stageChips.map((s) => (
          <button key={s.key} className={`stage-tab ${stage === s.key ? 'on' : ''}`} aria-pressed={stage === s.key} onClick={() => setStage(s.key)}>{s.label}</button>
        ))}
      </div>

      <section className="section">
        <h2 className="section-title">
          <Sparkles size={15} style={{ color: 'var(--brand)', verticalAlign: '-2px', marginRight: 5 }} />이번 주 추천
        </h2>
        <p className="section-sub">{recSub}</p>
        {rec === null ? (
          <div className="hscroll">{[0, 1, 2].map((i) => <div key={i} className="card-h"><Skeleton h={96} /><Skeleton h={12} style={{ marginTop: 8 }} /></div>)}</div>
        ) : rec.length ? (
          <div className="hscroll">{rec.slice(0, 8).map((r) => <CardH key={r.slug} recipe={r} />)}</div>
        ) : (
          <p style={{ padding: '16px var(--pad)', color: 'var(--text-faint)', fontSize: 13 }}>추천할 레시피를 준비 중이에요.</p>
        )}
      </section>

      <section className="section" style={{ paddingBottom: 8 }}>
        <h2 className="section-title">{stageLabelKo} 인기 레시피</h2>
        {pop === null ? (
          <div className="rank">{[0, 1, 2].map((i) => <Skeleton key={i} h={52} />)}</div>
        ) : pop.length ? (
          <div className="rank">{pop.map((r, i) => <RankRow key={r.slug} recipe={r} rank={i + 1} />)}</div>
        ) : (
          <p style={{ padding: '14px var(--pad)', color: 'var(--text-faint)', fontSize: 13 }}>아직 인기 레시피가 없어요.</p>
        )}
      </section>
    </>
  )
}
