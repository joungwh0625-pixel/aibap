import { useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { FlaskConical, ChevronRight } from 'lucide-react'
import { getActiveChildId } from '../lib/childStore'
import { useRoadmap, loadRoadmap, testDay, testDone, TEST_LEN } from '../lib/roadmapStore'
import { roadmapFood } from '../data/allergyRoadmap'

/** 홈 진입 배너 — 진행 중 테스트가 있으면 그걸 노출(판정 유도), 없으면 로드맵 안내 [GH #2]. */
export default function RoadmapEntry({ style }: { style?: React.CSSProperties }) {
  const nav = useNavigate()
  const childId = getActiveChildId()
  const roadmap = useRoadmap()
  useEffect(() => { loadRoadmap(childId) }, [childId])

  const entry = Object.entries(roadmap).find(([, s]) => s.status === 'testing')
  if (entry) {
    const [key, st] = entry
    const f = roadmapFood(key)
    const done = testDone(st.testStartDate)
    return (
      <button className="rm-active" style={{ margin: 0, width: '100%', ...style }} onClick={() => nav('/roadmap')}>
        <FlaskConical size={17} />
        <span style={{ flex: 1, textAlign: 'left' }}>
          <b>{f?.name ?? '진행 중인 재료'}</b> 알러지 테스트 중 · D+{testDay(st.testStartDate)}/{TEST_LEN}
          {done && <span className="rm-active-cta"> 판정하기</span>}
        </span>
        {done ? <span className="badge-warn">판정 대기</span> : <ChevronRight size={16} />}
      </button>
    )
  }
  return null // 안내 배너는 LNB(도구 메뉴)로 이동 — 진행 중 테스트만 홈 노출 [GH 7/18 #5]
}
