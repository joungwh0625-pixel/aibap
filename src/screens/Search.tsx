import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ChevronLeft, Search as SearchIcon, SearchX, X } from 'lucide-react'
import type { Recipe } from '../data/types'
import { searchRecipes, getRecentSearches, pushRecentSearch, clearRecentSearches, POPULAR_TERMS, getPopularTerms, recordSearch } from '../lib/db'
import { ListRow } from '../components/RecipeCards'
import { EmptyState } from '../components/ui'
import { track } from '../lib/ga'

export default function Search() {
  const nav = useNavigate()
  const inputRef = useRef<HTMLInputElement>(null)
  const [q, setQ] = useState('')
  const [results, setResults] = useState<Recipe[] | null>(null)
  const [recent, setRecent] = useState<string[]>(getRecentSearches())
  const [popular, setPopular] = useState<string[]>(POPULAR_TERMS) // 자동 집계(7일) 로드, 폴백=기본값 [R4c]
  const gen = useRef(0)
  useEffect(() => { let a = true; getPopularTerms().then((t) => a && setPopular(t)); return () => { a = false } }, [])

  const run = async (term: string) => {
    const t = term.trim()
    setQ(term)
    const my = ++gen.current // [G1-C7] 세대 토큰 — 뒤늦게 끝난 이전 요청이 결과를 덮지 못하게
    if (!t) { setResults(null); return }
    pushRecentSearch(t)
    recordSearch(t) // 인기 집계용(익명 term만) [R4c]
    track('search', { search_term: t.slice(0, 60) })
    setRecent(getRecentSearches())
    const res = await searchRecipes(t)
    if (my === gen.current) setResults(res)
  }

  return (
    <>
      <div className="headerbar">
        <button className="h-back" onClick={() => nav(-1)} aria-label="뒤로"><ChevronLeft size={24} /></button>
        <form style={{ flex: 1 }} onSubmit={(e) => { e.preventDefault(); run(q) }}>
          <div className="search-pill" style={{ background: 'var(--surface-alt)' }}>
            <SearchIcon size={16} />
            <input
              ref={inputRef}
              value={q}
              autoFocus
              onChange={(e) => setQ(e.target.value)}
              placeholder="요리·재료 검색"
              style={{ flex: 1, border: 'none', background: 'none', fontSize: 14, color: 'var(--text)', outline: 'none' }}
              aria-label="검색어"
            />
            {q && <button type="button" onClick={() => run('')} aria-label="지우기" style={{ background: 'none', border: 'none', color: 'var(--text-faint)', display: 'flex' }}><X size={16} /></button>}
          </div>
        </form>
      </div>

      {results === null ? (
        <>
          <div style={{ padding: '18px var(--pad) 6px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-muted)' }}>최근 검색어</span>
            {recent.length > 0 && (
              <button onClick={() => { clearRecentSearches(); setRecent([]) }} style={{ background: 'none', border: 'none', color: 'var(--text-faint)', fontSize: 12 }}>전체삭제</button>
            )}
          </div>
          {recent.length ? (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, padding: '2px var(--pad)' }}>
              {recent.map((t) => <button key={t} className="chip" onClick={() => run(t)}>{t}</button>)}
            </div>
          ) : (
            <p style={{ padding: '2px var(--pad)', color: 'var(--text-faint)', fontSize: 13 }}>최근 검색 기록이 없어요.</p>
          )}

          <div style={{ padding: '20px var(--pad) 6px', fontSize: 13, fontWeight: 700, color: 'var(--text-muted)' }}>인기 검색어 <span style={{ fontWeight: 500, color: 'var(--text-faint)', fontSize: 11.5 }}>· 최근 7일 검색 기준</span></div>
          <div className="list">
            {popular.map((t, i) => (
              <button key={t} className="list-row" style={{ padding: '11px 0' }} onClick={() => run(t)}>
                <span style={{ width: 18, color: 'var(--brand)', fontWeight: 800, textAlign: 'center' }}>{i + 1}</span>
                <span style={{ fontSize: 14, color: 'var(--text)' }}>{t}</span>
              </button>
            ))}
          </div>
        </>
      ) : results.length ? (
        <div className="list">{results.map((r) => <ListRow key={r.slug} recipe={r} />)}</div>
      ) : (
        <EmptyState icon={<SearchX size={40} />} title={`'${q}' 검색 결과가 없어요`} sub="다른 재료나 요리명으로 검색해 보세요." />
      )}
    </>
  )
}
