import { useEffect, useMemo, useState } from 'react'
import { Search, Check, X } from 'lucide-react'
import { adminListIngredients, adminSetIngredientUrl, type IngredientLinkRow } from '../../lib/adminApi'

const URL_RE = /^https:\/\/(www\.)?(coupang\.com|link\.coupang\.com)\//

/** 재료 쿠팡링크 중앙 관리 [0020, 위스키 GH 7/17] — 전 레시피 재료를 한 곳에서 URL 관리.
 *  규칙: 레시피의 빈 URL은 항상 마스터를 따름(개별 오버라이드 가능·개별 해제 없음). 해제=마스터만 삭제(기존 행 유지). */
export default function IngredientLinkAdmin() {
  const [rows, setRows] = useState<IngredientLinkRow[] | null>(null)
  const [loadErr, setLoadErr] = useState(false)
  const [q, setQ] = useState('')
  const [edit, setEdit] = useState<Record<string, string>>({}) // name → 입력 중 URL
  const [err, setErr] = useState('')
  const [msg, setMsg] = useState('')

  const load = () => { setLoadErr(false); adminListIngredients().then((r) => (r ? setRows(r) : setLoadErr(true))) }
  useEffect(() => { load() }, [])

  // input 표시값 = 저장값 단일 소스 — 마스터 없는 단일 URL은 프리필돼 그대로 승격 가능 [G1 #1]
  const shownUrl = (r: IngredientLinkRow) => edit[r.name] ?? r.masterUrl ?? (r.urls.length === 1 ? r.urls[0] : '')

  const view = useMemo(() => {
    if (!rows) return null
    const f = q.trim()
    const list = f ? rows.filter((r) => r.name.includes(f)) : [...rows]
    // 미연결 우선 → 사용수 desc → 이름
    return list.sort((a, b) => {
      const ua = a.linkedRecipes === 0 && !a.masterUrl ? 0 : 1
      const ub = b.linkedRecipes === 0 && !b.masterUrl ? 0 : 1
      return ua - ub || b.recipeCount - a.recipeCount || a.name.localeCompare(b.name)
    })
  }, [rows, q])

  const save = async (r: IngredientLinkRow) => {
    const url = shownUrl(r).trim()
    setErr(''); setMsg('')
    if (!url) return setErr('URL을 입력해 주세요. (해제는 ✕ 버튼)')
    if (!URL_RE.test(url)) return setErr('쿠팡 링크는 coupang.com 또는 link.coupang.com 주소만 저장돼요.')
    const res = await adminSetIngredientUrl(r.name, url)
    if ('err' in res) return setErr(res.err)
    // 저장 성공 — 서버 재조회 없이 해당 행만 로컬 패치 [G0 #10]
    setRows((prev) => prev!.map((x) => x.name === r.name ? { ...x, masterUrl: url, linkedRecipes: x.recipeCount, urls: [url] } : x))
    setEdit((e) => { const { [r.name]: _, ...rest } = e; return rest })
    setMsg(`'${r.name}' — 레시피 재료 ${res.n}곳에 일괄 적용했어요.`) // 실제 적용 행 수 [G1 #6]
  }
  const unlink = async (r: IngredientLinkRow) => {
    setErr(''); setMsg('')
    const res = await adminSetIngredientUrl(r.name, '')
    if ('err' in res) return setErr(res.err)
    setRows((prev) => prev!
      .map((x) => x.name === r.name ? { ...x, masterUrl: null } : x)
      .filter((x) => !(x.name === r.name && x.recipeCount === 0))) // 고아 마스터는 삭제 시 목록에서 제거 [G0 #4]
    setEdit((e) => { const { [r.name]: _, ...rest } = e; return rest }) // 입력 잔존 → 재생성 사고 방지 [G1 #5]
    setMsg(`'${r.name}' 마스터 링크를 해제했어요. 기존 레시피의 링크는 그대로 남아요.`)
  }

  if (loadErr) return (
    <div style={{ padding: 20 }}>
      <div className="adm-err">재료 목록을 불러오지 못했어요. 네트워크나 로그인 상태를 확인해 주세요.</div>
      <button className="btn ghost" style={{ width: 'auto', padding: '0 18px', height: 38 }} onClick={load}>다시 시도</button>
    </div>
  )
  if (!rows) return <p style={{ color: 'var(--text-faint)', padding: 20 }}>불러오는 중…</p>
  const linked = rows.filter((r) => r.masterUrl).length

  return (
    <>
      <div className="adm-head">
        <h1 className="adm-title">재료 링크 <span className="adm-count">{rows.length}</span></h1>
        <span className="adm-hint" style={{ marginLeft: 10 }}>마스터 연결 {linked} / {rows.length}</span>
        <div className="search-pill" style={{ background: 'var(--surface-alt)', width: 260, height: 38, marginLeft: 'auto' }}>
          <Search size={15} />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="재료명 검색" aria-label="재료 검색" />
        </div>
      </div>
      <p className="adm-hint" style={{ margin: '0 0 6px' }}>
        저장하면 이 재료를 쓰는 <b>모든 레시피에 일괄 적용</b>돼요(레시피에서 개별 수정한 링크 포함).
        레시피 폼에서 URL을 비워두면 항상 여기 마스터 링크가 적용돼요.
      </p>
      <p className="adm-hint" style={{ margin: '0 0 14px' }}>
        해제(✕)는 마스터만 지워요 — 이미 적용된 레시피 링크는 유지되고, 새 레시피 자동 적용만 멈춰요.
      </p>
      {err && <div className="adm-err">{err}</div>}
      {msg && <div className="adm-err" role="status" style={{ background: 'var(--brand-bg)', color: 'var(--on-tint-green)' }}>{msg}</div>}

      <table className="adm-table">
        <thead><tr><th>재료명</th><th>사용</th><th>상태</th><th style={{ width: '46%' }}>쿠팡 파트너스 URL</th><th /></tr></thead>
        <tbody>
          {view!.length === 0 && <tr><td colSpan={5} style={{ color: 'var(--text-faint)', padding: 18 }}>검색 결과가 없어요</td></tr>}
          {view!.map((r) => {
            const status = r.recipeCount === 0 ? '고아'
              : r.linkedRecipes === 0 ? '미연결'
              : r.linkedRecipes < r.recipeCount ? '일부' : '전체'
            const mixed = !r.masterUrl && r.urls.length > 1
            return (
              <tr key={r.name}>
                <td style={{ fontWeight: 600 }}>{r.name}</td>
                <td title="이 재료를 쓰는 레시피 수">{r.recipeCount}</td>
                <td>
                  <span className={`adm-pill ${status === '전체' ? 'ok' : status === '미연결' || status === '고아' ? 'warm' : ''}`}
                    title={status === '고아' ? '레시피에서 더는 안 쓰는 재료의 마스터 — 해제로 정리하세요' : `${r.linkedRecipes}/${r.recipeCount} 레시피 연결됨`}>
                    {status}{status === '일부' ? ` ${r.linkedRecipes}/${r.recipeCount}` : ''}
                  </span>
                </td>
                <td>
                  <input style={{ width: '100%' }} aria-label={`${r.name} URL`}
                    value={shownUrl(r)}
                    placeholder={mixed ? `여러 링크 혼재(${r.urls.length}종) — 저장하면 하나로 통일` : 'https://link.coupang.com/…'}
                    onChange={(e) => setEdit((s) => ({ ...s, [r.name]: e.target.value }))} />
                </td>
                <td style={{ whiteSpace: 'nowrap' }}>
                  <button className="adm-ic" title="저장(전 레시피 일괄 적용)" onClick={() => save(r)}><Check size={15} /></button>
                  {r.masterUrl && <button className="adm-ic danger" title="마스터 해제(기존 레시피 링크 유지)" onClick={() => unlink(r)}><X size={15} /></button>}
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
      <div style={{ height: 30 }} />
    </>
  )
}
