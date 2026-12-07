import { useEffect, useState } from 'react'
import { Plus, Trash2, Pencil } from 'lucide-react'
import { adminListBanners, adminSaveBanner, adminDeleteBanner, type AdminBanner } from '../../lib/adminApi'
import ImageUpload from '../../components/ImageUpload'

/** 배너 관리 [D18] — 기간(KST 입력→ISO 저장), NULL=무기한. 비활성/예약도 어드민은 보임. */
export default function BannerAdmin() {
  const [rows, setRows] = useState<AdminBanner[] | null>(null)
  const [edit, setEdit] = useState<AdminBanner | null>(null)
  const [err, setErr] = useState('')
  const reload = () => adminListBanners().then(setRows)
  useEffect(() => { reload() }, [])

  const save = async (b: AdminBanner) => {
    const e = await adminSaveBanner(b)
    setErr(e ?? '')
    if (!e) { setEdit(null); reload() }
  }
  const del = async (id: string, title: string) => {
    if (!confirm(`'${title}' 배너를 삭제할까요?`)) return
    if (await adminDeleteBanner(id)) reload(); else setErr('삭제에 실패했어요')
  }
  // datetime-local(로컬=KST 입력) ↔ ISO [G0 #11]
  const toLocal = (iso?: string | null) => {
    if (!iso) return ''
    const d = new Date(iso)
    const p = (n: number) => String(n).padStart(2, '0')
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`
  }
  const toIso = (local: string) => (local ? new Date(local).toISOString() : null)

  return (
    <>
      <div className="adm-head">
        <h1 className="adm-title">배너</h1>
        <button className="btn" style={{ width: 'auto', padding: '0 18px', height: 40 }}
          onClick={() => setEdit({ title: '', linkPath: '/explore', sort: (rows?.length ?? 0), isActive: true })}><Plus size={16} /> 새 배너</button>
      </div>
      {err && <div className="adm-err">{err}</div>}

      <table className="adm-table">
        <thead><tr><th>문구</th><th>이미지</th><th>링크</th><th>순서</th><th>기간</th><th>상태</th><th /></tr></thead>
        <tbody>
          {(rows ?? []).map((b) => (
            <tr key={b.id} style={{ opacity: b.isActive ? 1 : 0.5 }}>
              <td>{b.title}{b.subtitle && <div style={{ fontSize: 11.5, color: 'var(--text-faint)' }}>{b.subtitle}</div>}</td>
              <td style={{ fontSize: 11.5, whiteSpace: 'nowrap' }}>{b.imageUrl ? '📱' : '–'} {b.imageUrlDesktop ? '🖥' : '–'}</td>{/* 8장 업로드 진행률 파악용 [G1 P2] */}
              <td>{b.linkPath}</td>
              <td>{b.sort}</td>
              <td style={{ fontSize: 12 }}>{b.startsAt || b.endsAt ? `${toLocal(b.startsAt) || '…'} ~ ${toLocal(b.endsAt) || '…'}` : '상시'}</td>
              <td><button className={`adm-pill ${b.isActive ? 'ok' : ''}`} onClick={() => save({ ...b, isActive: !b.isActive })}>{b.isActive ? '활성' : '비활성'}</button></td>
              <td style={{ whiteSpace: 'nowrap' }}>
                <button className="adm-ic" onClick={() => setEdit(b)} aria-label="편집"><Pencil size={14} /></button>
                <button className="adm-ic danger" onClick={() => b.id && del(b.id, b.title)} aria-label="삭제"><Trash2 size={15} /></button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {rows && rows.length === 0 && <p style={{ color: 'var(--text-faint)', padding: 20 }}>배너가 없어요. 없으면 홈에 기본 문구가 나가요.</p>}

      {edit && (
        <div className="modal-overlay" onClick={() => setEdit(null)}>
          <div className="modal-card" role="dialog" aria-modal="true" aria-label="배너 편집" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 480 }}>
            <h2 style={{ fontSize: 16, fontWeight: 800, margin: '0 0 14px' }}>{edit.id ? '배너 편집' : '새 배너'}</h2>
            <div className="adm-form" style={{ gridTemplateColumns: '1fr' }}>
              <label>문구 <input value={edit.title} onChange={(e) => setEdit({ ...edit, title: e.target.value })} placeholder="이번 달 이유식 재료 기획전 🛒" /></label>
              <label>보조 문구(선택 — 타이틀 아래 한 줄로 표시) <input value={edit.subtitle ?? ''} onChange={(e) => setEdit({ ...edit, subtitle: e.target.value || undefined })} placeholder="새 재료, 3일씩 안전하게" /></label>
              <ImageUpload value={edit.imageUrl} folder={`banners/${edit.id ?? 'new'}`} onChange={(url) => setEdit({ ...edit, imageUrl: url })}
                label="모바일 배너 이미지(선택)" hint="권장 1170×450(2.6:1) — 문구는 앱이 좌측에 얹으니 이미지에 텍스트 금지, 좌측 40%는 여백. 없으면 문구 배너" height={80} />
              <ImageUpload value={edit.imageUrlDesktop} folder={`banners/${edit.id ?? 'new'}/pc`} onChange={(url) => setEdit({ ...edit, imageUrlDesktop: url })}
                label="PC 배너 이미지(선택)" hint="권장 2080×360(5.8:1) — 없으면 모바일 이미지를 크롭해서 사용" height={60} />
              <label>링크 경로 <input value={edit.linkPath} onChange={(e) => setEdit({ ...edit, linkPath: e.target.value })} placeholder="/explore" /></label>
              <label>순서 <input type="number" value={edit.sort} onChange={(e) => setEdit({ ...edit, sort: +e.target.value || 0 })} /></label>
              <label>시작(KST, 비우면 즉시) <input type="datetime-local" value={toLocal(edit.startsAt)} onChange={(e) => setEdit({ ...edit, startsAt: toIso(e.target.value) })} /></label>
              <label>종료(KST, 비우면 무기한) <input type="datetime-local" value={toLocal(edit.endsAt)} onChange={(e) => setEdit({ ...edit, endsAt: toIso(e.target.value) })} /></label>
            </div>
            <div style={{ display: 'flex', gap: 8, marginTop: 16 }}>
              <button className="btn ghost" style={{ flex: 1 }} onClick={() => setEdit(null)}>취소</button>
              <button className="btn" style={{ flex: 1 }} disabled={!edit.title.trim()} onClick={() => save(edit)}>저장</button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
