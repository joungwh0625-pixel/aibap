// 성장 백분위 계산 — WHO LMS [G0: docs 참조 growth-percentile]
// Z=((X/M)^L−1)/(L·S) (L=0이면 ln(X/M)/S — WHO 체중·신장 테이블엔 L=0 없음, 방어용 [G0 1b])
// |Z|>3 은 백분위 정밀 표기 대신 밴드(<1 / >99)로 [G0 D2 — restricted z·꼬리 오차 동시 해소]
import { WHO_WEIGHT, WHO_LENGTH, MAX_DAYS, type LmsRow } from '../data/growthLms'

export { MAX_DAYS }
export type Sex = 'boy' | 'girl'

/** 실존 날짜 검증 — Date.UTC 롤오버(2/31→3/3) 무경고 오답 방지 [G1 ★] */
export function isValidYmd(y: number, m: number, d: number): boolean {
  const dt = new Date(Date.UTC(y, m - 1, d))
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d
}

/** Y-M-D 정수 일수 — ms 차이·KST 자정 경계 오차 방지 [G0 7b] */
export function daysBetweenISO(a: string, b: string): number {
  const [ay, am, ad] = a.split('-').map(Number)
  const [by, bm, bd] = b.split('-').map(Number)
  return Math.round((Date.UTC(by, bm - 1, bd) - Date.UTC(ay, am - 1, ad)) / 86400000)
}

/** 지점 사이 선형 보간 — 편차는 qa/growth-verify.cjs 로 원본 전 일자 전수 검증 */
export function lmsAt(rows: LmsRow[], day: number): [number, number, number] {
  if (day <= rows[0][0]) return [rows[0][1], rows[0][2], rows[0][3]]
  const last = rows[rows.length - 1]
  if (day >= last[0]) return [last[1], last[2], last[3]]
  let i = 1
  while (rows[i][0] < day) i++
  const [d0, l0, m0, s0] = rows[i - 1]
  const [d1, l1, m1, s1] = rows[i]
  const t = (day - d0) / (d1 - d0)
  return [l0 + (l1 - l0) * t, m0 + (m1 - m0) * t, s0 + (s1 - s0) * t]
}

const erf = (x: number) => {
  // Abramowitz–Stegun 7.1.26 (|ε|<1.5e-7 — 백분위 표기에 충분 [G0 1d])
  const s = x < 0 ? -1 : 1
  x = Math.abs(x)
  const t = 1 / (1 + 0.3275911 * x)
  const y = 1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x)
  return s * y
}
const phi = (z: number) => (1 + erf(z / Math.SQRT2)) / 2

export interface GrowthResult {
  z: number
  pct: number            // 1~99 반올림(밴드 밖일 땐 경계값)
  band: 'low' | 'high' | null // |Z|>3 — 정밀 표기 대신 <1 / >99 + 상담 안내
  median: number         // 또래 중앙값(M)
}

export function growthPercentile(kind: 'weight' | 'length', sex: Sex, ageDays: number, value: number): GrowthResult {
  const rows = (kind === 'weight' ? WHO_WEIGHT : WHO_LENGTH)[sex]
  const [L, M, S] = lmsAt(rows, ageDays)
  const z = L !== 0 ? (Math.pow(value / M, L) - 1) / (L * S) : Math.log(value / M) / S
  const band = z < -3 ? 'low' : z > 3 ? 'high' : null
  const pct = Math.min(99, Math.max(1, Math.round(phi(z) * 100)))
  return { z, pct: band === 'low' ? 1 : band === 'high' ? 99 : pct, band, median: M }
}

/** 물리 범위 소프트 가드 [G0 D6·2c] */
export const PLAUSIBLE = { weight: [1, 25], length: [40, 110] } as const
