import { useRef, useState } from 'react'
import { ImagePlus, X, Loader2 } from 'lucide-react'
import { supabase } from '../lib/supabase'

const MAX = 5 * 1024 * 1024
const TYPES = ['image/jpeg', 'image/png', 'image/webp'] // SVG 제외(stored-XSS) — 서버 버킷 설정과 동일 [G0 #6]

/** 어드민 이미지 업로드 [R3b S1] — images/{folder}/{ts}.{ext} 규약 [#13]. 교체 시 구파일 best-effort 삭제. */
export default function ImageUpload({ value, folder, onChange, label = '이미지', hint, height = 96 }: {
  value?: string; folder: string; onChange: (url: string | undefined) => void
  label?: string; hint?: string; height?: number
}) {
  const fileRef = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  // 구파일 즉시 삭제 금지 [G1 #4] — 편집 취소 시 DB가 여전히 참조(라이브 배너/이벤트 404 위험).
  // 고아 파일은 R4 청소배치에서 일괄(#13).
  const pick = async (f: File) => {
    setErr('')
    if (!TYPES.includes(f.type)) return setErr('jpg·png·webp만 올릴 수 있어요')
    if (f.size > MAX) return setErr('5MB 이하만 올릴 수 있어요')
    setBusy(true)
    const ext = f.type === 'image/png' ? 'png' : f.type === 'image/webp' ? 'webp' : 'jpg'
    const path = `${folder}/${Date.now().toString(36)}.${ext}`
    const { error } = await supabase.storage.from('images').upload(path, f, { contentType: f.type })
    setBusy(false)
    if (error) return setErr(`업로드 실패: ${error.message}`)
    const { data } = supabase.storage.from('images').getPublicUrl(path)
    onChange(data.publicUrl)
  }

  return (
    <div>
      <span className="adm-label">{label}{hint && <span className="adm-hint"> {hint}</span>}</span>
      <div style={{ display: 'flex', gap: 10, alignItems: 'flex-start', marginTop: 6 }}>
        {value ? (
          <div style={{ position: 'relative' }}>
            <img src={value} alt="" style={{ height, borderRadius: 10, display: 'block', maxWidth: 320, objectFit: 'cover' }} />
            <button type="button" aria-label="이미지 제거" onClick={() => onChange(undefined)}
              style={{ position: 'absolute', top: -8, right: -8, width: 24, height: 24, borderRadius: '50%', border: 'none', background: 'var(--text)', color: '#fff', display: 'grid', placeItems: 'center' }}>
              <X size={13} />
            </button>
          </div>
        ) : (
          <button type="button" onClick={() => fileRef.current?.click()} disabled={busy}
            style={{ height, minWidth: 140, border: '1.5px dashed var(--border-strong)', borderRadius: 10, background: 'none', color: 'var(--text-muted)', fontSize: 12.5, fontWeight: 700, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 6, padding: '0 16px' }}>
            {busy ? <Loader2 size={18} className="spin" /> : <ImagePlus size={18} />}
            {busy ? '업로드 중…' : '이미지 올리기'}
          </button>
        )}
        <input ref={fileRef} type="file" accept={TYPES.join(',')} hidden
          onChange={(e) => { const f = e.target.files?.[0]; if (f) pick(f); e.target.value = '' }} />
      </div>
      {err && <p style={{ color: 'var(--danger)', fontSize: 12, margin: '6px 0 0' }} role="alert">{err}</p>}
    </div>
  )
}
