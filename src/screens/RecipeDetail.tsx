import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { ChevronLeft, Bookmark, ShoppingCart, AlertTriangle, Clock, Users, BarChart3, Star, CalendarDays } from 'lucide-react'
import AddToMealSheet from '../components/AddToMealSheet'
import type { Recipe } from '../data/types'
import { AFFILIATE_DISCLOSURE } from '../data/constants'
import { allergenLabelOf as allergenLabel, expandAllergens, useAllergens } from '../lib/allergens'
import { getRecipe, incrementView } from '../lib/db'
import { useChild } from '../lib/childStore'
import { useAuth } from '../lib/authStore'
import { useIsDesktop } from '../lib/useIsDesktop'
import { useScraps, toggleScrap } from '../lib/scrapStore'
import { StageBadge, AllergyBadge, EmptyState, Skeleton } from '../components/ui'
import { useMeta } from '../lib/meta'
import { stageLabel } from '../data/constants'
import { track } from '../lib/ga'

const PENDING_SCRAP = 'aibap.pendingScrap'
const CAT_EMOJI: Record<string, string> = { 미음: '🍚', '죽·진밥': '🥣', 진밥: '🥣', 죽: '🥣', '국·탕': '🍲', 큐브: '🧊', 반찬: '🥕', 간식: '🍠', 특식: '🐟' }
const emojiFor = (c?: string) => (c && CAT_EMOJI[c]) || '🍚'

export default function RecipeDetail() {
  const { slug = '' } = useParams()
  const nav = useNavigate()
  const child = useChild()
  const session = useAuth()
  const isDesktop = useIsDesktop()
  const scraps = useScraps()
  const [recipe, setRecipe] = useState<Recipe | null | undefined>(undefined)
  const [showMeal, setShowMeal] = useState(false)
  const [toast, setToast] = useState('')
  useAllergens() // 충돌 경고 재렌더(캐시 도착 시) [G1 ★1]

  useEffect(() => {
    let alive = true
    setRecipe(undefined)
    getRecipe(slug).then((r) => { if (!alive) return; setRecipe(r); if (r) { incrementView(r.id); track('view_item', { item_id: r.slug, item_name: r.title, item_category: r.monthStage }) } })
    return () => { alive = false }
  }, [slug])

  // SEO 메타 [R5a] — 비공개/삭제(null)면 noindex(스냅샷 잔존 이중방어 [#17])
  useMeta({
    title: recipe ? `${recipe.title} — ${stageLabel(recipe.monthStage)} 이유식 레시피 | 아이밥` : undefined,
    description: recipe?.summary ?? undefined,
    path: `/recipe/${slug}`,
    noindex: recipe === null,
    image: recipe?.thumbnailUrl, // 공유 미리보기·og [최종QC P2]
  })
  // Recipe JSON-LD [R5a #18 — 리치결과는 KPI 아님, 최소 필드만] — 프리렌더 스냅샷에 동결됨
  useEffect(() => {
    if (!recipe) return
    const el = document.createElement('script')
    el.type = 'application/ld+json'
    el.id = 'ld-recipe'
    el.textContent = JSON.stringify({
      '@context': 'https://schema.org', '@type': 'Recipe',
      name: recipe.title,
      description: recipe.summary ?? undefined,
      image: recipe.thumbnailUrl ? [recipe.thumbnailUrl] : undefined,
      recipeCategory: recipe.category ?? undefined,
      recipeYield: recipe.servings ?? undefined,
      totalTime: recipe.cookMinutes ? `PT${recipe.cookMinutes}M` : undefined,
      keywords: `${stageLabel(recipe.monthStage)} 이유식, ${recipe.title}`,
      recipeIngredient: recipe.ingredients.map((i) => (i.amount ? `${i.name} ${i.amount}` : i.name)),
      recipeInstructions: recipe.steps.map((s) => ({ '@type': 'HowToStep', text: s.body })),
    }).replace(/</g, '\\u003c') // 스냅샷 직렬화 시 </script> 탈출 방지 [G1 ★ stored XSS]
    document.head.querySelector('#ld-recipe')?.remove()
    document.head.appendChild(el)
    return () => { el.remove() }
  }, [recipe])

  // 로그인 인터셉트 후 보류된 스크랩은 scrapStore.loadForUser가 원자적으로 흡수(레이스 제거).

  if (recipe === undefined)
    return (
      <>
        {!isDesktop && <DetailHeader onBack={() => nav(-1)} />}
        <div style={{ padding: isDesktop ? '24px 0' : '0' }}>
          <Skeleton h={isDesktop ? 380 : 220} style={{ borderRadius: isDesktop ? 16 : 0 }} />
          <div style={{ padding: '16px var(--pad)' }}>
            <Skeleton h={24} style={{ width: '60%' }} />
            <Skeleton h={16} style={{ width: '35%', marginTop: 12 }} />
            <Skeleton h={120} style={{ marginTop: 20 }} />
          </div>
        </div>
      </>
    )
  if (recipe === null)
    return (
      <>
        {!isDesktop && <DetailHeader onBack={() => nav(-1)} />}
        <EmptyState icon={<AlertTriangle size={40} />} title="레시피를 찾을 수 없어요" sub="삭제되었거나 준비 중인 레시피예요." />
      </>
    )

  const r = recipe
  const scrapped = scraps.includes(r.slug)
  const conflicts = (() => { const ex = expandAllergens(child?.allergies ?? []); return r.allergenFlags.filter((a) => ex.includes(a)) })() // implies 확장 [S4]
  const hasCoupang = r.ingredients.some((i) => i.coupangUrl)
  const onScrap = () => {
    if (!session) { sessionStorage.setItem(PENDING_SCRAP, r.slug); track('login_prompt', { reason: 'scrap' }); return nav(`/login?returnTo=/recipe/${r.slug}`) }
    toggleScrap(r.slug)
  }
  // [R2-D5] 식단 담기 — 회원+아이 등록 게이트
  const onAddMeal = () => {
    if (!session) { track('login_prompt', { reason: 'meal_plan' }); return nav(`/login?returnTo=/recipe/${r.slug}`) }
    if (!child) return nav(`/onboarding?returnTo=/recipe/${r.slug}`)
    setShowMeal(true)
  }
  const mealBtn = (
    <button className="btn" onClick={onAddMeal}><CalendarDays size={18} /> 식단에 담기</button>
  )
  // 상세 히어로 = 업로드 이미지 우선(hero→thumbnail), 없으면 이모지 [GH: 리스트는 사진인데 상세만 이모지]
  const heroUrl = r.heroUrl ?? r.thumbnailUrl
  const heroStyle: React.CSSProperties | undefined = heroUrl
    ? { backgroundImage: `url(${heroUrl})`, backgroundSize: 'cover', backgroundPosition: 'center' }
    : undefined

  const warning = conflicts.length > 0 && (
    <div style={{ margin: isDesktop ? '14px 0 0' : '14px var(--pad) 0', padding: '11px 14px', borderRadius: 10, background: 'var(--danger-bg)', color: 'var(--danger)', fontSize: 12.5, fontWeight: 600, display: 'flex', gap: 8, alignItems: 'center' }}>
      <AlertTriangle size={16} /> {child?.name ? `${child.name} ` : '우리 아이 '}알러지 성분 포함: {conflicts.map(allergenLabel).join(', ')}
    </div>
  )
  const metaRow = (
    <div style={{ display: 'flex', justifyContent: 'space-around', margin: isDesktop ? '18px 0' : '16px var(--pad)', padding: '14px 0', borderTop: '1px solid var(--border-soft)', borderBottom: '1px solid var(--border-soft)', maxWidth: isDesktop ? 360 : undefined }}>
      <Meta icon={<Users size={17} />} label="분량" value={r.servings ?? '-'} />
      <Meta icon={<Clock size={17} />} label="시간" value={r.cookMinutes ? `${r.cookMinutes}분` : '-'} />
      <Meta icon={<BarChart3 size={17} />} label="난이도" value={'★'.repeat(r.difficulty ?? 1)} />
    </div>
  )
  const ingredients = (
    <div style={{ padding: isDesktop ? 0 : '0 var(--pad)', maxWidth: isDesktop ? 460 : undefined }}>
      {r.ingredients.map((ing, i) => (
        <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '11px 0', borderBottom: '1px solid var(--border-soft)' }}>
          <span style={{ flex: 1, fontSize: 14, color: 'var(--text)' }}>
            {ing.name} {ing.amount && <span style={{ color: 'var(--text-faint)', fontSize: 13 }}>· {ing.amount}</span>}
          </span>
          {ing.coupangUrl && (
            <a className="chip warm" href={ing.coupangUrl} target="_blank" rel="nofollow noopener noreferrer" style={{ height: 30 }} onClick={() => track('coupang_click', { item_name: ing.name, link_type: 'partner', placement: 'recipe', recipe: r.slug })}><ShoppingCart size={13} /> 구매</a>
          )}
        </div>
      ))}
    </div>
  )
  const steps = (
    <div style={{ padding: isDesktop ? 0 : '0 var(--pad)', display: 'flex', flexDirection: 'column', gap: 14 }}>
      {r.steps.map((s) => (
        <div key={s.stepNo} style={{ display: 'flex', gap: 12 }}>
          <span style={{ flexShrink: 0, width: 26, height: 26, borderRadius: '50%', background: 'var(--brand-bg)', color: 'var(--on-tint-green)', display: 'grid', placeItems: 'center', fontSize: 13, fontWeight: 800 }}>{s.stepNo}</span>
          <div style={{ flex: 1, minWidth: 0 }}>
            <p style={{ margin: 0, fontSize: 14, color: 'var(--text)', lineHeight: 1.6, paddingTop: 3 }}>{s.body}</p>
            {s.imageUrl && <img src={s.imageUrl} alt={`${s.stepNo}단계 조리 사진`} loading="lazy" style={{ marginTop: 8, width: '100%', maxWidth: 420, borderRadius: 12, display: 'block' }} />}
          </div>
        </div>
      ))}
    </div>
  )
  const nutrition = (
    <div style={{ padding: isDesktop ? 0 : '0 var(--pad)' }}>
      {Object.keys(r.nutrition ?? {}).length > 0 && (
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 10 }}>
          {Object.entries(r.nutrition!).map(([k, v]) => <span key={k} style={{ fontSize: 12.5, background: 'var(--surface-alt)', borderRadius: 8, padding: '6px 10px', color: 'var(--text-muted)' }}>{k} {v}</span>)}
        </div>
      )}
      <p style={{ fontSize: 13, color: 'var(--text-muted)', margin: 0 }}>알러지 유발 성분: {r.allergenFlags.length ? r.allergenFlags.map(allergenLabel).join(', ') : '표기된 성분 없음'}</p>
    </div>
  )
  const reviews = r.reviews.length > 0 && (
    <div style={{ padding: isDesktop ? 0 : '0 var(--pad)', display: 'flex', flexDirection: 'column', gap: 10 }}>
      {r.reviews.map((rv, i) => (
        <div key={i} style={{ background: 'var(--surface-alt)', borderRadius: 12, padding: '12px 14px' }}>
          <div style={{ display: 'flex', gap: 2, marginBottom: 6, color: '#e0900f' }}>{Array.from({ length: rv.rating }).map((_, k) => <Star key={k} size={13} fill="#e0900f" />)}</div>
          <p style={{ margin: 0, fontSize: 13.5, color: 'var(--text)' }}>{rv.body}</p>
        </div>
      ))}
    </div>
  )
  const disclosure = hasCoupang && (
    <p style={{ margin: isDesktop ? '24px 0 0' : '24px var(--pad)', fontSize: 11, color: 'var(--text-faint)', lineHeight: 1.6, padding: '10px 12px', background: 'var(--surface-alt)', borderRadius: 8 }}>{AFFILIATE_DISCLOSURE}</p>
  )
  const scrapBtn = (
    <button className="btn ghost" onClick={onScrap}>
      <Bookmark size={18} fill={scrapped ? 'var(--brand)' : 'none'} color={scrapped ? 'var(--brand)' : 'currentColor'} /> {scrapped ? '스크랩됨' : '스크랩'}
    </button>
  )
  const mealSheet = showMeal && <AddToMealSheet recipeId={r.id} title={r.title} warn={conflicts.length ? conflicts.map(allergenLabel).join(', ') : undefined} onClose={() => setShowMeal(false)} onDone={setToast} />
  const toastEl = toast && <Toast msg={toast} onDone={() => setToast('')} />

  // ── 데스크탑(www): 좌 이미지(sticky) · 우 본문 단일 컬럼(제목~후기 좌측기준선 통일) [G1b] ──
  if (isDesktop) {
    const dh2: React.CSSProperties = { fontSize: 17, fontWeight: 800, margin: '32px 0 12px' }
    return (
      <div style={{ paddingTop: 8 }}>
        <button className="h-back" onClick={() => nav(-1)} aria-label="뒤로" style={{ background: 'none', border: 'none', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: 4, padding: '12px 0', fontSize: 14 }}>
          <ChevronLeft size={20} /> 목록으로
        </button>
        <div className="desk-detail">
          <div className="thumb limg" aria-hidden style={heroStyle}>{heroUrl ? '' : emojiFor(r.category)}</div>
          <div className="rinfo">
            <h1 style={{ fontSize: 26, margin: 0, letterSpacing: '-0.5px' }}>{r.title}</h1>
            <div style={{ display: 'flex', gap: 6, marginTop: 12, flexWrap: 'wrap' }}><StageBadge stage={r.monthStage} /><AllergyBadge count={r.allergenFlags.length} /></div>
            {r.summary && <p style={{ fontSize: 14.5, color: 'var(--text-muted)', margin: '14px 0 0', lineHeight: 1.6 }}>{r.summary}</p>}
            {warning}
            {metaRow}
            <div style={{ display: 'flex', gap: 10, maxWidth: 420, marginTop: 20 }}>{mealBtn}{scrapBtn}</div>
            <h2 style={dh2}>재료</h2>
            {ingredients}
            <h2 style={dh2}>조리 순서</h2>
            {steps}
            <h2 style={dh2}>영양 · 알러지 정보</h2>
            {nutrition}
            {reviews && <><h2 style={dh2}>후기</h2>{reviews}</>}
            {disclosure}
          </div>
        </div>
        <div style={{ height: 24 }} />
        {mealSheet}{toastEl}
      </div>
    )
  }

  // ── 모바일(app) ──
  return (
    <>
      <DetailHeader onBack={() => nav(-1)} scrapped={scrapped} onScrap={onScrap} />
      <div className="thumb" style={{ height: 220, borderRadius: 0, fontSize: 52, ...heroStyle }} aria-hidden>{heroUrl ? '' : emojiFor(r.category)}</div>
      <div style={{ padding: '16px var(--pad) 0' }}>
        <h1 style={{ fontSize: 20, margin: 0, color: 'var(--text)', letterSpacing: '-0.4px' }}>{r.title}</h1>
        <div style={{ display: 'flex', gap: 6, marginTop: 10, flexWrap: 'wrap' }}><StageBadge stage={r.monthStage} /><AllergyBadge count={r.allergenFlags.length} /></div>
        {r.summary && <p style={{ fontSize: 13.5, color: 'var(--text-muted)', margin: '12px 0 0', lineHeight: 1.6 }}>{r.summary}</p>}
      </div>
      {warning}
      {metaRow}
      <div style={{ display: 'flex', gap: 10, padding: '0 var(--pad)' }}>{mealBtn}{scrapBtn}</div>
      <Section title="재료">{ingredients}</Section>
      <Section title="조리 순서">{steps}</Section>
      <Section title="영양 · 알러지 정보">{nutrition}</Section>
      {reviews && <Section title="후기">{reviews}</Section>}
      {disclosure}
      <div style={{ height: 12 }} />
      {mealSheet}{toastEl}
    </>
  )
}

function Toast({ msg, onDone }: { msg: string; onDone: () => void }) {
  useEffect(() => { const t = setTimeout(onDone, 2200); return () => clearTimeout(t) }, [msg]) // eslint-disable-line
  return (
    <div role="status" style={{ position: 'fixed', left: '50%', bottom: 'calc(72px + env(safe-area-inset-bottom, 0px))', transform: 'translateX(-50%)', background: 'var(--text)', color: 'var(--surface)', fontSize: 13.5, fontWeight: 600, padding: '11px 18px', borderRadius: 22, boxShadow: '0 6px 20px rgba(0,0,0,0.22)', zIndex: 60, maxWidth: '90vw', textAlign: 'center' }}>{msg}</div>
  )
}

function DetailHeader({ onBack, scrapped, onScrap }: { onBack: () => void; scrapped?: boolean; onScrap?: () => void }) {
  return (
    <div className="headerbar">
      <button className="h-back" onClick={onBack} aria-label="뒤로"><ChevronLeft size={24} /></button>
      <span style={{ flex: 1 }} />
      {onScrap && (
        <button className="h-back" onClick={onScrap} aria-label={scrapped ? '스크랩 해제' : '스크랩'} aria-pressed={scrapped}>
          <Bookmark size={22} fill={scrapped ? 'var(--brand)' : 'none'} color={scrapped ? 'var(--brand)' : 'currentColor'} />
        </button>
      )}
    </div>
  )
}
function Meta({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div style={{ textAlign: 'center' }}>
      <div style={{ color: 'var(--text-muted)', display: 'flex', justifyContent: 'center' }}>{icon}</div>
      <div style={{ fontSize: 11, color: 'var(--text-faint)', margin: '4px 0 2px' }}>{label}</div>
      <div style={{ fontSize: 13.5, fontWeight: 700, color: 'var(--text)' }}>{value}</div>
    </div>
  )
}
function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section style={{ marginTop: 22 }}>
      <h2 style={{ fontSize: 15.5, fontWeight: 800, color: 'var(--text)', margin: '0 var(--pad) 10px' }}>{title}</h2>
      {children}
    </section>
  )
}
