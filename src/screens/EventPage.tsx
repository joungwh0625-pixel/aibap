import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { ChevronLeft, CalendarOff } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { useIsDesktop } from '../lib/useIsDesktop'
import { EmptyState, Skeleton } from '../components/ui'

// 이벤트 페이지 [R3b S2] — 기간외엔 404 대신 '종료된 이벤트'(배너 데싱크 흡수 #15). 본문 max-width 640.
type Block = { type: 'image'; url: string } | { type: 'text'; body: string }
interface Ev { title: string; heroImageUrl?: string; blocks: Block[]; startsAt?: string; endsAt?: string }

export default function EventPage() {
  const { slug = '' } = useParams()
  const nav = useNavigate()
  const isDesktop = useIsDesktop()
  const [ev, setEv] = useState<Ev | null | undefined>(undefined)

  useEffect(() => {
    let a = true
    setEv(undefined)
    supabase.from('events').select('title,hero_image_url,blocks,starts_at,ends_at').eq('slug', slug).eq('is_published', true).maybeSingle()
      .then(({ data }) => { if (a) setEv(data ? { title: data.title, heroImageUrl: data.hero_image_url ?? undefined, blocks: (data.blocks ?? []) as Block[], startsAt: data.starts_at ?? undefined, endsAt: data.ends_at ?? undefined } : null) })
    return () => { a = false }
  }, [slug])

  const header = (
    <div className="headerbar">
      <button className="h-back" onClick={() => (history.length > 1 ? nav(-1) : nav('/'))} aria-label="뒤로"><ChevronLeft size={24} /></button>
      <h1 className="h-title">{ev?.title ?? '이벤트'}</h1>
    </div>
  )
  if (ev === undefined) return <>{header}<div style={{ padding: 'var(--pad)' }}><Skeleton h={220} /><Skeleton h={16} style={{ marginTop: 14, width: '55%' }} /></div></>
  if (ev === null) return <>{header}<EmptyState icon={<CalendarOff size={40} />} title="이벤트를 찾을 수 없어요" sub="종료되었거나 준비 중인 이벤트예요." /></>

  const now = Date.now()
  const ended = ev.endsAt && new Date(ev.endsAt).getTime() <= now
  const notStarted = ev.startsAt && new Date(ev.startsAt).getTime() > now

  return (
    <div style={isDesktop ? { maxWidth: 640, margin: '0 auto' } : undefined}>
      {header}
      {(ended || notStarted) && (
        <div style={{ margin: '10px var(--pad) 0', padding: '10px 14px', borderRadius: 10, background: 'var(--surface-alt)', color: 'var(--text-muted)', fontSize: 13, fontWeight: 700, textAlign: 'center' }}>
          {ended ? '종료된 이벤트예요' : '아직 시작 전인 이벤트예요'}
        </div>
      )}
      <div style={{ padding: '12px var(--pad) 40px', opacity: ended ? 0.75 : 1 }}>
        {ev.heroImageUrl && <img src={ev.heroImageUrl} alt={ev.title} style={{ width: '100%', borderRadius: 14, display: 'block' }} />}
        {ev.blocks.map((b, i) => b.type === 'image'
          ? <img key={i} src={b.url} alt="" loading="lazy" style={{ width: '100%', display: 'block', marginTop: i === 0 && !ev.heroImageUrl ? 0 : 12, borderRadius: 12 }} />
          : <p key={i} style={{ fontSize: 14.5, color: 'var(--text)', lineHeight: 1.75, margin: '16px 2px', whiteSpace: 'pre-line' }}>{b.body}</p>)}
        {ev.blocks.length === 0 && !ev.heroImageUrl && <p style={{ color: 'var(--text-faint)', textAlign: 'center', padding: 40 }}>내용 준비 중이에요.</p>}
      </div>
    </div>
  )
}
