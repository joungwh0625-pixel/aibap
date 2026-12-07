import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { LogIn, NotebookPen } from 'lucide-react'
import { useAuth, useAuthReady } from '../lib/authStore'
import { useChild, getActiveChildId } from '../lib/childStore'
import { useIsDesktop } from '../lib/useIsDesktop'
import { monthStartOf } from '../lib/week'
import { loadRoadmap } from '../lib/roadmapStore'
import MonthView from '../components/MonthView'
import { useMeta } from '../lib/meta'

// 다이어리 v2 [7/18 위스키] — 월 달력 단일 뷰(주뷰 폐지). 날짜 탭 → 하루 페이지(/diary/:date).
// 기존 "완식/절반 버튼 나열" 노출 문제 해소: 달력은 도트 요약만, 기록·일기는 하루 페이지에서.
export default function Diary() {
  useMeta({ noindex: true }) // 개인 화면 — 색인 금지 [최종QC P2]
  const nav = useNavigate()
  const session = useAuth()
  const ready = useAuthReady()
  const child = useChild()
  const isDesktop = useIsDesktop()
  const [monthStart, setMonthStart] = useState(() => monthStartOf())
  const childId = getActiveChildId()

  useEffect(() => { loadRoadmap(childId) }, [childId])

  const pageTitle = !isDesktop && <h1 style={{ fontSize: 18, fontWeight: 800, margin: 0, padding: '16px var(--pad) 0' }}>다이어리</h1>
  if (!ready) return <>{pageTitle}<div style={{ padding: 40, textAlign: 'center', color: 'var(--text-faint)' }}>불러오는 중…</div></>
  if (!session) return <>{pageTitle}<Gate title="로그인하고 하루를 기록하세요" sub="사진 일기와 식사·배변·영양제 기록을 한 곳에." onCta={() => nav('/login?returnTo=/diary')} /></>
  if (!child) return <>{pageTitle}<Gate title="아이 정보를 등록해 주세요" sub="아이별 기록을 관리해 드려요." onCta={() => nav('/onboarding')} /></>

  return (
    <div style={isDesktop ? { maxWidth: 720, margin: '0 auto', paddingTop: 12 } : undefined}>
      {pageTitle}
      {childId && <MonthView childId={childId} monthStart={monthStart} onMonthChange={setMonthStart} onPickDay={(d) => nav(`/diary/${d}`)} />}
      <div style={{ height: 20 }} />
    </div>
  )
}

function Gate({ title, sub, onCta }: { title: string; sub: string; onCta: () => void }) {
  return (
    <div className="empty">
      <span className="em-ic"><NotebookPen size={40} /></span>
      <span className="em-title">{title}</span>
      <span className="em-sub">{sub}</span>
      <button className="btn" style={{ width: 'auto', padding: '0 24px', marginTop: 8 }} onClick={onCta}><LogIn size={17} /> 시작하기</button>
    </div>
  )
}
