import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { ChevronLeft, ChevronRight, ImagePlus, Pencil, X, Check, NotebookPen } from 'lucide-react'
import { useAuth, useAuthReady } from '../lib/authStore'
import { useChild, getActiveChildId } from '../lib/childStore'
import { useIsDesktop } from '../lib/useIsDesktop'
import { todayISO, weekStartOf } from '../lib/week'
import { getWeekPlan, MEALS, slotKey, slotTitle, slotFullTitle, slotConflictsAll, type WeekPlan } from '../lib/mealPlan'
import { useDiary, loadDiaryRange, setMealLog, mealLogKey, EATEN_OPTS, saveNote, uploadDiaryPhoto } from '../lib/diaryStore'
import { useRoadmap, loadRoadmap, isTestDate } from '../lib/roadmapStore'
import { downscaleToBlob } from '../lib/image'
import DiaryCard from '../components/DiaryCard'
import { useMeta } from '../lib/meta'

const MAX_PHOTOS = 3
const addDays = (iso: string, n: number) => {
  const d = new Date(iso + 'T00:00:00'); d.setDate(d.getDate() + n)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
const dayTitle = (iso: string) => {
  const d = new Date(iso + 'T00:00:00')
  return `${d.getMonth() + 1}월 ${d.getDate()}일 (${'일월화수목금토'[d.getDay()]})`
}

/** 하루 페이지 [다이어리 v2] — ①사진 일기(맛로그 패턴) ②식단·식사량 ③배변·영양제(접힘) */
export default function DiaryDay() {
  useMeta({ noindex: true }) // 개인 화면 — 색인 금지 [최종QC P2]
  const { date = '' } = useParams()
  const nav = useNavigate()
  const session = useAuth()
  const ready = useAuthReady()
  const child = useChild()
  const isDesktop = useIsDesktop()
  const diary = useDiary()
  const roadmap = useRoadmap()
  const childId = getActiveChildId()
  const valid = /^\d{4}-\d{2}-\d{2}$/.test(date) && !isNaN(new Date(date + 'T00:00:00').getTime())
  const [plan, setPlan] = useState<WeekPlan | null>(null)
  const [compose, setCompose] = useState(false)

  useEffect(() => { if (!valid) nav('/diary', { replace: true }) }, [valid, nav])
  useEffect(() => { loadRoadmap(childId) }, [childId])
  useEffect(() => { if (childId && valid) loadDiaryRange(childId, date, date) }, [childId, date, valid])

  const genRef = useRef(0)
  const loadPlan = useCallback(async () => {
    if (!childId || !valid) { setPlan({}); return }
    const my = ++genRef.current
    setPlan(null) // 아이 전환 오염 차단 [G1 ★1]
    const data = await getWeekPlan(childId, weekStartOf(date))
    if (my === genRef.current) setPlan(data ?? {}) // 실패 시 계획 없음 폴백 [최종QC]
  }, [childId, date, valid])
  useEffect(() => { loadPlan() }, [loadPlan])

  if (!ready || !valid) return <div style={{ padding: 40, textAlign: 'center', color: 'var(--text-faint)' }}>불러오는 중…</div>
  // 즉시 리다이렉트 금지 — child는 세션 후 비동기 로드라 첫 렌더에 null(튕김 레이스). 게이트 렌더로 대기 [v2 QC]
  if (!session || !child) {
    return (
      <div style={{ padding: 40, textAlign: 'center', color: 'var(--text-faint)' }}>
        {!session ? <>로그인이 필요해요. <button className="tool-link" style={{ background: 'none', border: 'none' }} onClick={() => nav('/login?returnTo=/diary')}>로그인</button></> : '아이 정보 불러오는 중…'}
      </div>
    )
  }

  const today = todayISO()
  const isFuture = date > today
  const body = diary.notes[date] ?? ''
  const photos = diary.notePhotos[date] ?? []
  const hasEntry = !!body || photos.length > 0
  const testEntry = Object.entries(roadmap).find(([, s]) => s.status === 'testing')
  const testing = !!(testEntry && testEntry[1].testStartDate && isTestDate(testEntry[1].testStartDate, date))

  return (
    <div style={isDesktop ? { maxWidth: 720, margin: '0 auto', paddingTop: 12 } : undefined}>
      {/* 헤더=뒤로+타이틀만, 날짜 이동은 별도 스테퍼 줄 — 헤더에 컨트롤 섞임 해소 [GH 7/19] */}
      <div className="headerbar">
        <button className="h-back" onClick={() => nav('/diary')} aria-label="달력으로"><ChevronLeft size={24} /></button>
        <h1 className="h-title">다이어리</h1>
      </div>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10, padding: '12px var(--pad) 2px' }}>
        <button aria-label="이전 날" onClick={() => nav(`/diary/${addDays(date, -1)}`, { replace: true })} style={navBtn}><ChevronLeft size={20} /></button>
        <span style={{ fontSize: 15.5, fontWeight: 800, minWidth: 132, textAlign: 'center' }}>{date === today ? '오늘' : dayTitle(date)}</span>
        <button aria-label="다음 날" onClick={() => nav(`/diary/${addDays(date, 1)}`, { replace: true })} style={navBtn}><ChevronRight size={20} /></button>
      </div>

      {/* ① 사진 일기 (맛로그 패턴) */}
      <div style={{ padding: '6px var(--pad) 0' }}>
        {hasEntry ? (
          <div>
            {photos.length > 0 && <PhotoStrip photos={photos} />}
            {body && <p className="dd-body">{body}</p>}
            <button className="chip" style={{ height: 34, marginTop: photos.length || body ? 8 : 0 }} onClick={() => setCompose(true)}><Pencil size={13} /> 일기 수정</button>
          </div>
        ) : isFuture ? (
          <div style={{ padding: '14px 12px', border: '1px dashed var(--border-strong)', borderRadius: 12, color: 'var(--text-faint)', fontSize: 12.5 }}>
            일기는 당일부터 남길 수 있어요.
          </div>
        ) : (
          <button onClick={() => setCompose(true)}
            style={{ width: '100%', border: '1.5px dashed var(--border-strong)', borderRadius: 16, background: 'var(--surface-alt)', padding: '26px 16px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8, color: 'var(--text-muted)' }}>
            <NotebookPen size={26} style={{ color: 'var(--brand)' }} />
            <span style={{ fontSize: 14.5, fontWeight: 800 }}>{date === today ? '오늘 기록하기' : '이 날 기록하기'}</span>
            <span style={{ fontSize: 12.5 }}>사진과 함께 하루를 남겨보세요</span>
          </button>
        )}
      </div>

      {/* ② 식단·식사량 */}
      <h2 style={secTitle}>식사</h2>
      <div style={{ padding: '0 var(--pad)', display: 'flex', flexDirection: 'column', gap: 10 }}>
        {isFuture ? (
          <p style={{ margin: 0, fontSize: 12.5, color: 'var(--text-faint)' }}>식사량 기록은 당일부터 남길 수 있어요.</p>
        ) : MEALS.map((m) => {
          const log = diary.meals[mealLogKey(date, m.key)]
          const rsAll = plan?.[slotKey(date, m.key)]
          const rs = rsAll?.filter((x) => !x.deleted)
          const planned = slotTitle(rs)
          const conflict = slotConflictsAll(rsAll, child.allergies).length > 0
          return (
            <div key={m.key} style={{ border: '1px solid var(--border-soft)', borderRadius: 12, padding: '10px 12px' }}>
              <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, marginBottom: 8 }}>
                <span style={{ fontSize: 13, fontWeight: 800, color: 'var(--text-muted)' }}>{m.label}</span>
                <span style={{ fontSize: 12, color: conflict ? 'var(--danger)' : 'var(--text-faint)', fontWeight: conflict ? 700 : 400, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {conflict ? '⚠ ' : ''}{log?.recipeTitle ?? planned ?? '계획 없음'}
                </span>
              </div>
              <div style={{ display: 'flex', gap: 6 }} role="group" aria-label={`${m.label} 식사량`}>
                {EATEN_OPTS.map((o) => (
                  <button key={o.key} className={`chip ${log?.eaten === o.key ? 'on' : ''}`} aria-pressed={log?.eaten === o.key}
                    style={{ flex: 1, justifyContent: 'center', height: 38 }}
                    onClick={async () => {
                      if (!childId) return
                      const first = rs?.[0]
                      const ok = await setMealLog(childId, date, m.key, o.key, first ? { recipeId: first.recipeId, title: slotFullTitle(rs) } : undefined)
                      if (!ok) alert('식사량 저장에 실패했어요. 네트워크를 확인해 주세요.')
                    }}>
                    {o.label}
                  </button>
                ))}
              </div>
            </div>
          )
        })}
      </div>

      {/* ③ 배변·영양제 (기존 카드, 메모는 일기로 승격) */}
      <h2 style={secTitle}>기록</h2>
      {childId && !isFuture && <DiaryCard childId={childId} date={date} testing={testing} hideNote />}
      {isFuture && <p style={{ margin: '0 var(--pad)', fontSize: 12.5, color: 'var(--text-faint)' }}>배변·영양제 기록은 당일부터예요.</p>}
      <div style={{ height: 24 }} />

      {compose && childId && (
        <ComposeSheet date={date} childId={childId} initBody={body} initPhotos={photos} onClose={() => setCompose(false)} />
      )}
    </div>
  )
}

/** 사진 스트립 — 스냅 스와이프 + 도트/장수 표시(여러 장 인지 [GH 7/18]) */
function PhotoStrip({ photos }: { photos: string[] }) {
  const ref = useRef<HTMLDivElement>(null)
  const [idx, setIdx] = useState(0)
  const onScroll = () => { const el = ref.current; if (el) setIdx(Math.round(el.scrollLeft / el.clientWidth)) }
  const go = (i: number) => { const el = ref.current; if (el) el.scrollTo({ left: i * el.clientWidth, behavior: 'smooth' }) }
  return (
    <div style={{ position: 'relative' }}>
      <div ref={ref} className="dd-photos" aria-label="일기 사진" onScroll={onScroll}>
        {photos.map((u, i) => (
          <div key={i} className="dd-photo">
            <img src={u} alt="" aria-hidden className="dd-photo-blur" />
            <img src={u} alt={`일기 사진 ${i + 1}`} className="dd-photo-main" />
          </div>
        ))}
      </div>
      {photos.length > 1 && (
        <>
          <button className="dd-arrow left" aria-label="이전 사진" disabled={idx === 0} onClick={() => go(Math.max(0, idx - 1))}><ChevronLeft size={20} /></button>
          <button className="dd-arrow right" aria-label="다음 사진" disabled={idx === photos.length - 1} onClick={() => go(Math.min(photos.length - 1, idx + 1))}><ChevronRight size={20} /></button>
          <span className="dd-count">{idx + 1}/{photos.length}</span>
          <div className="dd-dots">
            {photos.map((_, i) => (
              <button key={i} aria-label={`사진 ${i + 1} 보기`} onClick={() => go(i)}
                className={`dd-dot ${i === idx ? 'on' : ''}`} />
            ))}
          </div>
        </>
      )}
    </div>
  )
}

/** 일기 작성/수정 시트 — 사진 최대 3장(다운스케일→Storage) + 본문 */
function ComposeSheet({ date, childId, initBody, initPhotos, onClose }: {
  date: string; childId: string; initBody: string; initPhotos: string[]; onClose: () => void
}) {
  const [body, setBody] = useState(initBody)
  const [photos, setPhotos] = useState<string[]>(initPhotos)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const fileRef = useRef<HTMLInputElement>(null)

  const pick = async (files: FileList | null) => {
    if (!files?.length) return
    setErr('')
    const room = MAX_PHOTOS - photos.length
    const list = [...files].slice(0, room)
    if (!list.length) { setErr(`사진은 최대 ${MAX_PHOTOS}장까지예요`); return }
    setBusy(true)
    try {
      for (const f of list) {
        if (!/^image\//.test(f.type)) continue
        const blob = await downscaleToBlob(f)
        const url = await uploadDiaryPhoto(date, blob)
        if (!url) throw new Error('업로드 실패')
        setPhotos((p) => [...p, url])
      }
    } catch { setErr('사진 업로드에 실패했어요. 다시 시도해 주세요.') }
    setBusy(false)
  }

  const save = async () => {
    setBusy(true)
    const ok = await saveNote(childId, date, body, photos)
    setBusy(false)
    if (!ok) { setErr('저장에 실패했어요'); return }
    onClose()
  }

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-card" role="dialog" aria-modal="true" aria-label="일기 쓰기" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 480 }}>
        <div style={{ display: 'flex', alignItems: 'center', marginBottom: 12 }}>
          <h2 style={{ fontSize: 16, fontWeight: 800, margin: 0, flex: 1 }}>{dayTitle(date)} 일기</h2>
          <button className="adm-ic" aria-label="닫기" onClick={onClose}><X size={17} /></button>
        </div>

        {/* 사진 */}
        <div style={{ display: 'flex', gap: 8, marginBottom: 12, flexWrap: 'wrap' }}>
          {photos.map((u, i) => (
            <div key={u} style={{ position: 'relative' }}>
              <img src={u} alt={`사진 ${i + 1}`} style={{ width: 84, height: 84, objectFit: 'cover', borderRadius: 12 }} />
              <button aria-label="사진 삭제" onClick={() => setPhotos((p) => p.filter((x) => x !== u))}
                style={{ position: 'absolute', top: -7, right: -7, width: 22, height: 22, borderRadius: '50%', border: 'none', background: 'var(--text)', color: '#fff', display: 'grid', placeItems: 'center' }}><X size={12} /></button>
            </div>
          ))}
          {photos.length < MAX_PHOTOS && (
            <button onClick={() => fileRef.current?.click()} disabled={busy} aria-label="사진 추가"
              style={{ width: 84, height: 84, border: '1.5px dashed var(--border-strong)', borderRadius: 12, background: 'none', color: 'var(--text-faint)', display: 'grid', placeItems: 'center' }}>
              <ImagePlus size={20} />
            </button>
          )}
          <input ref={fileRef} type="file" accept="image/*" multiple hidden onChange={(e) => { pick(e.target.files); e.target.value = '' }} />
        </div>

        <textarea value={body} onChange={(e) => setBody(e.target.value)} rows={5} maxLength={1000} autoFocus={!initBody}
          placeholder="오늘 하루는 어땠나요? (첫 반응, 컨디션, 남기고 싶은 순간…)"
          style={{ width: '100%', border: '1px solid var(--border-strong)', borderRadius: 12, padding: 12, fontSize: 14, resize: 'vertical', background: 'var(--surface)' }} />
        {err && <p style={{ margin: '8px 0 0', fontSize: 12.5, color: 'var(--danger)' }} role="alert">{err}</p>}

        <div style={{ display: 'flex', gap: 8, marginTop: 14 }}>
          {(initBody || initPhotos.length > 0) && (
            <button className="btn ghost" style={{ flex: 0.7, color: 'var(--danger)' }} disabled={busy}
              onClick={async () => {
                if (!confirm('이 날의 일기를 삭제할까요? (사진 포함)')) return
                setBusy(true)
                const ok = await saveNote(childId, date, '', [])
                setBusy(false)
                if (ok) onClose(); else setErr('삭제에 실패했어요')
              }}>삭제</button>
          )}
          <button className="btn ghost" style={{ flex: 1 }} onClick={onClose} disabled={busy}>취소</button>
          <button className="btn" style={{ flex: 1 }} onClick={save} disabled={busy || (!body.trim() && photos.length === 0)}>
            <Check size={16} /> {busy ? '저장 중…' : '저장'}
          </button>
        </div>
      </div>
    </div>
  )
}

const navBtn: React.CSSProperties = { background: 'none', border: 'none', color: 'var(--text-muted)', padding: 6, display: 'flex', fontSize: 20, fontWeight: 700 }
const secTitle: React.CSSProperties = { fontSize: 14, fontWeight: 800, margin: '20px var(--pad) 8px', color: 'var(--text)' }
