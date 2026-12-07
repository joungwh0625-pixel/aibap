import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Snowflake, FlaskConical, ChevronRight, ChevronLeft, CalendarDays, Soup, Calculator } from 'lucide-react'
import type { Recipe } from '../../data/types'
import { listRecipes } from '../../lib/db'
import { useCategories, rootsOf } from '../../lib/categories'
import { useChild } from '../../lib/childStore'
import { roadmapGroups } from '../../data/allergyRoadmap'
import { Thumb } from '../../components/ui'
import { useMeta } from '../../lib/meta'

// 토핑이유식 가이드 — SEO 랜딩 [토핑 3단계, 위스키 승인 7/18]
// 죽이유식 대비 차이 · 상차림 구조(베이스+NEW+곁들임) · 3일 테스트 · 큐브 보관 · 실레시피 연결

const STEPS = [
  { t: '베이스 죽', d: '통과한 곡류로 끓인 죽(쌀죽 베이스 등). 매일의 바탕이 되는 한 그릇이에요.' },
  { t: 'NEW 재료 큐브 1개', d: '이번에 테스트하는 새 재료. 하루 1큐브부터, 오전에 올려 주세요.' },
  { t: '통과한 재료 곁들임', d: '이미 안전 확인이 끝난 토핑 큐브 하나를 곁들여 영양과 맛 경험을 넓혀요.' },
]
const CUBE_RULES = [
  ['얼리기', '조리한 재료를 큐브틀(15~30ml)에 소분해 냉동해요. 완전히 얼면 지퍼백에 옮겨 담고 이름·날짜를 적어요.'],
  ['보관 기간', '냉동 1~2주 안에 사용하는 걸 권장해요. 오래 두면 맛과 질감이 떨어져요.'],
  ['해동·데우기', '먹기 전 냉장 해동 후 중탕이나 전자레인지로 충분히 데우고, 온도를 꼭 확인해요.'],
  ['재냉동 금지', '한 번 해동한 큐브는 다시 얼리지 않아요. 남으면 버리는 게 안전해요.'],
]

export default function ToppingGuide() {
  const nav = useNavigate()
  const child = useChild()
  const cats = useCategories()
  const cubeCatId = cats ? rootsOf(cats).find((c) => c.name === '큐브' && c.isActive)?.id : null
  useMeta({
    title: '토핑이유식 가이드 — 큐브 만들기부터 알러지 테스트까지 | 아이밥',
    description: '토핑이유식은 베이스 죽에 재료 큐브를 올리는 방식이에요. 죽이유식과의 차이, 하루 상차림 구성, 큐브 냉동 보관 규칙, 새 재료 3일 알러지 테스트 방법까지 한 번에 정리했어요.',
    path: '/tools/topping-guide',
  })
  return (
    <div className="tool-page">
      {/* 뒤로가기 헤더 — 로드맵과 동일 패턴 [GH 7/18 #3] */}
      <div className="headerbar">
        <button className="h-back" onClick={() => (history.length > 1 ? nav(-1) : nav('/'))} aria-label="뒤로"><ChevronLeft size={24} /></button>{/* 검색 직유입(히스토리 無)이면 홈으로 [G1 P2] */}
        <span className="h-title">토핑이유식 가이드</span>
      </div>
      <h1 className="tool-title"><Soup size={22} style={{ color: 'var(--brand)', verticalAlign: '-4px' }} /> 토핑이유식 가이드</h1>
      <p className="tool-lead">
        토핑이유식은 <b>베이스 죽 위에 재료별 큐브를 올려 주는</b> 방식이에요. 재료를 한 그릇에 섞어 끓이는 죽이유식과 달리
        재료가 하나씩 분리되어 있어서, <b>새 재료 알러지 테스트가 훨씬 쉽고 명확</b>해요. 반응이 나타나도 어떤 재료 때문인지 바로 알 수 있거든요.
      </p>

      <h2 className="tool-h2">죽이유식과 뭐가 다른가요?</h2>
      <div className="tool-card">
        <p style={{ margin: '0 0 8px' }}><b>죽이유식</b> · 재료를 죽에 섞어 함께 끓여요. 조리는 한 번에 끝나지만, 새 재료를 더할 때마다 죽을 새로 끓여야 하고 반응이 생기면 원인 재료를 가리기 어려워요.</p>
        <p style={{ margin: 0 }}><b>토핑이유식</b> · 베이스 죽과 재료 큐브를 따로 만들어 조합해요. 큐브를 한 번에 만들어 얼려 두면 매일 꺼내 데우기만 하면 되고, <b>새 재료는 큐브 1개만 더하면 테스트 끝</b>이에요.</p>
      </div>

      <h2 className="tool-h2">하루 상차림 구성</h2>
      {STEPS.map((s, i) => (
        <div key={s.t} className="tool-card" style={{ display: 'flex', gap: 12, alignItems: 'flex-start' }}>
          <span style={{ flexShrink: 0, width: 26, height: 26, borderRadius: '50%', background: 'var(--brand-bg)', color: 'var(--brand)', fontWeight: 900, fontSize: 13.5, display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>{i + 1}</span>
          <p style={{ margin: 0, fontSize: 13.5, lineHeight: 1.6 }}><b>{s.t}</b><br />{s.d}</p>
        </div>
      ))}
      <p style={{ fontSize: 12.5, color: 'var(--text-muted)', margin: '6px 0 0' }}>
        곡류(쌀·찹쌀·오트밀·보리)를 새로 테스트하는 날은 베이스 죽 자체가 새 재료예요. 이때는 죽 + 통과한 토핑 하나로 차려요.
      </p>

      <h2 className="tool-h2">새 재료 3일 테스트, 이렇게 해요</h2>
      <div className="tool-card">
        <p style={{ margin: '0 0 6px' }}>① 새 재료는 <b>한 번에 하나만</b>, 하루 1큐브부터 시작해요.</p>
        <p style={{ margin: '0 0 6px' }}>② <b>오전에</b> 급여해요 — 반응이 나타나도 낮 동안 살필 수 있고, 병원 가기도 쉬워요.</p>
        <p style={{ margin: '0 0 6px' }}>③ <b>3일간 같은 재료를 이어서</b> 주며 피부 발진·구토·설사·보챔을 관찰해요.</p>
        <p style={{ margin: 0 }}>④ 이상 반응이 있으면 급여를 멈추고 소아과와 상의해요. 괜찮았다면 통과 — 곁들임 토핑으로 자유롭게 써요.</p>
      </div>
      <div className="tr-ctas" style={{ marginTop: 10 }}>
        <Link className="btn" style={ctaStyle} to={child ? '/roadmap' : '/tools/allergy-roadmap'}><FlaskConical size={15} /> 재료 도입 순서 보기</Link>
        {child && <Link className="btn ghost" style={ctaStyle} to="/roadmap">초기 식단표 자동 생성 <ChevronRight size={15} /></Link>}
      </div>
      <p style={{ fontSize: 12.5, color: 'var(--text-faint)', margin: '6px 0 0' }}>
        아이밥의 알러지 로드맵은 이 3일 원칙 그대로 테스트를 기록하고, 초기 식단표를 <b>베이스 죽+NEW 큐브+곁들임</b> 구성으로 자동으로 짜 줘요.
      </p>

      <h2 className="tool-h2"><Snowflake size={17} style={{ verticalAlign: '-3px', color: 'var(--brand)' }} /> 큐브 만들기·보관 규칙</h2>
      {CUBE_RULES.map(([t, d]) => (
        <div key={t} className="tool-card" style={{ padding: '12px 14px' }}>
          <p style={{ margin: 0, fontSize: 13.5, lineHeight: 1.6 }}><b>{t}</b> · {d}</p>
        </div>
      ))}

      <h2 className="tool-h2">무엇부터 시작하나요?</h2>
      <p style={{ fontSize: 13.5, lineHeight: 1.7, margin: '0 0 8px' }}>
        보통 <b>곡류(쌀미음·쌀죽)</b>로 시작해 고기·채소·과일 순으로 넓혀 가요. 초기(4~6개월) 도입 순서 예시:
      </p>
      <div className="tool-card">
        {roadmapGroups('early').map((g) => (
          <p key={g.group} style={{ margin: '0 0 6px', fontSize: 13.5, lineHeight: 1.6 }}>
            <b>{g.group}</b> · {g.foods.map((f) => f.name).join(' → ')}
          </p>
        ))}
      </div>

      <BaseAndCubes cubeCatId={cubeCatId ?? null} />

      {!child && (
        <div className="tool-card" style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
          <CalendarDays size={20} style={{ color: 'var(--brand)', flexShrink: 0 }} />
          <p style={{ margin: 0, fontSize: 13.5 }}>아이를 등록하면 테스트 기록과 식단표가 자동으로 이어져요. <Link to="/onboarding" className="tool-link" style={{ display: 'inline' }}>아이 등록하기</Link></p>
        </div>
      )}
      <div className="tr-ctas" style={{ marginTop: 4 }}>
        <Link className="btn ghost" style={ctaStyle} to="/tools/baby-food-stage"><Calculator size={15} /> 이유식 시기 계산기</Link>
      </div>

      <p className="tool-disclaimer">
        ⓘ 이 가이드는 일반적인 정보이며 아기마다 발달과 알러지 위험이 달라요. 진행 속도와 재료 선택은 아기의 상태를 보며 조절하고,
        가족력이 있거나 반응이 의심되면 소아과 전문의와 상의하세요.
      </p>
    </div>
  )
}

/** 베이스 4종 + 인기 큐브 — 실콘텐츠 내부링크(전환·SEO) */
function BaseAndCubes({ cubeCatId }: { cubeCatId: string | null }) {
  const [list, setList] = useState<Recipe[] | null>(null)
  useEffect(() => {
    let a = true
    listRecipes({ category: '큐브', sort: 'popular' }).then((r) => a && setList(r))
    return () => { a = false }
  }, [])
  if (!list?.length) return null // 헤딩 포함 통째 미렌더(빈 섹션 방지) [G1 P2]
  const bases = list.filter((r) => r.slug.endsWith('-porridge-base'))
  const cubes = list.filter((r) => !r.slug.endsWith('-porridge-base')).slice(0, 6)
  return (
    <>
      <h2 className="tool-h2">베이스 죽·토핑 큐브 레시피</h2>
      <div className="tool-recipes">
        {[...bases, ...cubes].map((r) => (
          <Link key={r.slug} className="tool-recipe" to={`/recipe/${r.slug}`}>
            <Thumb recipe={r} className="sm" />
            <span>{r.title}</span>
          </Link>
        ))}
      </div>
      {cubeCatId && <Link to={`/explore?cat=${cubeCatId}`} className="tool-link">큐브 레시피 전체 보기 <ChevronRight size={13} /></Link>}
    </>
  )
}

const ctaStyle: React.CSSProperties = { width: 'auto', padding: '0 16px', height: 40, textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 13.5 }
