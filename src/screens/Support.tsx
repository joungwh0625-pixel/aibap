import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ChevronLeft, ChevronDown, Megaphone, MessageCircleQuestion, Plus, LogIn } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { useAuth, getUserId } from '../lib/authStore'
import { useIsDesktop } from '../lib/useIsDesktop'
import { EmptyState } from '../components/ui'
import { useMeta } from '../lib/meta'

type Row = Record<string, any>

// ── 공지사항 [S5] ──
export function Notices() {
  useMeta({ title: '공지사항 | 아이밥', path: '/notices' })
  const nav = useNavigate()
  const isDesktop = useIsDesktop()
  const [rows, setRows] = useState<Row[] | null>(null)
  const [open, setOpen] = useState<string | null>(null)
  useEffect(() => {
    supabase.from('notices').select('id,title,body,is_pinned,published_at').order('is_pinned', { ascending: false }).order('published_at', { ascending: false }).then(({ data }) => setRows(data ?? []))
  }, [])
  return (
    <div style={isDesktop ? { maxWidth: 640, margin: '0 auto' } : undefined}>
      <div className="headerbar">
        <button className="h-back" onClick={() => nav(-1)} aria-label="뒤로"><ChevronLeft size={24} /></button>
        <h1 className="h-title">공지사항</h1>
      </div>
      {rows === null ? <p style={{ padding: 30, textAlign: 'center', color: 'var(--text-faint)' }}>불러오는 중…</p>
        : rows.length === 0 ? <EmptyState icon={<Megaphone size={40} />} title="공지사항이 없어요" />
        : rows.map((n) => (
          <div key={n.id} style={{ borderBottom: '1px solid var(--border-soft)' }}>
            <button onClick={() => setOpen(open === n.id ? null : n.id)} aria-expanded={open === n.id}
              style={{ display: 'flex', alignItems: 'center', gap: 8, width: '100%', padding: '15px var(--pad)', background: 'none', border: 'none', textAlign: 'left' }}>
              {n.is_pinned && <span className="badge-warn" style={{ background: 'var(--brand)' }}>공지</span>}
              <span style={{ flex: 1, fontSize: 14.5, fontWeight: 600, color: 'var(--text)' }}>{n.title}</span>
              <span style={{ fontSize: 11.5, color: 'var(--text-faint)' }}>{String(n.published_at).slice(0, 10)}</span>
              <ChevronDown size={16} style={{ color: 'var(--text-faint)', transform: open === n.id ? 'rotate(180deg)' : 'none', transition: 'transform .15s' }} />
            </button>
            {open === n.id && <p style={{ margin: 0, padding: '0 var(--pad) 16px', fontSize: 13.5, color: 'var(--text-muted)', lineHeight: 1.7, whiteSpace: 'pre-line' }}>{n.body}</p>}
          </div>
        ))}
    </div>
  )
}

// ── 고객센터 [S6: FAQ + 1:1 문의, 답변 미열람 뱃지 #8] ──
export function Support() {
  useMeta({ title: '고객센터 — 자주 묻는 질문·1:1 문의 | 아이밥', path: '/support' })
  const nav = useNavigate()
  const isDesktop = useIsDesktop()
  const session = useAuth()
  const [faqs, setFaqs] = useState<Row[] | null>(null)
  const [openFaq, setOpenFaq] = useState<string | null>(null)
  const [mine, setMine] = useState<Row[] | null>(null)
  const [openInq, setOpenInq] = useState<string | null>(null)
  const [writing, setWriting] = useState(false)
  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')
  const [msg, setMsg] = useState('')

  useEffect(() => { supabase.from('faqs').select('id,question,answer').order('sort').then(({ data }) => setFaqs(data ?? [])) }, [])
  const loadMine = () => {
    const uid = getUserId()
    if (!uid) { setMine([]); return }
    supabase.from('inquiries').select('*').eq('user_id', uid).order('created_at', { ascending: false }).then(({ data }) => setMine(data ?? []))
  }
  useEffect(() => { loadMine() }, [session]) // eslint-disable-line

  const submit = async () => {
    const uid = getUserId()
    if (!uid || !title.trim() || !body.trim()) return
    const { error } = await supabase.from('inquiries').insert({ user_id: uid, title: title.trim(), body: body.trim() })
    if (error) { setMsg('접수에 실패했어요. 다시 시도해 주세요.'); return }
    setMsg('접수됐어요. 답변은 이 화면(MY > 고객센터)에서 확인할 수 있어요.')
    setTitle(''); setBody(''); setWriting(false); loadMine()
  }
  const openAnswer = async (r: Row) => {
    setOpenInq(openInq === r.id ? null : r.id)
    if (r.answered_at && !r.read_at) {
      await supabase.from('inquiries').update({ read_at: new Date().toISOString() }).eq('id', r.id)
      loadMine()
    }
  }

  return (
    <div style={isDesktop ? { maxWidth: 640, margin: '0 auto' } : undefined}>
      <div className="headerbar">
        <button className="h-back" onClick={() => nav(-1)} aria-label="뒤로"><ChevronLeft size={24} /></button>
        <h1 className="h-title">고객센터</h1>
      </div>

      <h2 style={{ fontSize: 15, fontWeight: 800, margin: '16px var(--pad) 4px' }}>자주 묻는 질문</h2>
      {faqs === null ? <p style={{ padding: 20, color: 'var(--text-faint)' }}>불러오는 중…</p>
        : faqs.length === 0 ? <p style={{ padding: '10px var(--pad)', color: 'var(--text-faint)', fontSize: 13 }}>등록된 FAQ가 없어요.</p>
        : faqs.map((f) => (
          <div key={f.id} style={{ borderBottom: '1px solid var(--border-soft)' }}>
            <button onClick={() => setOpenFaq(openFaq === f.id ? null : f.id)} aria-expanded={openFaq === f.id}
              style={{ display: 'flex', alignItems: 'center', gap: 8, width: '100%', padding: '14px var(--pad)', background: 'none', border: 'none', textAlign: 'left' }}>
              <span style={{ flex: 1, fontSize: 14, fontWeight: 600, color: 'var(--text)' }}>Q. {f.question}</span>
              <ChevronDown size={16} style={{ color: 'var(--text-faint)', transform: openFaq === f.id ? 'rotate(180deg)' : 'none', transition: 'transform .15s' }} />
            </button>
            {openFaq === f.id && <p style={{ margin: 0, padding: '0 var(--pad) 14px', fontSize: 13.5, color: 'var(--text-muted)', lineHeight: 1.7, whiteSpace: 'pre-line' }}>{f.answer}</p>}
          </div>
        ))}

      <div style={{ display: 'flex', alignItems: 'center', margin: '26px var(--pad) 4px' }}>
        <h2 style={{ fontSize: 15, fontWeight: 800, margin: 0, flex: 1 }}>1:1 문의</h2>
        {session && !writing && <button className="chip on" style={{ height: 34 }} onClick={() => setWriting(true)}><Plus size={14} /> 문의하기</button>}
      </div>
      {msg && <p style={{ margin: '4px var(--pad)', fontSize: 12.5, color: 'var(--brand-strong, var(--brand))', fontWeight: 600 }} role="status">{msg}</p>}

      {!session ? (
        <div className="empty" style={{ paddingTop: 30, paddingBottom: 30 }}>
          <span className="em-sub">문의는 로그인 후 남길 수 있어요.</span>
          <button className="btn" style={{ width: 'auto', padding: '0 24px', marginTop: 12 }} onClick={() => nav('/login?returnTo=/support')}><LogIn size={16} /> 로그인</button>
        </div>
      ) : (
        <>
          {writing && (
            <div style={{ margin: '8px var(--pad)', padding: 14, border: '1px solid var(--border-soft)', borderRadius: 12 }}>
              <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="제목" aria-label="문의 제목" maxLength={200}
                style={{ width: '100%', height: 42, border: '1px solid var(--border-strong)', borderRadius: 9, padding: '0 12px', fontSize: 14 }} />
              <textarea value={body} onChange={(e) => setBody(e.target.value)} rows={4} placeholder="문의 내용" aria-label="문의 내용" maxLength={5000}
                style={{ width: '100%', marginTop: 8, border: '1px solid var(--border-strong)', borderRadius: 9, padding: 10, fontSize: 13.5, resize: 'vertical' }} />
              <p style={{ fontSize: 11.5, color: 'var(--text-faint)', margin: '6px 2px' }}>답변이 등록되면 이 화면에서 확인할 수 있어요.</p>
              <div style={{ display: 'flex', gap: 8 }}>
                <button className="btn ghost" style={{ flex: 1 }} onClick={() => setWriting(false)}>취소</button>
                <button className="btn" style={{ flex: 1 }} disabled={!title.trim() || !body.trim()} onClick={submit}>접수</button>
              </div>
            </div>
          )}
          {mine === null ? <p style={{ padding: 20, color: 'var(--text-faint)' }}>불러오는 중…</p>
            : mine.length === 0 && !writing ? <EmptyState icon={<MessageCircleQuestion size={36} />} title="문의 내역이 없어요" />
            : mine.map((r) => (
              <div key={r.id} style={{ borderBottom: '1px solid var(--border-soft)' }}>
                <button onClick={() => openAnswer(r)} aria-expanded={openInq === r.id}
                  style={{ display: 'flex', alignItems: 'center', gap: 8, width: '100%', padding: '14px var(--pad)', background: 'none', border: 'none', textAlign: 'left' }}>
                  <span style={{ flex: 1, fontSize: 14, fontWeight: 600, color: 'var(--text)' }}>{r.title}</span>
                  {r.answered_at
                    ? (r.read_at ? <span className="rm-chip ok">답변완료</span> : <span className="badge-warn">새 답변</span>)
                    : <span className="rm-chip muted">대기중</span>}
                  <ChevronDown size={16} style={{ color: 'var(--text-faint)', transform: openInq === r.id ? 'rotate(180deg)' : 'none' }} />
                </button>
                {openInq === r.id && (
                  <div style={{ padding: '0 var(--pad) 16px' }}>
                    <p style={{ margin: 0, fontSize: 13.5, color: 'var(--text-muted)', whiteSpace: 'pre-line', lineHeight: 1.7 }}>{r.body}</p>
                    {r.answer && (
                      <div style={{ marginTop: 10, padding: '10px 12px', background: 'var(--brand-bg)', borderRadius: 10 }}>
                        <b style={{ fontSize: 12, color: 'var(--on-tint-green)' }}>답변</b>
                        <p style={{ margin: '4px 0 0', fontSize: 13.5, color: 'var(--text)', whiteSpace: 'pre-line', lineHeight: 1.7 }}>{r.answer}</p>
                      </div>
                    )}
                  </div>
                )}
              </div>
            ))}
        </>
      )}
      <div style={{ height: 30 }} />
    </div>
  )
}
