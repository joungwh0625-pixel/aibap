import { Link } from 'react-router-dom'
import type { Recipe } from '../data/types'
import { stageLabel } from '../data/constants'
import { Thumb } from './ui'

// button→Link(실제 <a href>) 전환 [R5a #3] — 크롤러가 따라갈 내부 링크·앵커텍스트 확보. 스타일은 기존 클래스 그대로.

export function CardH({ recipe }: { recipe: Recipe }) {
  return (
    <Link className="card-h" to={`/recipe/${recipe.slug}`}>
      <Thumb recipe={recipe} />
      <p className="t-title">{recipe.title}</p>
      <p className="t-sub">{stageLabel(recipe.monthStage)}{recipe.cookMinutes ? ` · ${recipe.cookMinutes}분` : ''}</p>
    </Link>
  )
}

export function CardG({ recipe }: { recipe: Recipe }) {
  return (
    <Link className="card-g" to={`/recipe/${recipe.slug}`}>
      <Thumb recipe={recipe} />
      <p className="t-title">{recipe.title}</p>
      <p className="t-sub">{stageLabel(recipe.monthStage)}{recipe.cookMinutes ? ` · ${recipe.cookMinutes}분` : ''}</p>
    </Link>
  )
}

export function DeskCard({ recipe }: { recipe: Recipe }) {
  return (
    <Link className="desk-card" to={`/recipe/${recipe.slug}`}>
      <Thumb recipe={recipe} />
      <p className="t-title">{recipe.title}</p>
      <p className="t-sub">{stageLabel(recipe.monthStage)}{recipe.cookMinutes ? ` · ${recipe.cookMinutes}분` : ''}</p>
    </Link>
  )
}

export function RankRow({ recipe, rank }: { recipe: Recipe; rank: number }) {
  return (
    <Link className="rank-row" to={`/recipe/${recipe.slug}`}>
      <span className="num">{rank}</span>
      <Thumb recipe={recipe} warm={rank % 2 === 0} />
      <span style={{ flex: 1 }}>
        <p className="t-title">{recipe.title}</p>
        <p className="t-sub">{stageLabel(recipe.monthStage)} · 조회 {recipe.viewCount.toLocaleString()}</p>
      </span>
    </Link>
  )
}

export function ListRow({ recipe }: { recipe: Recipe }) {
  return (
    <Link className="list-row" to={`/recipe/${recipe.slug}`}>
      <Thumb recipe={recipe} />
      <span style={{ flex: 1 }}>
        <p className="t-title">{recipe.title}</p>
        <p className="t-sub">{stageLabel(recipe.monthStage)}{recipe.summary ? ` · ${recipe.summary}` : recipe.cookMinutes ? ` · ${recipe.cookMinutes}분` : ''}</p>
      </span>
    </Link>
  )
}
