import type { MonthStage } from '../data/types'

/** Asia/Seoul 기준 오늘 (표시/추천용 클라 미러 — 권위 원천은 서버 month_stage_of) */
export function kstToday(): Date {
  const now = new Date()
  const utc = now.getTime() + now.getTimezoneOffset() * 60000
  return new Date(utc + 9 * 3600000)
}

/** 만 개월 (생일 도달일 기준) */
export function monthsFromBirth(birthISO: string, ref: Date = kstToday()): number {
  const b = new Date(birthISO + 'T00:00:00')
  if (isNaN(b.getTime())) return 0
  let m = (ref.getFullYear() - b.getFullYear()) * 12 + (ref.getMonth() - b.getMonth())
  if (ref.getDate() < b.getDate()) m -= 1
  return Math.max(0, m)
}

/** 월령 단계 — decisions.md D12 고정 경계 (4개월 미만은 early 클램프) */
export function stageOf(birthISO: string, ref?: Date): MonthStage {
  const m = monthsFromBirth(birthISO, ref)
  if (m < 7) return 'early'
  if (m < 10) return 'mid'
  if (m < 13) return 'late'
  if (m < 19) return 'complete'
  return 'toddler'
}

/** "우리 아이 N개월" 표기 (4개월 미만 안내 포함) */
export function ageLabel(birthISO: string): string {
  const m = monthsFromBirth(birthISO)
  if (m < 4) return `${m}개월 · 이유식 시작 전`
  return `${m}개월`
}
