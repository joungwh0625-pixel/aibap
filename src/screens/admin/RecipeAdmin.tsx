import { useCallback, useEffect, useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { Plus, Star, Copy, Trash2, Search as SearchIcon, ArrowUp, ArrowDown, X } from 'lucide-react'
import { STAGES } from '../../data/constants'
import { useCategories, rootsOf, subsOf } from '../../lib/categories'
import { useAllergens } from '../../lib/allergens'
import {
  adminListRecipes, adminGetRecipe, adminSaveRecipe, adminSetPublished, adminSetFeatured,
  adminDuplicateRecipe, adminDeleteRecipe, adminBulkSetPublished, type AdminRecipeRow, type AdminRecipeDetail,
} from '../../lib/adminApi'
import ImageUpload from '../../components/ImageUpload'
import { supabase } from '../../lib/supabase'
import { calcNutrition, type CalcResult } from '../../lib/nutrition'

// ── 목록 ──
export function RecipeList() {
  const nav = useNavigate()
  const [sp] = useSearchParams() // 대시보드 드릴다운 딥링크(?stage=·?allergen=) [GH 7/17]
  const allergens = useAllergens()
  const [q, setQ] = useState('')
  const [fStage, setFStage] = useState(sp.get('stage') ?? '')
  const [fPub, setFPub] = useState<'' | 'y' | 'n'>(sp.get('pub') === 'n' ? 'n' : sp.get('pub') === 'y' ? 'y' : '')
  const [fAllergen, setFAllergen] = useState(sp.get('allergen') ?? '')
  const [rows, setRows] = useState<AdminRecipeRow[] | null>(null)
  const [busy, setBusy] = useState('')
  const [sel, setSel] = useState<Set<string>>(new Set()) // 선택 일괄 공개/비공개 [GH 7/17]

  const load = useCallback(() => { adminListRecipes(q, fStage, fPub, fAllergen).then(setRows) }, [q, fStage, fPub, fAllergen])
  useEffect(() => { const t = setTimeout(load, 250); return () => clearTimeout(t) }, [load])
  useEffect(() => { setSel(new Set()) }, [q, fStage, fPub, fAllergen]) // 필터 바뀌면 선택 초기화(안 보이는 행 오조작 방지)

  const toggleSel = (id: string) => setSel((s) => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n })
  const allSelected = !!rows?.length && sel.size === rows.length
  const bulkPub = async (v: boolean) => {
    const n = sel.size
    if (!n) return
    if (!confirm(`선택한 ${n}개 레시피를 ${v ? '공개' : '비공개'}로 바꿀까요?${v ? '' : '\n※ 검색용 정적 페이지는 다음 재배포 때 빠져요. 변경 후 재배포를 요청하세요.'}`)) return
    setBusy('bulk')
    const r = await adminBulkSetPublished([...sel], v)
    setBusy('')
    if (r === null) alert('일괄 변경에 실패했어요.')
    else { setSel(new Set()); load() }
  }

  const toggle = async (id: string, fn: (id: string, v: boolean) => Promise<boolean>, cur: boolean) => {
    setBusy(id); await fn(id, !cur); await load(); setBusy('')
  }
  const dup = async (id: string) => {
    setBusy(id)
    const r = await adminDuplicateRecipe(id)
    setBusy('')
    if (r.error) alert(r.error)
    else if (r.id) nav(`/admin/recipes/${r.id}`)
  }
  const del = async (id: string, title: string) => {
    if (!confirm(`'${title}' 레시피를 삭제할까요?\n식단표에 담긴 항목도 함께 사라져요. 보통은 '비공개'를 권장해요.`)) return
    setBusy(id); const ok = await adminDeleteRecipe(id); setBusy('')
    if (!ok) alert('삭제에 실패했어요.'); else load()
  }

  return (
    <>
      <div className="adm-head">
        <h1 className="adm-title">레시피 <span className="adm-count">{rows?.length ?? '–'}</span></h1>
        <div className="search-pill" style={{ background: 'var(--surface-alt)', width: 220, height: 38 }}>
          <SearchIcon size={15} />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="제목 검색" style={{ flex: 1, border: 'none', background: 'none', outline: 'none', fontSize: 13.5, color: 'var(--text)' }} />
        </div>
        <select value={fStage} onChange={(e) => setFStage(e.target.value)} className="adm-filter" aria-label="연령 필터">
          <option value="">전체 연령</option>
          {STAGES.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
        </select>
        <select value={fPub} onChange={(e) => setFPub(e.target.value as '' | 'y' | 'n')} className="adm-filter" aria-label="공개 필터">
          <option value="">전체 상태</option>
          <option value="y">공개</option>
          <option value="n">비공개</option>
        </select>
        <select value={fAllergen} onChange={(e) => setFAllergen(e.target.value)} className="adm-filter" aria-label="알러지 필터">
          <option value="">전체 성분</option>
          {(allergens ?? []).map((a) => <option key={a.key} value={a.key}>{a.label} 포함</option>)}
        </select>
        <button className="btn" style={{ width: 'auto', padding: '0 18px', height: 40 }} onClick={() => nav('/admin/recipes/new')}><Plus size={16} /> 새 레시피</button>
      </div>
      {sel.size > 0 && (
        <div className="adm-err" role="toolbar" aria-label="일괄 작업" style={{ background: 'var(--brand-bg)', color: 'var(--on-tint-green)', display: 'flex', alignItems: 'center', gap: 10 }}>
          <b>{sel.size}개 선택</b>
          <button className="adm-pill ok" disabled={busy === 'bulk'} onClick={() => bulkPub(true)}>일괄 공개</button>
          <button className="adm-pill" disabled={busy === 'bulk'} onClick={() => bulkPub(false)}>일괄 비공개</button>
          <button className="adm-pill" onClick={() => setSel(new Set())}>선택 해제</button>
        </div>
      )}
      <table className="adm-table">
        <thead><tr>
          <th style={{ width: 34 }}><input type="checkbox" aria-label="전체 선택" checked={allSelected}
            onChange={() => setSel(allSelected ? new Set() : new Set((rows ?? []).map((r) => r.id)))} /></th>
          <th>제목</th><th>연령</th><th>카테고리</th><th>조회</th><th>상태</th><th>추천핀</th><th /></tr></thead>
        <tbody>
          {(rows ?? []).map((r) => (
            <tr key={r.id}>
              <td><input type="checkbox" aria-label={`${r.title} 선택`} checked={sel.has(r.id)} onChange={() => toggleSel(r.id)} /></td>
              <td><button className="adm-link" onClick={() => nav(`/admin/recipes/${r.id}`)}>{r.title}</button></td>
              <td>{STAGES.find((s) => s.key === r.monthStage)?.label ?? r.monthStage}</td>
              <td>{r.category ?? '–'}</td>
              <td>{r.viewCount}</td>
              <td>
                <button className={`adm-pill ${r.isPublished ? 'ok' : ''}`} disabled={busy === r.id} onClick={() => toggle(r.id, adminSetPublished, r.isPublished)}>
                  {r.isPublished ? '공개' : '비공개'}
                </button>
              </td>
              <td>
                <button className={`adm-pill ${r.featuredAt ? 'warm' : ''}`} disabled={busy === r.id} aria-label="추천 핀" onClick={() => toggle(r.id, adminSetFeatured, !!r.featuredAt)}>
                  <Star size={13} fill={r.featuredAt ? 'currentColor' : 'none'} /> {r.featuredAt ? '핀' : '–'}
                </button>
              </td>
              <td style={{ whiteSpace: 'nowrap' }}>
                <button className="adm-ic" title="복제" disabled={busy === r.id} onClick={() => dup(r.id)}><Copy size={15} /></button>
                <button className="adm-ic danger" title="삭제" disabled={busy === r.id} onClick={() => del(r.id, r.title)}><Trash2 size={15} /></button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {rows && rows.length === 0 && <p style={{ color: 'var(--text-faint)', padding: 20 }}>레시피가 없어요.</p>}
    </>
  )
}

// ── 폼 ──
const EMPTY: AdminRecipeDetail = {
  slug: '', title: '', monthStage: 'early', nutrition: {}, allergenFlags: [], isPublished: false,
  ingredients: [{ name: '' }], steps: [{ body: '' }],
}
const slugify = (t: string) => {
  const s = t.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
  return s || `recipe-${Date.now().toString(36)}` // 한글 제목 → 빈 slug 방지 [G0 #9]
}

export function RecipeForm() {
  const nav = useNavigate()
  const { id } = useParams()
  const isNew = id === 'new'
  const cats = useCategories()
  const allergens = useAllergens()
  const [genBusy, setGenBusy] = useState(false) // AI 썸네일 [GH 7/19]
  const [d, setD] = useState<AdminRecipeDetail | null>(isNew ? { ...EMPTY, ingredients: [{ name: '' }], steps: [{ body: '' }] } : null)
  const [slugTouched, setSlugTouched] = useState(!isNew)
  const [nutri, setNutri] = useState<{ k: string; v: string }[]>([]) // 영양 kv 에디터 [G1 ★2]
  const [calc, setCalc] = useState<CalcResult | null>(null) // 자동 계산 미리보기 [R4 D26 — 적용 전 확인, 자동 덮어쓰기 없음]
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  const runCalc = async () => {
    if (!d) return
    setCalc(await calcNutrition(d.ingredients.filter((i) => i.name.trim()), d.servings))
  }
  // 4개 키만 갱신·수동 입력 무관 행 보존(자동 덮어쓰기 없음 [G1 #5])
  const applyCalc = () => {
    if (!calc?.total) return
    const auto: [string, string][] = [
      ['열량(근사)', `${calc.total.kcal}kcal`], ['탄수화물(근사)', `${calc.total.carb}g`],
      ['단백질(근사)', `${calc.total.protein}g`], ['지방(근사)', `${calc.total.fat}g`],
    ]
    setNutri((cur) => {
      const kept = cur.filter((r) => !auto.some(([k]) => k === r.k))
      return [...auto.map(([k, v]) => ({ k, v })), ...kept]
    })
    setCalc(null)
  }

  useEffect(() => {
    if (isNew || !id) return
    let a = true
    adminGetRecipe(id).then((r) => {
      if (!a) return
      setD(r)
      if (r) setNutri(Object.entries(r.nutrition).map(([k, v]) => ({ k, v: String(v) })))
      else setErr('레시피를 찾을 수 없어요')
    })
    return () => { a = false }
  }, [id, isNew])

  if (!d) return <p style={{ color: 'var(--text-faint)', padding: 20 }}>{err || '불러오는 중…'}</p>

  const set = (patch: Partial<AdminRecipeDetail>) => setD((cur) => cur ? { ...cur, ...patch } : cur)
  const roots = cats ? rootsOf(cats) : []
  const subs = cats && d.categoryId ? subsOf(cats, d.categoryId) : []

  const save = async () => {
    if (!d.title.trim()) return setErr('제목을 입력해 주세요')
    if (!d.slug.trim()) return setErr('slug를 입력해 주세요')
    const ings = d.ingredients.filter((i) => i.name.trim())
    const steps = d.steps.filter((s) => s.body.trim())
    if (!ings.length) return setErr('재료를 1개 이상 입력해 주세요')
    if (!steps.length) return setErr('조리 순서를 1개 이상 입력해 주세요')
    setBusy(true); setErr('')
    const nutrition = Object.fromEntries(nutri.filter((n) => n.k.trim() && n.v.trim()).map((n) => [n.k.trim(), n.v.trim()]))
    let res = await adminSaveRecipe({ ...d, nutrition, ingredients: ings, steps })
    if (res.error && /slug가 이미/.test(res.error) && isNew) {
      res = await adminSaveRecipe({ ...d, nutrition, slug: `${d.slug}-${Date.now().toString(36).slice(-4)}`, ingredients: ings, steps }) // 충돌 재시도 [G0 #9, 신규만 — 편집 충돌은 수동]
    }
    setBusy(false)
    if (res.error) setErr(res.error)
    else nav('/admin/recipes')
  }

  const row = (i: number, patch: Partial<AdminRecipeDetail['ingredients'][0]>) =>
    set({ ingredients: d.ingredients.map((x, k) => (k === i ? { ...x, ...patch } : x)) })
  const stepRow = (i: number, body: string) => set({ steps: d.steps.map((x, k) => (k === i ? { ...x, body } : x)) })
  const move = (arr: 'ingredients' | 'steps', i: number, dir: -1 | 1) => {
    const list = [...d[arr]] as any[]
    const j = i + dir
    if (j < 0 || j >= list.length) return
    ;[list[i], list[j]] = [list[j], list[i]]
    set({ [arr]: list } as any)
  }

  return (
    <>
      <div className="adm-head">
        <h1 className="adm-title">{isNew ? '새 레시피' : '레시피 편집'}</h1>
        <label className="adm-check" style={{ marginLeft: 'auto' }}>
          <input type="checkbox" checked={d.isPublished} onChange={(e) => set({ isPublished: e.target.checked })} /> 공개
        </label>
        <button className="btn" style={{ width: 'auto', padding: '0 22px', height: 40 }} disabled={busy} onClick={save}>{busy ? '저장 중…' : '저장'}</button>
      </div>
      {err && <div className="adm-err">{err}</div>}

      <div className="adm-form">
        <label>제목
          <input value={d.title} onChange={(e) => { set({ title: e.target.value }); if (!slugTouched) set({ slug: slugify(e.target.value) }) }} placeholder="예: 소고기 애호박 이유식" />
        </label>
        <label>slug(주소)
          <input value={d.slug} onChange={(e) => { setSlugTouched(true); set({ slug: e.target.value }) }} placeholder="beef-zucchini" />
        </label>
        <label>연령
          <select value={d.monthStage} onChange={(e) => set({ monthStage: e.target.value })}>
            {STAGES.map((s) => <option key={s.key} value={s.key}>{s.label} ({s.months})</option>)}
          </select>
        </label>
        <label>1차 카테고리
          <select value={d.categoryId ?? ''} onChange={(e) => set({ categoryId: e.target.value || undefined, mainIngredientId: undefined })}>
            <option value="">선택 안 함</option>
            {roots.map((c) => <option key={c.id} value={c.id}>{c.emoji ? `${c.emoji} ` : ''}{c.name}{c.isActive ? '' : ' (비활성)'}</option>)}
          </select>
        </label>
        <label>2차(메인 재료)
          <select value={d.mainIngredientId ?? ''} disabled={!d.categoryId} onChange={(e) => set({ mainIngredientId: e.target.value || undefined })}>
            <option value="">{d.categoryId ? '선택 안 함' : '1차를 먼저 선택'}</option>
            {subs.map((c) => <option key={c.id} value={c.id}>{c.name}{c.isActive ? '' : ' (비활성)'}</option>)}
          </select>
        </label>
        <label>분량 <input value={d.servings ?? ''} onChange={(e) => set({ servings: e.target.value || undefined })} placeholder="2회분" /></label>
        <label>시간(분) <input type="number" value={d.cookMinutes ?? ''} onChange={(e) => set({ cookMinutes: e.target.value ? +e.target.value : undefined })} /></label>
        <label>난이도(1~3) <input type="number" min={1} max={3} value={d.difficulty ?? ''} onChange={(e) => set({ difficulty: e.target.value ? +e.target.value : undefined })} /></label>
        <label className="wide">한 줄 소개 <input value={d.summary ?? ''} onChange={(e) => set({ summary: e.target.value || undefined })} /></label>
        <div className="wide">
          <ImageUpload value={d.thumbnailUrl} folder={`recipes/${d.id ?? 'new'}`} onChange={(url) => set({ thumbnailUrl: url })}
            label="썸네일 이미지" hint="(선택 — 없으면 이모지 표시)" height={96} />
          {/* AI 생성 [GH 7/19] — 저장된 레시피의 재료·스텝을 읽고 생성(≈58원/장). 마음에 안 들면 다시 누르면 재생성 */}
          {!isNew && d.id && (
            <button className="adm-pill" disabled={genBusy} style={{ marginTop: 6 }} onClick={async () => {
              setGenBusy(true); setErr('')
              try {
                const { data: s } = await supabase.auth.getSession()
                const token = s.session?.access_token
                if (!token) throw new Error('세션이 만료됐어요 — 새로고침 후 다시')
                const r = await fetch('/api/gen-thumb', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify({ slug: d.slug }) })
                const j = await r.json()
                if (!r.ok) throw new Error(j.error ?? `생성 실패(${r.status})`)
                set({ thumbnailUrl: j.url })
              } catch (e) { setErr(e instanceof Error ? e.message : '썸네일 생성에 실패했어요') }
              setGenBusy(false)
            }}>{genBusy ? '생성 중… (10~30초)' : '🎨 AI 썸네일 생성 (레시피 기반)'}</button>
          )}
          {/* 서버가 DB에 저장된 재료·스텝을 읽으므로, 편집 중 내용은 반영 안 됨 — 오해 차단 */}
          {!isNew && d.id && <p className="adm-hint" style={{ marginTop: 4 }}>저장된 재료·조리 순서를 읽고 그려요. 방금 고친 내용을 반영하려면 먼저 저장하세요.</p>}
          {isNew && <p className="adm-hint" style={{ marginTop: 4 }}>AI 썸네일 생성은 레시피를 먼저 저장한 뒤 편집 화면에서 쓸 수 있어요.</p>}
        </div>
        <div className="wide">
          <span className="adm-label">알러지 유발 성분 <span className="adm-hint">(22종 — 카테고리 탭 옆 '알러지 성분' 메뉴에서 관리)</span></span>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 6 }}>
            {(allergens ?? []).filter((a) => a.isActive || d.allergenFlags.includes(a.key)).map((a) => (
              <button key={a.key} className={`chip ${d.allergenFlags.includes(a.key) ? 'on' : ''}`} aria-pressed={d.allergenFlags.includes(a.key)}
                onClick={() => set({ allergenFlags: d.allergenFlags.includes(a.key) ? d.allergenFlags.filter((x) => x !== a.key) : [...d.allergenFlags, a.key] })}>
                {a.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      <h2 className="adm-sub">재료 <span className="adm-hint">쿠팡 링크는 coupang.com / link.coupang.com만 허용</span></h2>
      {d.ingredients.map((ing, i) => (
        <div key={i} className="adm-row">
          <input style={{ flex: 2 }} value={ing.name} onChange={(e) => row(i, { name: e.target.value })} placeholder="재료명" />
          <input style={{ flex: 1 }} value={ing.amount ?? ''} onChange={(e) => row(i, { amount: e.target.value || undefined })} placeholder="양 (30g)" />
          <input style={{ flex: 3 }} value={ing.coupangUrl ?? ''} onChange={(e) => row(i, { coupangUrl: e.target.value || undefined })} placeholder="쿠팡 파트너스 URL (선택)" />
          <button className="adm-ic" onClick={() => move('ingredients', i, -1)} aria-label="위로"><ArrowUp size={14} /></button>
          <button className="adm-ic" onClick={() => move('ingredients', i, 1)} aria-label="아래로"><ArrowDown size={14} /></button>
          <button className="adm-ic danger" onClick={() => set({ ingredients: d.ingredients.filter((_, k) => k !== i) })} aria-label="행 삭제"><X size={15} /></button>
        </div>
      ))}
      <button className="adm-add" onClick={() => set({ ingredients: [...d.ingredients, { name: '' }] })}><Plus size={14} /> 재료 추가</button>

      <h2 className="adm-sub">조리 순서 <span className="adm-hint">단계별 사진을 넣으면 이해가 쉬워요</span></h2>
      {d.steps.map((s, i) => (
        <div key={i} className="adm-row" style={{ alignItems: 'flex-start' }}>
          <span className="adm-stepno" style={{ marginTop: 7 }}>{i + 1}</span>
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 6 }}>
            <input value={s.body} onChange={(e) => stepRow(i, e.target.value)} placeholder="조리 설명" />
            <ImageUpload value={s.imageUrl} folder={`recipes/${d.id ?? 'new'}/steps`} height={64} label="" hint=""
              onChange={(url) => set({ steps: d.steps.map((x, k) => (k === i ? { ...x, imageUrl: url } : x)) })} />
          </div>
          <button className="adm-ic" onClick={() => move('steps', i, -1)} aria-label="위로"><ArrowUp size={14} /></button>
          <button className="adm-ic" onClick={() => move('steps', i, 1)} aria-label="아래로"><ArrowDown size={14} /></button>
          <button className="adm-ic danger" onClick={() => set({ steps: d.steps.filter((_, k) => k !== i) })} aria-label="행 삭제"><X size={15} /></button>
        </div>
      ))}
      <button className="adm-add" onClick={() => set({ steps: [...d.steps, { body: '' }] })}><Plus size={14} /> 순서 추가</button>

      <h2 className="adm-sub">영양 정보 <span className="adm-hint">예: 열량 / 85kcal (선택)</span>
        <button className="adm-add" style={{ marginLeft: 10 }} onClick={runCalc}>재료로 자동 계산(근사)</button>
      </h2>
      {calc && (
        <div className="adm-cat" style={{ marginBottom: 10 }}>
          {calc.total ? (
            <>
              <p style={{ margin: 0, fontSize: 13 }}>
                <b>{calc.perServing ? `근사 합산 · 1회분(총 ${calc.servings}회분 나눔)` : '근사 합산 · 재료 전량 총합(분량을 "N회분"으로 쓰면 1회분 환산)'}</b>
                {' '}열량 {calc.total.kcal}kcal · 탄수화물 {calc.total.carb}g · 단백질 {calc.total.protein}g · 지방 {calc.total.fat}g
              </p>
              <p style={{ margin: '6px 0 0', fontSize: 12, color: 'var(--text-muted)' }}>
                매칭: {calc.matched.map((m2) => `${m2.ingredient}→${m2.food} ${m2.grams}g${m2.note ? `(${m2.note})` : ''}`).join(' · ')}
              </p>
            </>
          ) : <p style={{ margin: 0, fontSize: 13, color: 'var(--text-faint)' }}>매칭된 재료가 없어요.</p>}
          {calc.failed.length > 0 && (
            <p style={{ margin: '6px 0 0', fontSize: 12, color: 'var(--danger)' }}>
              미계산: {calc.failed.map((f) => `${f.ingredient}(${f.reason})`).join(', ')} — 값에 미포함, 필요하면 수동 보정
            </p>
          )}
          <p style={{ margin: '6px 0 0', fontSize: 11.5, color: 'var(--warn-fg, #9a5b00)' }}>⚠️ 재료 영양값은 검수 전 수기 근사치 기반 — 적용 전 매칭·값을 확인하세요.</p>
          {calc.total && (
            <button className="chip on" style={{ height: 34, marginTop: 8 }} onClick={applyCalc}>영양 정보에 적용</button>
          )}
        </div>
      )}
      {nutri.map((n, i) => (
        <div key={i} className="adm-row" style={{ maxWidth: 480 }}>
          <input style={{ flex: 1 }} value={n.k} onChange={(e) => setNutri(nutri.map((x, k) => (k === i ? { ...x, k: e.target.value } : x)))} placeholder="항목 (열량)" />
          <input style={{ flex: 1 }} value={n.v} onChange={(e) => setNutri(nutri.map((x, k) => (k === i ? { ...x, v: e.target.value } : x)))} placeholder="값 (85kcal)" />
          <button className="adm-ic danger" onClick={() => setNutri(nutri.filter((_, k) => k !== i))} aria-label="행 삭제"><X size={15} /></button>
        </div>
      ))}
      <button className="adm-add" onClick={() => setNutri([...nutri, { k: '', v: '' }])}><Plus size={14} /> 영양 항목 추가</button>
      <div style={{ height: 40 }} />
    </>
  )
}
