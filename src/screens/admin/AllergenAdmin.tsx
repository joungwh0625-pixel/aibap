import { useEffect, useState } from 'react'
import { Plus, Trash2, Eye, EyeOff, Check } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { getAllergens, invalidateAllergens, allergenGroups, type AllergenDef } from '../../lib/allergens'

/** 알러지 성분 관리 [R3b S4, 위스키 GH ⑥] — 22종 시드+추가. key 불변·사용중 삭제금지(DB 가드 #7). */
export default function AllergenAdmin() {
  const [defs, setDefs] = useState<AllergenDef[] | null>(null)
  const [err, setErr] = useState('')
  const [adding, setAdding] = useState(false)
  const [nKey, setNKey] = useState('')
  const [nLabel, setNLabel] = useState('')
  const [nGrp, setNGrp] = useState('기타')
  const reload = () => getAllergens(true).then(setDefs)
  useEffect(() => { reload() }, [])

  if (!defs) return <p style={{ color: 'var(--text-faint)', padding: 20 }}>불러오는 중…</p>
  const grps = [...new Set(defs.map((d) => d.grp))]

  const run = async (q: PromiseLike<{ error: { message: string } | null }>) => {
    const { error } = await q
    setErr(error ? koErr(error.message) : '')
    if (!error) { invalidateAllergens(); reload() }
  }
  const add = () => {
    const key = nKey.trim().toLowerCase()
    if (!/^[a-z][a-z0-9-]{1,29}$/.test(key)) return setErr('key는 영문 소문자·숫자·하이픈 2~30자로 입력해 주세요 (예: kiwi)')
    if (!nLabel.trim()) return setErr('표시 이름을 입력해 주세요')
    run(supabase.from('allergens').insert({ key, label: nLabel.trim(), grp: nGrp, sort: 900 + defs.length }))
    setAdding(false); setNKey(''); setNLabel('')
  }

  return (
    <>
      <div className="adm-head">
        <h1 className="adm-title">알러지 성분 <span className="adm-count">{defs.length}</span></h1>
        <button className="btn" style={{ width: 'auto', padding: '0 18px', height: 40, marginLeft: 'auto' }} onClick={() => setAdding(true)}><Plus size={16} /> 성분 추가</button>
      </div>
      {err && <div className="adm-err">{err}</div>}
      <p className="adm-hint" style={{ margin: '0 0 14px' }}>
        한국 식품 표시대상 22종 시드. 비활성=선택 UI에서 숨김(기존 데이터 유지), 실삭제는 아이·레시피가 안 쓸 때만.
        괄호 관계(새우⊂갑각류)는 자동 확장되어 어느 쪽을 등록해도 서로 걸러져요.
      </p>

      {allergenGroups(defs, false).map((g) => (
        <section key={g.grp} className="adm-cat">
          <div className="adm-cat-root"><span className="adm-cat-name">{g.grp}</span></div>
          <div className="adm-cat-subs">
            {g.items.map((a) => (
              <div key={a.key} className="adm-cat-sub" style={{ opacity: a.isActive ? 1 : 0.45 }}>
                <span className="adm-cat-name">{a.label}</span>
                <span style={{ fontSize: 11, color: 'var(--text-faint)' }}>{a.key}{a.implies.length ? ` ⊂ ${a.implies.join(',')}` : ''}</span>
                <span style={{ flex: 1 }} />
                <button className="adm-ic" title={a.isActive ? '비활성' : '활성'}
                  onClick={() => run(supabase.from('allergens').update({ is_active: !a.isActive }).eq('key', a.key))}>
                  {a.isActive ? <Eye size={14} /> : <EyeOff size={14} />}
                </button>
                <button className="adm-ic danger" title="실삭제(미사용일 때만)"
                  onClick={() => { if (confirm(`'${a.label}' 성분을 삭제할까요?`)) run(supabase.from('allergens').delete().eq('key', a.key)) }}>
                  <Trash2 size={14} />
                </button>
              </div>
            ))}
          </div>
        </section>
      ))}

      {adding && (
        <div className="modal-overlay" onClick={() => setAdding(false)}>
          <div className="modal-card" role="dialog" aria-modal="true" aria-label="성분 추가" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 420 }}>
            <h2 style={{ fontSize: 16, fontWeight: 800, margin: '0 0 14px' }}>알러지 성분 추가</h2>
            <div className="adm-form" style={{ gridTemplateColumns: '1fr' }}>
              <label>key(영문 식별자 — 저장 후 변경 불가) <input value={nKey} onChange={(e) => setNKey(e.target.value)} placeholder="kiwi" /></label>
              <label>표시 이름 <input value={nLabel} onChange={(e) => setNLabel(e.target.value)} placeholder="키위" /></label>
              <label>그룹
                <select value={nGrp} onChange={(e) => setNGrp(e.target.value)}>
                  {grps.map((g) => <option key={g} value={g}>{g}</option>)}
                </select>
              </label>
            </div>
            <div style={{ display: 'flex', gap: 8, marginTop: 16 }}>
              <button className="btn ghost" style={{ flex: 1 }} onClick={() => setAdding(false)}>취소</button>
              <button className="btn" style={{ flex: 1 }} onClick={add}><Check size={16} /> 추가</button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}

function koErr(msg: string): string {
  if (/duplicate key/i.test(msg)) return '이미 있는 key예요.'
  if (/사용 중인 성분|변경할 수 없습니다/.test(msg)) return msg
  return `실패: ${msg}`
}
