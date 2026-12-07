import { useEffect, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { ChevronLeft, ShoppingCart, Check, Search as SearchIcon, CalendarDays } from 'lucide-react'
import { useAuth, useAuthReady } from '../lib/authStore'
import { getActiveChildId, useChild } from '../lib/childStore'
import { useIsDesktop } from '../lib/useIsDesktop'
import { weekStartOf, weekLabel } from '../lib/week'
import { getShoppingList, type ShopItem } from '../lib/mealPlan'
import { AffiliateNote, EmptyState, Skeleton } from '../components/ui'
import { useMeta } from '../lib/meta'
import { track } from '../lib/ga'

const coupangSearch = (name: string) => `https://www.coupang.com/np/search?component=&q=${encodeURIComponent(name)}`

export default function Shopping() {
  useMeta({ noindex: true }) // 개인 화면 — 색인 금지 [최종QC P2]
  const nav = useNavigate()
  const [sp] = useSearchParams()
  const session = useAuth()
  const ready = useAuthReady()
  const child = useChild()
  const isDesktop = useIsDesktop()
  const rawWeek = sp.get('week') || weekStartOf()
  const week = /^\d{4}-\d{2}-\d{2}$/.test(rawWeek) ? weekStartOf(rawWeek) : weekStartOf() // ?week 검증·월요일 정규화 [최종QC P2]
  const childId = getActiveChildId()

  const [items, setItems] = useState<ShopItem[] | null>(null)
  const [err, setErr] = useState(false)
  const [checked, setChecked] = useState<Set<string>>(new Set())
  const ckey = `aibap.shopcheck.${childId}.${week}`

  useEffect(() => {
    try { setChecked(new Set(JSON.parse(localStorage.getItem(ckey) || '[]'))) } catch { setChecked(new Set()) }
  }, [ckey])
  useEffect(() => {
    let alive = true
    if (!childId) { setItems([]); return }
    setItems(null)
    getShoppingList(childId, week).then((r) => { if (!alive) return; setErr(r === null); setItems(r ?? []) }) // 실패≠빈 목록 [최종QC ★]
    return () => { alive = false }
  }, [childId, week])

  const toggle = (name: string) => {
    setChecked((cur) => {
      const n = new Set(cur); if (n.has(name)) n.delete(name); else n.add(name)
      try { localStorage.setItem(ckey, JSON.stringify([...n])) } catch { /* noop */ }
      return n
    })
  }

  const header = (
    <div className="headerbar">
      <button className="h-back" onClick={() => nav('/meal-plan')} aria-label="뒤로"><ChevronLeft size={24} /></button>
      <h1 className="h-title">이번 주 장보기</h1>
    </div>
  )

  if (!ready) return <>{header}<div style={{ padding: 40, textAlign: 'center', color: 'var(--text-faint)' }}>불러오는 중…</div></>
  if (!session) return <>{header}<EmptyState icon={<ShoppingCart size={40} />} title="로그인이 필요해요" /></>
  if (!child) return <>{header}<EmptyState icon={<CalendarDays size={40} />} title="아이 정보를 등록해 주세요" /></>

  const hasCoupang = (items ?? []).some((i) => i.coupangUrl)

  return (
    <div style={isDesktop ? { maxWidth: 640, margin: '0 auto' } : undefined}>
      {header}
      <p style={{ padding: '10px var(--pad) 4px', fontSize: 12.5, color: 'var(--text-faint)' }}>
        {weekLabel(week)} 식단 재료{items ? ` · ${items.length}종` : ''}
      </p>

      {items === null ? (
        <div className="list">{[0, 1, 2, 3].map((i) => <Skeleton key={i} h={54} style={{ margin: '8px 0' }} />)}</div>
      ) : items.length === 0 ? (
        (err
          ? <EmptyState icon={<ShoppingCart size={40} />} title="장보기 목록을 불러오지 못했어요" sub="네트워크 확인 후 새로고침해 주세요." />
          : <EmptyState icon={<ShoppingCart size={40} />} title="담긴 식단이 없어요" sub="식단표에서 레시피를 담으면 재료가 모여요." />)
      ) : (
        <div className="list">
          {items.map((it) => {
            const on = checked.has(it.name)
            return (
              <div key={it.name} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '12px 0', borderBottom: '1px solid var(--border-soft)' }}>
                <button role="checkbox" aria-checked={on} aria-label={it.name} onClick={() => toggle(it.name)}
                  style={{ width: 26, height: 26, borderRadius: 7, border: on ? 'none' : '2px solid #9aa4af', background: on ? 'var(--brand)' : 'none', display: 'grid', placeItems: 'center', flexShrink: 0 }}>
                  {on && <Check size={16} color="#fff" />}
                </button>
                <span style={{ flex: 1, opacity: on ? 0.5 : 1 }}>
                  <span style={{ display: 'block', fontSize: 14.5, fontWeight: 600, color: 'var(--text)', textDecoration: on ? 'line-through' : 'none' }}>{it.name}</span>
                  <span style={{ display: 'block', fontSize: 12, color: 'var(--text-faint)', marginTop: 2 }}>{it.count}회 사용 예정{it.amounts.length ? ` · 회당 ${it.amounts.join(', ')}` : ''}</span>
                </span>
                {it.coupangUrl ? (
                  <a className="chip warm" href={it.coupangUrl} target="_blank" rel="nofollow noopener noreferrer" style={{ height: 36 }} onClick={() => track('coupang_click', { item_name: it.name, link_type: 'partner', placement: 'shopping' })}><ShoppingCart size={14} /> 구매</a>
                ) : (
                  <a className="chip" href={coupangSearch(it.name)} target="_blank" rel="nofollow noopener noreferrer" style={{ height: 36 }} onClick={() => track('coupang_click', { item_name: it.name, link_type: 'search', placement: 'shopping' })}><SearchIcon size={14} /> 검색</a>
                )}
              </div>
            )
          })}
        </div>
      )}

      {hasCoupang && <AffiliateNote />}
      <div style={{ height: 20 }} />
    </div>
  )
}
