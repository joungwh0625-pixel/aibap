import { useEffect, useState } from 'react'
import { Plus, Trash2, Pencil, Pin } from 'lucide-react'
import { supabase } from '../../lib/supabase'

// S5 공지 — 핀 1건은 홈 상단 띠 노출(#9)
interface Notice { id?: string; title: string; body: string; isPinned: boolean; publishedAt?: string | null }
type Row = Record<string, any>
const toN = (r: Row): Notice => ({ id: r.id, title: r.title, body: r.body, isPinned: r.is_pinned, publishedAt: r.published_at })

export default function NoticeAdmin() {
  const [rows, setRows] = useState<Notice[] | null>(null)
  const [edit, setEdit] = useState<Notice | null>(null)
  const [err, setErr] = useState('')
  const reload = () => supabase.from('notices').select('*').order('created_at', { ascending: false }).then(({ data }) => setRows((data ?? []).map(toN)))
  useEffect(() => { reload() }, [])

  const save = async (n: Notice, publish?: boolean) => {
    const row = { title: n.title, body: n.body, is_pinned: n.isPinned, published_at: publish === undefined ? (n.publishedAt ?? null) : publish ? new Date().toISOString() : null }
    const { error } = n.id ? await supabase.from('notices').update(row).eq('id', n.id) : await supabase.from('notices').insert(row)
    setErr(error?.message ?? '')
    if (!error) { setEdit(null); reload() }
  }
  const del = async (n: Notice) => {
    if (!confirm(`'${n.title}' 공지를 삭제할까요?`)) return
    await supabase.from('notices').delete().eq('id', n.id!)
    reload()
  }

  return (
    <>
      <div className="adm-head">
        <h1 className="adm-title">공지사항</h1>
        <button className="btn" style={{ width: 'auto', padding: '0 18px', height: 40, marginLeft: 'auto' }} onClick={() => setEdit({ title: '', body: '', isPinned: false })}><Plus size={16} /> 새 공지</button>
      </div>
      {err && <div className="adm-err">{err}</div>}
      <p className="adm-hint" style={{ margin: '0 0 14px' }}>핀 공지 최신 1건은 홈 상단 띠로 노출돼요. 발행 전엔 사용자에게 보이지 않아요.</p>
      <table className="adm-table">
        <thead><tr><th>제목</th><th>핀</th><th>상태</th><th /></tr></thead>
        <tbody>
          {(rows ?? []).map((n) => (
            <tr key={n.id} style={{ opacity: n.publishedAt ? 1 : 0.55 }}>
              <td>{n.title}</td>
              <td><button className={`adm-pill ${n.isPinned ? 'warm' : ''}`} onClick={() => save({ ...n, isPinned: !n.isPinned })}><Pin size={12} /> {n.isPinned ? '핀' : '–'}</button></td>
              <td><button className={`adm-pill ${n.publishedAt ? 'ok' : ''}`} onClick={() => save(n, !n.publishedAt)}>{n.publishedAt ? '발행' : '비공개'}</button></td>
              <td style={{ whiteSpace: 'nowrap' }}>
                <button className="adm-ic" onClick={() => setEdit(n)} aria-label="편집"><Pencil size={14} /></button>
                <button className="adm-ic danger" onClick={() => del(n)} aria-label="삭제"><Trash2 size={15} /></button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {rows?.length === 0 && <p style={{ color: 'var(--text-faint)', padding: 20 }}>공지가 없어요.</p>}

      {edit && (
        <div className="modal-overlay" onClick={() => setEdit(null)}>
          <div className="modal-card" role="dialog" aria-modal="true" aria-label="공지 편집" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 560 }}>
            <h2 style={{ fontSize: 16, fontWeight: 800, margin: '0 0 14px' }}>{edit.id ? '공지 편집' : '새 공지'}</h2>
            <div className="adm-form" style={{ gridTemplateColumns: '1fr' }}>
              <label>제목 <input value={edit.title} onChange={(e) => setEdit({ ...edit, title: e.target.value })} /></label>
              <label>내용
                <textarea value={edit.body} onChange={(e) => setEdit({ ...edit, body: e.target.value })} rows={7}
                  style={{ width: '100%', marginTop: 6, border: '1px solid var(--border-strong)', borderRadius: 9, padding: 10, fontSize: 13.5, resize: 'vertical' }} />
              </label>
              <label className="adm-check"><input type="checkbox" checked={edit.isPinned} onChange={(e) => setEdit({ ...edit, isPinned: e.target.checked })} /> 홈 상단 핀</label>
            </div>
            <div style={{ display: 'flex', gap: 8, marginTop: 16 }}>
              <button className="btn ghost" style={{ flex: 1 }} onClick={() => setEdit(null)}>취소</button>
              <button className="btn" style={{ flex: 1 }} disabled={!edit.title.trim() || !edit.body.trim()} onClick={() => save(edit)}>저장</button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
