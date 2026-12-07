import { kstToday } from './monthStage'

// 주 = KST 월요일 시작, [week_start, +7). [R2-D8]
export function ymd(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
export function todayISO(): string { return ymd(kstToday()) }

export function weekStartOf(dateISO?: string): string {
  const base = dateISO ? new Date(dateISO + 'T00:00:00') : kstToday()
  const day = base.getDay() // 0=일..6=토
  const diff = day === 0 ? -6 : 1 - day // 월요일로
  const mon = new Date(base)
  mon.setDate(base.getDate() + diff)
  return ymd(mon)
}
export function addWeeks(weekStartISO: string, n: number): string {
  const d = new Date(weekStartISO + 'T00:00:00')
  d.setDate(d.getDate() + n * 7)
  return ymd(d)
}
export function isPastWeek(weekStartISO: string): boolean {
  return weekStartISO < weekStartOf()
}

// ── 월 헬퍼 [R4 D25 월뷰] — KST, 그리드는 월요일 시작 주에 정렬 ──
export function monthStartOf(dateISO?: string): string {
  const base = dateISO ? new Date(dateISO + 'T00:00:00') : kstToday()
  return ymd(new Date(base.getFullYear(), base.getMonth(), 1))
}
export function addMonths(monthStartISO: string, n: number): string {
  const d = new Date(monthStartISO + 'T00:00:00')
  return ymd(new Date(d.getFullYear(), d.getMonth() + n, 1))
}
export function monthLabel(monthStartISO: string): string {
  const d = new Date(monthStartISO + 'T00:00:00')
  return `${d.getFullYear()}년 ${d.getMonth() + 1}월`
}
/** 월 그리드(월요일 시작, 42셀 이내) — inMonth로 앞뒤 패딩 구분 */
export function monthGrid(monthStartISO: string): { date: string; day: number; inMonth: boolean }[] {
  const first = new Date(monthStartISO + 'T00:00:00')
  const last = new Date(first.getFullYear(), first.getMonth() + 1, 0)
  const start = new Date(weekStartOf(ymd(first)) + 'T00:00:00')
  const cells: { date: string; day: number; inMonth: boolean }[] = []
  const cur = new Date(start)
  while (cur <= last || cur.getDay() !== 1) { // 마지막 주 일요일까지
    cells.push({ date: ymd(cur), day: cur.getDate(), inMonth: cur.getMonth() === first.getMonth() })
    cur.setDate(cur.getDate() + 1)
    if (cells.length >= 42) break
  }
  return cells
}
/** 월 범위 [1일, 다음달 1일) — 단일 조회용 */
export function monthRange(monthStartISO: string): { from: string; to: string } {
  return { from: monthStartISO, to: addMonths(monthStartISO, 1) }
}

const DOW = ['월', '화', '수', '목', '금', '토', '일']
export function weekDays(weekStartISO: string): { date: string; md: string; dow: string }[] {
  const start = new Date(weekStartISO + 'T00:00:00')
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(start)
    d.setDate(start.getDate() + i)
    return { date: ymd(d), md: `${d.getMonth() + 1}/${d.getDate()}`, dow: DOW[i] }
  })
}
export function weekLabel(weekStartISO: string): string {
  const days = weekDays(weekStartISO)
  return `${days[0].md} ~ ${days[6].md}`
}
