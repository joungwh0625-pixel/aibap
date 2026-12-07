import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Megaphone, X } from 'lucide-react'
import { supabase } from '../lib/supabase'

// 홈 상단 핀 공지 띠 [S5 #9] — 최신 핀 1건, dismiss는 로컬 기억(공지별)
const KEY = 'aibap.noticeDismiss'

export default function NoticeBar() {
  const nav = useNavigate()
  const [notice, setNotice] = useState<{ id: string; title: string } | null>(null)
  useEffect(() => {
    let a = true
    // 발행분만(어드민 세션이 RLS 예외로 미발행 핀을 보는 것 차단 [G1 참고])
    supabase.from('notices').select('id,title').eq('is_pinned', true).not('published_at', 'is', null).lte('published_at', new Date().toISOString()).order('published_at', { ascending: false }).limit(1).maybeSingle()
      .then(({ data }) => {
        if (!a || !data) return
        try { if (localStorage.getItem(KEY) === data.id) return } catch { /* noop */ }
        setNotice(data as { id: string; title: string })
      })
    return () => { a = false }
  }, [])
  if (!notice) return null
  const dismiss = () => { try { localStorage.setItem(KEY, notice.id) } catch { /* noop */ } setNotice(null) }
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '9px var(--pad)', background: 'var(--brand-bg)', fontSize: 12.5 }}>
      <Megaphone size={14} style={{ color: 'var(--on-tint-green)', flexShrink: 0 }} />
      <button onClick={() => nav('/notices')} style={{ flex: 1, textAlign: 'left', background: 'none', border: 'none', color: 'var(--on-tint-green)', fontWeight: 700, fontSize: 12.5, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
        {notice.title}
      </button>
      <button onClick={dismiss} aria-label="공지 닫기" style={{ background: 'none', border: 'none', color: 'var(--on-tint-green)', padding: 4, flexShrink: 0 }}><X size={14} /></button>
    </div>
  )
}
