import { useEffect, useRef, useState } from 'react'
import { Plus, Trash2, Eye, EyeOff, Pencil, Check, ArrowUp, ArrowDown, ImagePlus, X } from 'lucide-react'
import { getCategories, rootsOf, subsOf, type Cat } from '../../lib/categories'
import { adminAddCategory, adminUpdateCategory, adminDeleteCategory } from '../../lib/adminApi'
import { supabase } from '../../lib/supabase'

/** 카테고리 관리 [D17] — 1차(유형) → 2차(메인 재료). 삭제=소속 0일 때만(FK restrict), 평소엔 비활성. */
export default function CategoryAdmin() {
  const [cats, setCats] = useState<Cat[] | null>(null)
  const [err, setErr] = useState('')
  const reload = () => getCategories(true).then(setCats)
  useEffect(() => { reload() }, [])

  if (!cats) return <p style={{ color: 'var(--text-faint)', padding: 20 }}>불러오는 중…</p>
  const roots = rootsOf(cats)

  const run = async (p: Promise<string | null>) => {
    const e = await p
    setErr(e ?? '')
    if (!e) reload()
  }
  // 스왑 후 형제 전체를 0..n-1로 재색인 — sort 불연속(999 신규)·중복 자가치유 [G1 ★3]
  const reorder = async (list: Cat[], i: number, dir: -1 | 1) => {
    const j = i + dir
    if (j < 0 || j >= list.length) return
    const order = [...list]
    ;[order[i], order[j]] = [order[j], order[i]]
    let firstErr: string | null = null
    for (let k = 0; k < order.length; k++) {
      if (order[k].sort === k) continue
      const e = await adminUpdateCategory(order[k].id, { sort: k })
      if (e && !firstErr) firstErr = e
    }
    setErr(firstErr ?? '')
    reload()
  }

  return (
    <>
      <div className="adm-head">
        <h1 className="adm-title">카테고리</h1>
        <AddForm label="1차 추가 (유형)" withEmoji onAdd={(name, emoji) => run(adminAddCategory(name, null, emoji))} />
      </div>
      {err && <div className="adm-err">{err}</div>}
      <p className="adm-hint" style={{ margin: '0 0 14px' }}>2차 = 메인 재료 기준(예: 소고기·생선). 비활성하면 사용자 화면에서 숨고, 실삭제는 소속 레시피가 없어야 가능해요.</p>

      {roots.map((root, ri) => {
        const subs = subsOf(cats, root.id)
        return (
          <section key={root.id} className="adm-cat">
            <div className="adm-cat-root" style={{ opacity: root.isActive ? 1 : 0.45 }}>
              <NameEditor cat={root} />
              <NameSaver cat={root} onSave={(name) => run(adminUpdateCategory(root.id, { name }))} />
              <IconUpload cat={root} onDone={(url) => run(adminUpdateCategory(root.id, { icon_url: url }))} />
              <span style={{ flex: 1 }} />
              <button className="adm-ic" onClick={() => reorder(roots, ri, -1)} aria-label="위로"><ArrowUp size={14} /></button>
              <button className="adm-ic" onClick={() => reorder(roots, ri, 1)} aria-label="아래로"><ArrowDown size={14} /></button>
              <button className="adm-ic" title={root.isActive ? '비활성' : '활성'} onClick={() => run(adminUpdateCategory(root.id, { is_active: !root.isActive }))}>
                {root.isActive ? <Eye size={15} /> : <EyeOff size={15} />}
              </button>
              <button className="adm-ic danger" title="실삭제(소속 0일 때만)" onClick={() => { if (confirm(`'${root.name}' 1차 카테고리를 삭제할까요?`)) run(adminDeleteCategory(root.id)) }}><Trash2 size={15} /></button>
            </div>
            <div className="adm-cat-subs">
              {subs.map((s, si) => (
                <div key={s.id} className="adm-cat-sub" style={{ opacity: s.isActive ? 1 : 0.45 }}>
                  <NameEditor cat={s} />
                  <NameSaver cat={s} onSave={(name) => run(adminUpdateCategory(s.id, { name }))} />
                  <button className="adm-ic" onClick={() => reorder(subs, si, -1)} aria-label="위로"><ArrowUp size={13} /></button>
                  <button className="adm-ic" onClick={() => reorder(subs, si, 1)} aria-label="아래로"><ArrowDown size={13} /></button>
                  <button className="adm-ic" title={s.isActive ? '비활성' : '활성'} onClick={() => run(adminUpdateCategory(s.id, { is_active: !s.isActive }))}>
                    {s.isActive ? <Eye size={14} /> : <EyeOff size={14} />}
                  </button>
                  <button className="adm-ic danger" title="실삭제" onClick={() => { if (confirm(`'${s.name}' 재료 카테고리를 삭제할까요?`)) run(adminDeleteCategory(s.id)) }}><Trash2 size={14} /></button>
                </div>
              ))}
              <AddForm label="+ 재료 추가" small onAdd={(name) => run(adminAddCategory(name, root.id))} />
            </div>
          </section>
        )
      })}
    </>
  )
}

function AddForm({ label, small, withEmoji, onAdd }: { label: string; small?: boolean; withEmoji?: boolean; onAdd: (name: string, emoji?: string) => void }) {
  const [open, setOpen] = useState(false)
  const [name, setName] = useState('')
  const [emoji, setEmoji] = useState('')
  if (!open) return <button className={small ? 'adm-add' : 'btn ghost'} style={small ? undefined : { width: 'auto', padding: '0 16px', height: 38, marginLeft: 'auto' }} onClick={() => setOpen(true)}><Plus size={14} /> {label}</button>
  return (
    <div className="adm-row" style={{ width: small ? undefined : 380, marginLeft: small ? undefined : 'auto' }}>
      {withEmoji && <input style={{ width: 52 }} value={emoji} onChange={(e) => setEmoji(e.target.value)} placeholder="🍚" />}
      <input style={{ flex: 1 }} autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="이름" onKeyDown={(e) => { if (e.key === 'Enter' && name.trim()) { onAdd(name, emoji || undefined); setName(''); setOpen(false) } }} />
      <button className="adm-ic" onClick={() => { if (name.trim()) { onAdd(name, emoji || undefined); setName(''); setOpen(false) } }} aria-label="추가"><Check size={15} /></button>
    </div>
  )
}

function NameEditor({ cat }: { cat: Cat }) {
  return (
    <span className="adm-cat-name">
      {cat.iconUrl ? <img src={cat.iconUrl} alt="" style={{ width: 20, height: 20, verticalAlign: '-4px', marginRight: 5, borderRadius: 5, objectFit: 'cover' }} /> : cat.emoji ? `${cat.emoji} ` : ''}
      {cat.name}{cat.isActive ? '' : ' (비활성)'}
    </span>
  )
}

/** 1차 아이콘 PNG 업로드 [0022, GH 7/17] — 나노바나나 제작 아이콘용. 지우면 이모지 fallback */
function IconUpload({ cat, onDone }: { cat: Cat; onDone: (url: string | null) => void }) {
  const ref = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const pick = async (f: File) => {
    if (!['image/png', 'image/webp', 'image/jpeg'].includes(f.type)) return alert('png·webp·jpg만 올릴 수 있어요')
    if (f.size > 1024 * 1024) return alert('아이콘은 1MB 이하로 올려주세요')
    setBusy(true)
    const path = `categories/${cat.id}/${Date.now().toString(36)}.${f.type === 'image/png' ? 'png' : f.type === 'image/webp' ? 'webp' : 'jpg'}`
    const { error } = await supabase.storage.from('images').upload(path, f, { contentType: f.type })
    setBusy(false)
    if (error) return alert('업로드 실패: ' + error.message)
    onDone(supabase.storage.from('images').getPublicUrl(path).data.publicUrl)
  }
  return (
    <span style={{ display: 'inline-flex', gap: 2 }}>
      <button className="adm-ic" title="아이콘 업로드(png)" disabled={busy} onClick={() => ref.current?.click()}><ImagePlus size={13} /></button>
      {cat.iconUrl && <button className="adm-ic danger" title="아이콘 제거(이모지로 복귀)" onClick={() => onDone(null)}><X size={13} /></button>}
      <input ref={ref} type="file" accept="image/png,image/webp,image/jpeg" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) pick(f); e.target.value = '' }} />
    </span>
  )
}
function NameSaver({ cat, onSave }: { cat: Cat; onSave: (name: string) => void }) {
  const [editing, setEditing] = useState(false)
  const [v, setV] = useState(cat.name)
  if (!editing) return <button className="adm-ic" title="이름 변경" onClick={() => { setV(cat.name); setEditing(true) }}><Pencil size={13} /></button>
  return (
    <span style={{ display: 'inline-flex', gap: 4 }}>
      <input style={{ width: 120 }} autoFocus value={v} onChange={(e) => setV(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && v.trim()) { onSave(v.trim()); setEditing(false) } }} />
      <button className="adm-ic" onClick={() => { if (v.trim()) { onSave(v.trim()); setEditing(false) } }} aria-label="저장"><Check size={14} /></button>
    </span>
  )
}
