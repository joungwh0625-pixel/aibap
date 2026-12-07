import { useEffect, useRef, useState } from 'react'
import { ChevronDown, Plus, X, Baby, Pill, StickyNote, Check } from 'lucide-react'
import { todayISO } from '../lib/week'
import {
  useDiary, useSupplements, loadSupplements, addPoop, removePoop, toggleCheck, saveNote,
  addSupplement, setSupplementActive, POOP_OPTS,
} from '../lib/diaryStore'

/** 오늘의 기록 카드 [R4 D24] — 배변·영양제(+메모). 오늘=펼침, 타 날짜=요약 접힘(#3). 미래=비활성(#6).
 *  v2: 하루 페이지에서는 메모가 일기 본문으로 승격 → hideNote로 숨김 */
export default function DiaryCard({ childId, date, testing, hideNote }: { childId: string; date: string; testing?: boolean; hideNote?: boolean }) {
  const diary = useDiary()
  const sups = useSupplements()
  const today = todayISO()
  const isToday = date === today
  const isFuture = date > today
  const [open, setOpen] = useState(isToday)
  const [noteDraft, setNoteDraft] = useState('')
  const [noteDirty, setNoteDirty] = useState(false)
  const [manage, setManage] = useState(false)
  const [nName, setNName] = useState('')
  const [nTiming, setNTiming] = useState('')
  const [err, setErr] = useState('')

  useEffect(() => { loadSupplements(childId) }, [childId])
  useEffect(() => { setOpen(isToday); setNoteDirty(false) }, [date, isToday])
  useEffect(() => { if (!noteDirty) setNoteDraft(diary.notes[date] ?? '') }, [diary.notes, date, noteDirty])
  // 날짜 전환·이탈 시 미저장 메모 초안 자동 저장(오터치 유실 방지) [G1 #11]
  // ref 갱신은 effect(3단계)에서만 — cleanup(2단계) 시점엔 항상 "이전 날짜" 상태가 들어있음
  const draftRef = useRef({ date, draft: '', dirty: false })
  useEffect(() => { draftRef.current = { date, draft: noteDraft, dirty: noteDirty } }, [date, noteDraft, noteDirty])
  useEffect(() => () => {
    const p = draftRef.current
    if (p.dirty && p.draft.trim() !== (diary.notes[p.date] ?? '')) saveNote(childId, p.date, p.draft) // best-effort
  }, [date, childId]) // eslint-disable-line

  const poops = diary.poops.filter((p) => p.date === date)
  const activeSups = (sups ?? []).filter((s) => s.isActive)
  // 분자=활성 영양제 체크만(체크 후 비활성화해도 "3/2" 안 됨) [G1 #10]
  const checked = (diary.checks[date] ?? []).filter((id) => activeSups.some((s) => s.id === id))
  const note = diary.notes[date] ?? ''

  // 미래=비활성 안내(기능 실종으로 안 보이게) [G1 #12·G0 #6]
  if (isFuture) {
    return (
      <div style={{ margin: '14px var(--pad) 0', border: '1px dashed var(--border-strong)', borderRadius: 14, padding: '13px 14px', fontSize: 12.5, color: 'var(--text-faint)' }}>
        하루 기록(식사량·배변·영양제·메모)은 당일부터 남길 수 있어요.
      </div>
    )
  }

  const summary = `배변 ${poops.length}회 · 영양제 ${checked.length}/${activeSups.length}${!hideNote && note ? ' · 메모 있음' : ''}`

  return (
    <div style={{ margin: '14px var(--pad) 0', border: '1px solid var(--border-soft)', borderRadius: 14, background: 'var(--surface)' }}>
      <button onClick={() => setOpen((v) => !v)} aria-expanded={open}
        style={{ display: 'flex', alignItems: 'center', gap: 8, width: '100%', padding: '13px 14px', background: 'none', border: 'none', textAlign: 'left' }}>
        <Baby size={16} style={{ color: 'var(--brand)' }} />
        <span style={{ flex: 1, fontSize: 14, fontWeight: 800, color: 'var(--text)' }}>하루 기록</span>
        {!open && <span style={{ fontSize: 12, color: 'var(--text-faint)' }}>{summary}</span>}
        <ChevronDown size={16} style={{ color: 'var(--text-faint)', transform: open ? 'rotate(180deg)' : 'none', transition: 'transform .15s' }} />
      </button>

      {open && (
        <div style={{ padding: '0 14px 14px', display: 'flex', flexDirection: 'column', gap: 14 }}>
          {testing && <p style={{ margin: 0, fontSize: 12, color: 'var(--warn-fg, #9a5b00)', background: 'var(--warn-bg, #fff4e5)', borderRadius: 8, padding: '8px 10px', lineHeight: 1.5 }}>🧪 알러지 테스트 중 — 배변 상태·식사 반응 기록이 판정에 도움이 돼요.</p>}

          {/* 배변 */}
          <div>
            <div style={rowHead}><span style={rowTitle}>배변</span><span style={{ fontSize: 12, color: 'var(--text-faint)' }}>{poops.length}회</span></div>
            {poops.length > 0 && (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 8 }}>
                {poops.map((p) => (
                  <span key={p.id} className="chip" style={{ height: 32, gap: 4 }}>
                    {POOP_OPTS.find((o) => o.key === p.status)?.label}{p.atTime ? ` ${p.atTime.slice(0, 5)}` : ''}
                    <button aria-label="배변 기록 삭제" onClick={() => removePoop(p.id)} style={{ background: 'none', border: 'none', color: 'var(--text-faint)', padding: 2, display: 'flex' }}><X size={12} /></button>
                  </span>
                ))}
              </div>
            )}
            <div style={{ display: 'flex', gap: 6 }}>
              {POOP_OPTS.map((o) => (
                <button key={o.key} className="chip" style={{ flex: 1, justifyContent: 'center', height: 38 }}
                  onClick={async () => { if (!(await addPoop(childId, date, o.key, isToday))) setErr('저장에 실패했어요') }}>
                  <Plus size={13} /> {o.label}
                </button>
              ))}
            </div>
          </div>

          {/* 영양제 */}
          <div>
            <div style={rowHead}>
              <span style={rowTitle}>영양제</span>
              <button onClick={() => setManage((v) => !v)} style={{ background: 'none', border: 'none', color: 'var(--text-faint)', fontSize: 12, padding: 2 }}>{manage ? '완료' : '관리'}</button>
            </div>
            {activeSups.length === 0 && !manage ? (
              <button className="adm-add" style={{ width: '100%', justifyContent: 'center' }} onClick={() => setManage(true)}><Plus size={14} /> 영양제 등록</button>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {(manage ? (sups ?? []) : activeSups).map((s) => (
                  <div key={s.id} style={{ display: 'flex', alignItems: 'center', gap: 10, opacity: s.isActive ? 1 : 0.5 }}>
                    {!manage ? (
                      <button role="checkbox" aria-checked={checked.includes(s.id)} aria-label={s.name}
                        onClick={() => toggleCheck(childId, date, s.id)}
                        style={{ width: 24, height: 24, borderRadius: 7, border: checked.includes(s.id) ? 'none' : '2px solid #9aa4af', background: checked.includes(s.id) ? 'var(--brand)' : 'none', display: 'grid', placeItems: 'center', flexShrink: 0 }}>
                        {checked.includes(s.id) && <Check size={15} color="#fff" />}
                      </button>
                    ) : <Pill size={16} style={{ color: 'var(--text-faint)' }} />}
                    <span style={{ flex: 1, fontSize: 13.5, color: 'var(--text)' }}>{s.name}{s.timing ? <span style={{ color: 'var(--text-faint)', fontSize: 12 }}> · {s.timing}</span> : null}</span>
                    {manage && (
                      <button className="chip" style={{ height: 30 }} onClick={() => setSupplementActive(childId, s.id, !s.isActive)}>{s.isActive ? '숨김' : '복원'}</button>
                    )}
                  </div>
                ))}
                {manage && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 4 }}>
                    <div style={{ display: 'flex', gap: 6 }}>
                      <input value={nName} onChange={(e) => setNName(e.target.value)} placeholder="영양제 이름" maxLength={50} style={inp} />
                      <input value={nTiming} onChange={(e) => setNTiming(e.target.value)} placeholder="시기(아침)" maxLength={30} style={{ ...inp, flex: 0.6 }} />
                    </div>
                    <button className="chip on" aria-label="영양제 추가" style={{ height: 38, justifyContent: 'center' }} disabled={!nName.trim()}
                      onClick={async () => { const e = await addSupplement(childId, nName, nTiming); if (e) setErr(e); else { setNName(''); setNTiming('') } }}>
                      <Plus size={14} /> 추가
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* 메모 (v2: 하루 페이지에선 일기로 대체) */}
          {!hideNote && <div>
            <div style={rowHead}><span style={rowTitle}><StickyNote size={13} style={{ verticalAlign: '-2px', marginRight: 4 }} />메모</span></div>
            <textarea value={noteDraft} onChange={(e) => { setNoteDraft(e.target.value); setNoteDirty(true) }} rows={2} maxLength={1000}
              placeholder="특이사항 (수유량, 컨디션, 이상 반응 등)"
              style={{ width: '100%', border: '1px solid var(--border-strong)', borderRadius: 10, padding: 10, fontSize: 13.5, resize: 'vertical', background: 'var(--surface)' }} />
            {noteDirty && (
              <button className="chip on" style={{ height: 34, marginTop: 6 }}
                onClick={async () => { if (await saveNote(childId, date, noteDraft)) setNoteDirty(false); else setErr('저장에 실패했어요') }}>
                메모 저장
              </button>
            )}
          </div>}

          {err && <p style={{ margin: 0, fontSize: 12, color: 'var(--danger)' }} role="alert">{err}</p>}
        </div>
      )}
    </div>
  )
}

const rowHead: React.CSSProperties = { display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 7 }
const rowTitle: React.CSSProperties = { fontSize: 13, fontWeight: 800, color: 'var(--text-muted)' }
const inp: React.CSSProperties = { flex: 1, height: 38, border: '1px solid var(--border-strong)', borderRadius: 9, padding: '0 10px', fontSize: 13 }
