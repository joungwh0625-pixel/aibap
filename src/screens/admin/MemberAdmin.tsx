import { useCallback, useEffect, useState } from 'react'
import { ChevronLeft, ChevronRight, Search as SearchIcon } from 'lucide-react'
import { supabase } from '../../lib/supabase'

// 회원 관리 탭 [GH 7/17] — 검색(이메일·닉네임)·권한 필터·페이지네이션·권한 부여/해제
type J = Record<string, any>
const PAGE = 15

export default function MemberAdmin() {
  const [q, setQ] = useState('')
  const [roleFilter, setRoleFilter] = useState<'' | 'admin' | 'user'>('')
  const [page, setPage] = useState(0)
  const [data, setData] = useState<J | null>(null)
  const [err, setErr] = useState('')

  const load = useCallback(() => {
    supabase.rpc('admin_list_members', { p_limit: PAGE, p_offset: page * PAGE, p_query: q.trim(), p_role: roleFilter })
      .then(({ data: d, error }) => {
        if (error) { setErr(error.message); return }
        setData(d as J)
      })
  }, [q, roleFilter, page])
  useEffect(() => { const t = setTimeout(load, 250); return () => clearTimeout(t) }, [load]) // 검색 debounce
  useEffect(() => { setPage(0) }, [q, roleFilter]) // 조건 변경 시 첫 페이지로

  const total = data?.total ?? 0
  const pages = Math.max(1, Math.ceil(total / PAGE))

  const toggleRole = async (m: J) => {
    const next = m.role === 'admin' ? 'user' : 'admin'
    const label = next === 'admin' ? '관리자로 지정' : '관리자 해제'
    if (!confirm(`'${m.email}'을(를) ${label}할까요?${next === 'admin' ? '\n관리자는 전체 회원·콘텐츠를 관리할 수 있어요.' : ''}`)) return
    const { error } = await supabase.rpc('admin_set_role', { p_user_id: m.id, p_role: next })
    if (error) { setErr(/본인의 권한/.test(error.message) ? '본인의 권한은 변경할 수 없어요(다른 관리자에게 요청).' : `변경 실패: ${error.message}`); return }
    setErr(''); load()
  }

  return (
    <>
      <div className="adm-head">
        <h1 className="adm-title">회원 <span className="adm-count">{total}</span></h1>
        <div className="search-pill" style={{ background: 'var(--surface-alt)', width: 280, height: 38 }}>
          <SearchIcon size={15} />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="이메일·닉네임 검색"
            style={{ flex: 1, border: 'none', background: 'none', outline: 'none', fontSize: 13.5, color: 'var(--text)' }} />
        </div>
        <select value={roleFilter} onChange={(e) => setRoleFilter(e.target.value as '' | 'admin' | 'user')} className="adm-filter" aria-label="권한 필터">
          <option value="">전체 권한</option>
          <option value="admin">관리자만</option>
          <option value="user">일반만</option>
        </select>
      </div>
      {err && <div className="adm-err">{err}</div>}

      <table className="adm-table">
        <thead><tr><th>닉네임</th><th>이메일</th><th>아이</th><th>스크랩</th><th>최근 방문</th><th>가입일</th><th>권한</th></tr></thead>
        <tbody>
          {(data?.rows ?? []).map((m: J) => (
            <tr key={m.id}>
              <td>{m.display_name || '–'}</td>
              <td>{m.email}</td>
              <td>{m.child_count}</td>
              <td>{m.scrap_count}</td>
              <td>{m.last_visit ?? '–'}</td>
              <td>{String(m.created_at).slice(0, 10)}</td>
              <td>
                <button className={`adm-pill ${m.role === 'admin' ? 'warm' : ''}`} title={m.role === 'admin' ? '관리자 해제' : '관리자 지정'} onClick={() => toggleRole(m)}>
                  {m.role === 'admin' ? '관리자' : '일반'}
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {data && (data.rows ?? []).length === 0 && <p style={{ color: 'var(--text-faint)', padding: 20 }}>조건에 맞는 회원이 없어요.</p>}

      <div style={{ display: 'flex', alignItems: 'center', gap: 10, justifyContent: 'center', marginTop: 12 }}>
        <button className="adm-ic" disabled={page === 0} onClick={() => setPage((p) => p - 1)} aria-label="이전 페이지"><ChevronLeft size={16} /></button>
        <span style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>{page + 1} / {pages}</span>
        <button className="adm-ic" disabled={page + 1 >= pages} onClick={() => setPage((p) => p + 1)} aria-label="다음 페이지"><ChevronRight size={16} /></button>
      </div>
    </>
  )
}
