import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Info } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { adminStats } from '../../lib/adminApi'
import { allergenLabelOf } from '../../lib/allergens'
import { STAGES } from '../../data/constants'

const stageKo = (s: string) => STAGES.find((x) => x.key === s)?.label ?? s

type J = Record<string, any>
const STAT_LABELS: [string, string, string?][] = [
  ['recipes_published', '공개 레시피'], ['recipes_total', '전체 레시피'], ['members', '회원'],
  ['children', '등록 아이'], ['scraps', '스크랩'], ['meal_slots', '식단 담김', '식단표에 담긴 끼니 수(슬롯) 누적'],
]

// 대시보드 = 지표 전용. 회원 검색·권한 관리는 '회원' 탭으로 분리 [GH 7/17]
export default function Dashboard() {
  const nav = useNavigate()
  const [stats, setStats] = useState<J | null>(null)
  const [visits, setVisits] = useState<J | null>(null)
  const [top, setTop] = useState<J | null>(null)
  const [childStats, setChildStats] = useState<J | null>(null)
  const [apiUsage, setApiUsage] = useState<J[] | null>(null)

  useEffect(() => {
    let a = true
    adminStats().then((s) => a && setStats(s))
    supabase.rpc('admin_visit_stats').then(({ data }) => a && setVisits(data as J))
    supabase.rpc('admin_top_recipes').then(({ data }) => a && setTop(data as J))
    supabase.rpc('admin_child_stats').then(({ data }) => a && setChildStats(data as J))
    supabase.from('api_usage_log').select('*').order('day', { ascending: false }).limit(60)
      .then(({ data }) => a && setApiUsage((data as J[]) ?? []))
    return () => { a = false }
  }, [])

  const trend: { date: string; n: number }[] = visits?.trend ?? []
  const maxN = Math.max(1, ...trend.map((t) => t.n))

  return (
    <>
      <h1 className="adm-title">대시보드</h1>

      {/* 방문 지표 [S3 #12: KST 자정 경계·기기 단위(비회원 포함, 참고치)] */}
      <h2 className="adm-sub" style={{ marginTop: 18 }}>방문 <span className="adm-hint" title="KST 자정 경계 · 앱 접속 기준 하루 1회 카운트 · 비회원은 기기 단위(참고치)"><Info size={12} style={{ verticalAlign: '-2px' }} /> DAU=오늘 방문 기기·회원</span></h2>
      <div className="adm-stats">
        <div className="adm-stat"><div className="n">{visits ? visits.dau : '–'}</div><div className="l">DAU (오늘)</div></div>
        <div className="adm-stat"><div className="n">{visits ? visits.dau_members : '–'}</div><div className="l">DAU 회원만</div></div>
        <div className="adm-stat"><div className="n">{visits ? visits.wau : '–'}</div><div className="l">WAU (7일)</div></div>
        <div className="adm-stat"><div className="n">{visits ? visits.mau : '–'}</div><div className="l">MAU (30일)</div></div>
      </div>
      {trend.length > 0 && (
        <div style={{ display: 'flex', alignItems: 'flex-end', gap: 4, height: 64, marginTop: 12, padding: '0 4px' }}>
          {trend.map((t) => (
            <div key={t.date} title={`${t.date} · ${t.n}`} style={{ flex: 1, background: 'var(--brand-bg)', borderRadius: 4, height: `${Math.max(8, (t.n / maxN) * 100)}%`, position: 'relative' }}>
              <div style={{ position: 'absolute', inset: 'auto 0 0 0', height: '100%', background: 'var(--brand)', opacity: .25, borderRadius: 4 }} />
            </div>
          ))}
        </div>
      )}

      {/* 서비스 카드 — 클릭 시 해당 관리 화면으로 드릴다운 [GH 7/17] */}
      <h2 className="adm-sub">서비스</h2>
      <div className="adm-stats">
        {STAT_LABELS.map(([k, label, tip]) => {
          const to = STAT_LINKS[k]
          return (
            <button key={k} className="adm-stat" title={tip ?? (to ? '클릭해서 보기' : undefined)} disabled={!to}
              onClick={() => to && nav(to)} style={{ textAlign: 'left', border: '1px solid var(--border-soft)', cursor: to ? 'pointer' : 'default' }}>
              <div className="n">{stats ? (stats[k] ?? 0) : '–'}</div>
              <div className="l">{label}{tip && <Info size={11} style={{ verticalAlign: '-2px', marginLeft: 3 }} />}</div>
            </button>
          )
        })}
      </div>

      {/* 콘텐츠 TOP + 아이 분포 — 타이틀=전체 표, 행=상세/필터 딥링크 [GH 7/17] */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 18, marginTop: 22 }}>
        <TopList title="스크랩 TOP 5" rows={top ? (top.scrapped ?? []).map((r: J) => ({ ...r, to: r.id ? `/admin/recipes/${r.id}` : undefined })) : null}
          onTitle={() => nav('/admin/recipe-stats?m=scrap')} onRow={(r) => r.to && nav(r.to)} />
        <TopList title="식단 담김 TOP 5" rows={top ? (top.planned ?? []).map((r: J) => ({ ...r, to: r.id ? `/admin/recipes/${r.id}` : undefined })) : null}
          onTitle={() => nav('/admin/recipe-stats?m=plan')} onRow={(r) => r.to && nav(r.to)} />
        <TopList title="아이 연령 분포" rows={childStats ? (childStats.by_stage ?? []).map((s: J) => ({ title: stageKo(s.stage), n: s.n, to: `/admin/recipes?stage=${s.stage}` })) : null}
          onRow={(r) => r.to && nav(r.to)} hint="행 클릭 = 해당 연령 레시피" />
        <TopList title="아이 알러지 TOP" rows={childStats ? (childStats.top_allergies ?? []).map((s: J) => ({ title: allergenLabelOf(s.key), n: s.n, to: `/admin/recipes?allergen=${s.key}` })) : null}
          onRow={(r) => r.to && nav(r.to)} hint="행 클릭 = 해당 성분 포함 레시피" />
      </div>

      {/* AI API 사용량 — 스크립트 자기기록 기반 추정치, 정본은 구글 청구서 [0021, GH 7/17] */}
      <h2 className="adm-sub" style={{ marginTop: 22 }}>AI API 사용 <span className="adm-hint" title="이미지 생성 스크립트가 기록한 추정치 — 최종 금액은 Google AI Studio 청구서 기준"><Info size={12} style={{ verticalAlign: '-2px' }} /> 추정치</span></h2>
      {apiUsage === null ? <p className="adm-hint">불러오는 중…</p>
        : apiUsage.length === 0 ? <p className="adm-hint">기록 없음</p>
        : (() => {
          const byDay = new Map<string, { gen: number; qc: number; cost: number }>()
          for (const r of apiUsage) {
            const d = byDay.get(r.day) ?? { gen: 0, qc: 0, cost: 0 }
            if (r.kind === 'image-gen') d.gen += r.calls; else d.qc += r.calls
            d.cost += Number(r.est_cost_krw)
            byDay.set(r.day, d)
          }
          const days = [...byDay.entries()].sort((a, b) => b[0].localeCompare(a[0])).slice(0, 14)
          const month = apiUsage.filter((r) => r.day.slice(0, 7) === days[0]?.[0].slice(0, 7))
            .reduce((s, r) => s + Number(r.est_cost_krw), 0)
          return (
            <>
              <div className="adm-stats">
                <div className="adm-stat"><div className="n">{Math.round(month).toLocaleString()}원</div><div className="l">이번 달 누적(추정)</div></div>
              </div>
              <table className="adm-table" style={{ marginTop: 10, maxWidth: 560 }}>
                <thead><tr><th>날짜</th><th>이미지 생성</th><th>이미지 QC</th><th>추정 비용</th></tr></thead>
                <tbody>
                  {days.map(([day, d]) => (
                    <tr key={day}><td>{day}</td><td>{d.gen}회</td><td>{d.qc}회</td><td>{Math.round(d.cost).toLocaleString()}원</td></tr>
                  ))}
                </tbody>
              </table>
            </>
          )
        })()}

      <div style={{ height: 30 }} />
    </>
  )
}

type TopRow = { title: string; n: number; to?: string }
function TopList({ title, rows, onTitle, onRow, hint }: { title: string; rows: TopRow[] | null; onTitle?: () => void; onRow?: (r: TopRow) => void; hint?: string }) {
  return (
    <div className="adm-cat" style={{ margin: 0 }}>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
        {onTitle ? (
          <button className="adm-cat-name" onClick={onTitle} style={{ fontSize: 13.5, background: 'none', border: 'none', padding: 0, textDecoration: 'underline', textDecorationColor: 'var(--border-strong)', cursor: 'pointer' }}>{title} ›</button>
        ) : <span className="adm-cat-name" style={{ fontSize: 13.5 }}>{title}</span>}
        {hint && <span className="adm-hint">{hint}</span>}
      </div>
      {rows === null ? <p className="adm-hint" style={{ margin: '8px 0 0' }}>불러오는 중…</p>
        : rows.length === 0 ? <p className="adm-hint" style={{ margin: '8px 0 0' }}>데이터 없음</p>
        : rows.map((r, i) => (
          <button key={i} onClick={() => onRow?.(r)} disabled={!onRow || !r.to}
            style={{ display: 'flex', gap: 8, padding: '6px 0', fontSize: 13, borderBottom: '1px solid var(--border-soft)', width: '100%', background: 'none', border: 'none', borderTop: 'none', borderLeft: 'none', borderRight: 'none', textAlign: 'left', alignItems: 'baseline', cursor: r.to ? 'pointer' : 'default' }}>
            <b style={{ color: 'var(--brand)' }}>{i + 1}</b>
            <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: 'var(--text)' }}>{r.title}</span>
            <span style={{ color: 'var(--text-faint)' }}>{r.n}</span>
          </button>
        ))}
    </div>
  )
}

const STAT_LINKS: Record<string, string | undefined> = {
  recipes_published: '/admin/recipes?pub=y', recipes_total: '/admin/recipes', members: '/admin/members',
  children: '/admin/members', scraps: '/admin/recipe-stats?m=scrap', meal_slots: '/admin/recipe-stats?m=plan',
}
