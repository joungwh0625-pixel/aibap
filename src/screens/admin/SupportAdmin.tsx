import { useEffect, useState } from 'react'
import { Plus, Trash2, Check, MessageCircleQuestion } from 'lucide-react'
import { supabase } from '../../lib/supabase'

// S6 고객센터 어드민 — FAQ CRUD + 1:1 문의 답변(RPC admin_answer_inquiry)
type Row = Record<string, any>

export default function SupportAdmin() {
  return (
    <>
      <h1 className="adm-title">고객센터</h1>
      <Inquiries />
      <Faqs />
    </>
  )
}

function Inquiries() {
  const [rows, setRows] = useState<Row[] | null>(null)
  const [open, setOpen] = useState<string | null>(null)
  const [answer, setAnswer] = useState('')
  const [err, setErr] = useState('')
  const [waiting, setWaiting] = useState<number | null>(null)
  // 미답변 우선 정렬 — 오래된 미답변이 리스트 밖으로 밀려 누락되는 사고 차단 [G1 #11]
  const reload = () => {
    supabase.from('inquiries').select('*').order('answered_at', { ascending: true, nullsFirst: true }).order('created_at', { ascending: false }).limit(200).then(({ data }) => setRows(data ?? []))
    supabase.from('inquiries').select('id', { count: 'exact', head: true }).is('answered_at', null).then(({ count }) => setWaiting(count ?? 0))
  }
  useEffect(() => { reload() }, [])

  const submit = async (id: string) => {
    if (!answer.trim()) return
    const { error } = await supabase.rpc('admin_answer_inquiry', { p_id: id, p_answer: answer.trim() })
    setErr(error?.message ?? '')
    if (!error) { setOpen(null); setAnswer(''); reload() }
  }
  return (
    <>
      <h2 className="adm-sub">1:1 문의 {(waiting ?? 0) > 0 && <span className="badge-warn">{waiting}건 대기</span>}</h2>
      {err && <div className="adm-err">{err}</div>}
      <table className="adm-table">
        <thead><tr><th>제목</th><th>접수일</th><th>상태</th><th /></tr></thead>
        <tbody>
          {(rows ?? []).map((r) => (
            <tr key={r.id}>
              <td>{r.title}</td>
              <td style={{ fontSize: 12 }}>{String(r.created_at).slice(0, 10)}</td>
              <td>{r.answered_at ? <span className="adm-pill ok">답변완료</span> : <span className="adm-pill warm">대기</span>}</td>
              <td><button className="adm-ic" onClick={() => { setOpen(open === r.id ? null : r.id); setAnswer(r.answer ?? '') }} aria-label="답변"><MessageCircleQuestion size={15} /></button></td>
            </tr>
          ))}
        </tbody>
      </table>
      {rows?.length === 0 && <p style={{ color: 'var(--text-faint)', padding: 16 }}>문의가 없어요.</p>}
      {open && (() => {
        const r = rows?.find((x) => x.id === open)
        if (!r) return null
        return (
          <div className="adm-cat" style={{ marginTop: 12 }}>
            <div className="adm-cat-name">{r.title}</div>
            <p style={{ fontSize: 13.5, color: 'var(--text-muted)', whiteSpace: 'pre-line', margin: '8px 0 12px' }}>{r.body}</p>
            <textarea value={answer} onChange={(e) => setAnswer(e.target.value)} rows={4} placeholder="답변 내용"
              style={{ width: '100%', border: '1px solid var(--border-strong)', borderRadius: 9, padding: 10, fontSize: 13.5, resize: 'vertical' }} />
            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 8 }}>
              <button className="btn" style={{ width: 160 }} disabled={!answer.trim()} onClick={() => submit(r.id)}><Check size={16} /> 답변 저장</button>
            </div>
          </div>
        )
      })()}
    </>
  )
}

function Faqs() {
  const [rows, setRows] = useState<Row[] | null>(null)
  const [adding, setAdding] = useState(false)
  const [q, setQ] = useState('')
  const [a, setA] = useState('')
  const reload = () => supabase.from('faqs').select('*').order('sort').then(({ data }) => setRows(data ?? []))
  useEffect(() => { reload() }, [])

  const add = async () => {
    if (!q.trim() || !a.trim()) return
    await supabase.from('faqs').insert({ question: q.trim(), answer: a.trim(), sort: rows?.length ?? 0 })
    setQ(''); setA(''); setAdding(false); reload()
  }
  const del = async (id: string, question: string) => {
    if (!confirm(`FAQ '${question}'를 삭제할까요?`)) return
    await supabase.from('faqs').delete().eq('id', id)
    reload()
  }

  return (
    <>
      <h2 className="adm-sub" style={{ marginTop: 30 }}>FAQ <button className="adm-add" style={{ marginLeft: 10 }} onClick={() => setAdding(true)}><Plus size={13} /> 추가</button></h2>
      {adding && (
        <div className="adm-cat">
          <input style={{ width: '100%', height: 38, border: '1px solid var(--border-strong)', borderRadius: 9, padding: '0 10px', fontSize: 13.5 }} value={q} onChange={(e) => setQ(e.target.value)} placeholder="질문" />
          <textarea style={{ width: '100%', marginTop: 8, border: '1px solid var(--border-strong)', borderRadius: 9, padding: 10, fontSize: 13.5, resize: 'vertical' }} rows={3} value={a} onChange={(e) => setA(e.target.value)} placeholder="답변" />
          <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 8 }}>
            <button className="btn ghost" style={{ width: 100 }} onClick={() => setAdding(false)}>취소</button>
            <button className="btn" style={{ width: 100 }} disabled={!q.trim() || !a.trim()} onClick={add}>추가</button>
          </div>
        </div>
      )}
      {(rows ?? []).map((f) => (
        <div key={f.id} className="adm-cat" style={{ marginBottom: 10 }}>
          <div style={{ display: 'flex', gap: 8 }}>
            <div style={{ flex: 1 }}>
              <div className="adm-cat-name">Q. {f.question}</div>
              <p style={{ fontSize: 13, color: 'var(--text-muted)', whiteSpace: 'pre-line', margin: '6px 0 0' }}>{f.answer}</p>
            </div>
            <button className="adm-ic danger" onClick={() => del(f.id, f.question)} aria-label="삭제"><Trash2 size={14} /></button>
          </div>
        </div>
      ))}
      {rows?.length === 0 && !adding && <p style={{ color: 'var(--text-faint)', padding: 16 }}>FAQ가 없어요.</p>}
    </>
  )
}
