import { useEffect, useState } from 'react'
import { Plus, Trash2, Pencil, ArrowUp, ArrowDown, X, Image as ImageIcon, Type } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import ImageUpload from '../../components/ImageUpload'

// S2 이벤트 페이지 [위스키 GH ③] — blocks = 통이미지 스택 + 텍스트. slug로 /event/:slug 자동 생성.
type Block = { type: 'image'; url: string } | { type: 'text'; body: string }
interface Ev { id?: string; slug: string; title: string; heroImageUrl?: string; blocks: Block[]; startsAt?: string | null; endsAt?: string | null; isPublished: boolean }
type Row = Record<string, any>

const toEv = (r: Row): Ev => ({ id: r.id, slug: r.slug, title: r.title, heroImageUrl: r.hero_image_url ?? undefined, blocks: (r.blocks ?? []) as Block[], startsAt: r.starts_at, endsAt: r.ends_at, isPublished: r.is_published })
const slugify = (t: string) => t.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || `event-${Date.now().toString(36)}`

export default function EventAdmin() {
  const [rows, setRows] = useState<Ev[] | null>(null)
  const [edit, setEdit] = useState<Ev | null>(null)
  const [err, setErr] = useState('')
  const reload = () => supabase.from('events').select('*').order('created_at', { ascending: false }).then(({ data }) => setRows((data ?? []).map(toEv)))
  useEffect(() => { reload() }, [])

  const save = async (e: Ev) => {
    if (!/^[a-z0-9-]{2,60}$/.test(e.slug)) { setErr('slug는 영문 소문자·숫자·하이픈 2~60자만 가능해요 (예: summer-sale)'); return } // [G1 #7]
    const row = { slug: e.slug, title: e.title, hero_image_url: e.heroImageUrl ?? null, blocks: e.blocks, starts_at: e.startsAt || null, ends_at: e.endsAt || null, is_published: e.isPublished }
    const { error } = e.id
      ? await supabase.from('events').update(row).eq('id', e.id)
      : await supabase.from('events').insert(row)
    if (error) { setErr(/duplicate/.test(error.message) ? 'slug가 이미 있어요' : error.message); return }
    setErr(''); setEdit(null); reload()
  }
  const del = async (e: Ev) => {
    if (!confirm(`'${e.title}' 이벤트를 삭제할까요?`)) return
    await supabase.from('events').delete().eq('id', e.id!)
    reload()
  }

  return (
    <>
      <div className="adm-head">
        <h1 className="adm-title">이벤트</h1>
        <button className="btn" style={{ width: 'auto', padding: '0 18px', height: 40, marginLeft: 'auto' }}
          onClick={() => setEdit({ slug: '', title: '', blocks: [], isPublished: false })}><Plus size={16} /> 새 이벤트</button>
      </div>
      {err && <div className="adm-err">{err}</div>}
      <p className="adm-hint" style={{ margin: '0 0 14px' }}>저장하면 <b>/event/slug</b> 페이지가 생겨요. 배너의 링크 경로에 넣어 연결하세요. 기간이 지나면 "종료된 이벤트"로 표시돼요.</p>

      <table className="adm-table">
        <thead><tr><th>제목</th><th>주소</th><th>기간</th><th>상태</th><th /></tr></thead>
        <tbody>
          {(rows ?? []).map((e) => (
            <tr key={e.id} style={{ opacity: e.isPublished ? 1 : 0.55 }}>
              <td>{e.title}</td>
              <td><a href={`/event/${e.slug}`} target="_blank" rel="noreferrer" style={{ color: 'var(--brand)', fontWeight: 700 }}>/event/{e.slug}</a></td>
              <td style={{ fontSize: 12 }}>{e.startsAt || e.endsAt ? `${(e.startsAt ?? '').slice(0, 10) || '…'} ~ ${(e.endsAt ?? '').slice(0, 10) || '…'}` : '상시'}</td>
              <td><button className={`adm-pill ${e.isPublished ? 'ok' : ''}`} onClick={() => save({ ...e, isPublished: !e.isPublished })}>{e.isPublished ? '공개' : '비공개'}</button></td>
              <td style={{ whiteSpace: 'nowrap' }}>
                <button className="adm-ic" onClick={() => setEdit(e)} aria-label="편집"><Pencil size={14} /></button>
                <button className="adm-ic danger" onClick={() => del(e)} aria-label="삭제"><Trash2 size={15} /></button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {rows?.length === 0 && <p style={{ color: 'var(--text-faint)', padding: 20 }}>이벤트가 없어요.</p>}

      {edit && <EventForm ev={edit} onClose={() => setEdit(null)} onSave={save} />}
    </>
  )
}

function EventForm({ ev, onClose, onSave }: { ev: Ev; onClose: () => void; onSave: (e: Ev) => void }) {
  const [e, setE] = useState<Ev>(ev)
  const [slugTouched, setSlugTouched] = useState(!!ev.id)
  const isNew = !ev.id
  const setBlock = (i: number, b: Block) => setE({ ...e, blocks: e.blocks.map((x, k) => (k === i ? b : x)) })
  const move = (i: number, dir: -1 | 1) => {
    const j = i + dir
    if (j < 0 || j >= e.blocks.length) return
    const bs = [...e.blocks]; [bs[i], bs[j]] = [bs[j], bs[i]]
    setE({ ...e, blocks: bs })
  }
  const toLocal = (iso?: string | null) => {
    if (!iso) return ''
    const d = new Date(iso); const p = (n: number) => String(n).padStart(2, '0')
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`
  }
  const toIso = (v: string) => (v ? new Date(v).toISOString() : null)

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-card" role="dialog" aria-modal="true" aria-label="이벤트 편집" onClick={(ev2) => ev2.stopPropagation()} style={{ maxWidth: 640, maxHeight: '88vh', overflowY: 'auto' }}>
        <h2 style={{ fontSize: 16, fontWeight: 800, margin: '0 0 14px' }}>{isNew ? '새 이벤트' : '이벤트 편집'}</h2>
        <div className="adm-form" style={{ gridTemplateColumns: '1fr 1fr' }}>
          <label>제목 <input value={e.title} onChange={(ev2) => { setE((c) => ({ ...c, title: ev2.target.value, slug: slugTouched ? c.slug : slugify(ev2.target.value) })) }} /></label>
          <label>slug(주소) <input value={e.slug} onChange={(ev2) => { setSlugTouched(true); setE({ ...e, slug: ev2.target.value }) }} placeholder="summer-sale" /></label>
          <label>시작(KST, 선택) <input type="datetime-local" value={toLocal(e.startsAt)} onChange={(ev2) => setE({ ...e, startsAt: toIso(ev2.target.value) })} /></label>
          <label>종료(KST, 선택) <input type="datetime-local" value={toLocal(e.endsAt)} onChange={(ev2) => setE({ ...e, endsAt: toIso(ev2.target.value) })} /></label>
          <div className="wide">
            <ImageUpload value={e.heroImageUrl} folder={`events/${e.id ?? 'new'}`} onChange={(url) => setE({ ...e, heroImageUrl: url })} label="대표(히어로) 이미지" hint="(선택)" height={80} />
          </div>
        </div>

        <h3 className="adm-sub" style={{ marginTop: 18 }}>본문 블록 <span className="adm-hint">통 이미지를 순서대로 쌓거나 텍스트를 섞어요</span></h3>
        {e.blocks.map((b, i) => (
          <div key={i} className="adm-row" style={{ alignItems: 'flex-start' }}>
            <span className="adm-stepno" style={{ marginTop: 7 }}>{i + 1}</span>
            <div style={{ flex: 1 }}>
              {b.type === 'image' ? (
                <ImageUpload value={b.url || undefined} folder={`events/${e.id ?? 'new'}/blocks`} height={72} label="" hint=""
                  onChange={(url) => setBlock(i, { type: 'image', url: url ?? '' })} />
              ) : (
                <textarea value={b.body} onChange={(ev2) => setBlock(i, { type: 'text', body: ev2.target.value })} rows={3}
                  style={{ width: '100%', border: '1px solid var(--border-strong)', borderRadius: 9, padding: 10, fontSize: 13.5, resize: 'vertical' }} placeholder="텍스트 내용" />
              )}
            </div>
            <button className="adm-ic" onClick={() => move(i, -1)} aria-label="위로"><ArrowUp size={14} /></button>
            <button className="adm-ic" onClick={() => move(i, 1)} aria-label="아래로"><ArrowDown size={14} /></button>
            <button className="adm-ic danger" onClick={() => setE({ ...e, blocks: e.blocks.filter((_, k) => k !== i) })} aria-label="삭제"><X size={15} /></button>
          </div>
        ))}
        <div style={{ display: 'flex', gap: 8 }}>
          <button className="adm-add" onClick={() => setE({ ...e, blocks: [...e.blocks, { type: 'image', url: '' }] })}><ImageIcon size={13} /> 이미지 블록</button>
          <button className="adm-add" onClick={() => setE({ ...e, blocks: [...e.blocks, { type: 'text', body: '' }] })}><Type size={13} /> 텍스트 블록</button>
        </div>

        <div style={{ display: 'flex', gap: 8, marginTop: 18, alignItems: 'center' }}>
          <label className="adm-check"><input type="checkbox" checked={e.isPublished} onChange={(ev2) => setE({ ...e, isPublished: ev2.target.checked })} /> 공개</label>
          <span style={{ flex: 1 }} />
          <button className="btn ghost" style={{ width: 120 }} onClick={onClose}>취소</button>
          <button className="btn" style={{ width: 120 }} disabled={!e.title.trim() || !e.slug.trim()}
            onClick={() => onSave({ ...e, blocks: e.blocks.filter((b) => (b.type === 'image' ? b.url : b.body.trim())) })}>저장</button>
        </div>
      </div>
    </div>
  )
}
