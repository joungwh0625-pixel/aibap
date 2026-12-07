import { useEffect, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { supabase } from '../../lib/supabase'

// 레시피 통계 드릴다운 [GH 7/17] — 스크랩·식단담김 전체 표, 행 클릭=레시피 편집
type Row = { id: string; title: string; is_published: boolean; scraps: number; plans: number }

export default function RecipeStats() {
  const nav = useNavigate()
  const [sp, setSp] = useSearchParams()
  const metric = sp.get('m') === 'plan' ? 'plan' : 'scrap'
  const [rows, setRows] = useState<Row[] | null>(null)

  useEffect(() => {
    let a = true
    supabase.rpc('admin_recipe_stats').then(({ data }) => a && setRows((data ?? []) as Row[]))
    return () => { a = false }
  }, [])

  const sorted = rows ? [...rows].sort((a, b) => (metric === 'scrap' ? b.scraps - a.scraps : b.plans - a.plans)) : null

  return (
    <>
      <div className="adm-head">
        <h1 className="adm-title">레시피 통계</h1>
        <div style={{ display: 'flex', background: 'var(--surface-alt)', borderRadius: 10, padding: 3 }} role="tablist">
          {([['scrap', '스크랩'], ['plan', '식단 담김']] as const).map(([k, label]) => (
            <button key={k} role="tab" aria-selected={metric === k}
              onClick={() => { const n = new URLSearchParams(sp); n.set('m', k); setSp(n, { replace: true }) }}
              style={{ border: 'none', borderRadius: 8, padding: '6px 16px', fontSize: 13, fontWeight: 700, background: metric === k ? 'var(--surface)' : 'none', color: metric === k ? 'var(--text)' : 'var(--text-faint)' }}>
              {label}
            </button>
          ))}
        </div>
      </div>
      <table className="adm-table">
        <thead><tr><th style={{ width: 40 }}>#</th><th>레시피</th><th>상태</th><th>스크랩</th><th>식단 담김</th></tr></thead>
        <tbody>
          {(sorted ?? []).map((r, i) => (
            <tr key={r.id}>
              <td style={{ color: 'var(--text-faint)' }}>{i + 1}</td>
              <td><button className="adm-link" onClick={() => nav(`/admin/recipes/${r.id}`)}>{r.title}</button></td>
              <td>{r.is_published ? <span className="adm-pill ok">공개</span> : <span className="adm-pill">비공개</span>}</td>
              <td style={{ fontWeight: metric === 'scrap' ? 800 : 400 }}>{r.scraps}</td>
              <td style={{ fontWeight: metric === 'plan' ? 800 : 400 }}>{r.plans}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {sorted && sorted.length === 0 && <p style={{ color: 'var(--text-faint)', padding: 20 }}>레시피가 없어요.</p>}
      <div style={{ height: 30 }} />
    </>
  )
}
