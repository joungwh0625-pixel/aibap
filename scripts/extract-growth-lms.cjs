// WHO Child Growth Standards → src/data/growthLms.ts 생성기 [G0 D1·D8]
// 원본: https://github.com/WorldHealthOrganization/anthro/tree/master/data-raw/growthstandards
//   weianthro.txt(체중-for-age)·lenanthro.txt(신장-for-age), 일 단위 0~1856일, sex 1=남 2=여.
// 지점: 0~8주는 주 단위(신생아 급성장 — 보간 오차 억제) + 2~24개월 월 단위(round(30.4375m)).
// 검증: qa/growth-verify.cjs 가 원본 전 일자 대비 보간 편차를 전수 측정.
// 사용: node scripts/extract-growth-lms.cjs <원본 디렉터리>
const fs = require('fs')
const path = require('path')

const src = process.argv[2]
if (!src) { console.error('사용법: node scripts/extract-growth-lms.cjs <weianthro.txt·lenanthro.txt 디렉터리>'); process.exit(1) }

const DAYS = [
  ...Array.from({ length: 15 }, (_, d) => d),                          // 0~14일 일 단위 — 생리적 체중감소 곡선 비단조(주 단위 보간도 4.5백분위 편차 실측)
  ...Array.from({ length: 102 }, (_, w) => 21 + w * 7),                // 21~728일 주 단위 — 월 단위는 초기 곡률서 1.5백분위 편차 실측
  730, // 컷=730일(만 24개월 미만) — 731일부터 신장이 서서 재기(H) 기준으로 불연속(-0.67cm) [G0 1c 실측]
]

function parse(file) {
  const rows = fs.readFileSync(path.join(src, file), 'utf8').trim().split('\n').slice(1)
  const map = { 1: new Map(), 2: new Map() }
  for (const r of rows) {
    const [sex, age, l, m, s] = r.split('\t')
    map[sex].set(Number(age), [Number(l), Number(m), Number(s)])
  }
  return map
}

const wt = parse('weianthro.txt')
const len = parse('lenanthro.txt')
const pick = (map, sex) => DAYS.map((d) => { const v = map[sex].get(d); if (!v) throw new Error(`no day ${d}`); return [d, ...v] })

const out = `// WHO Child Growth Standards — LMS 지점 데이터 (자동 생성: scripts/extract-growth-lms.cjs, 수기 편집 금지)
// 출처: WHO Multicentre Growth Reference Study — github.com/WorldHealthOrganization/anthro data-raw (일 단위 원본에서 추출)
// 한국 2017 소아청소년 성장도표는 0~24개월(35개월까지 신장) 구간에 WHO 표준을 채택 — 이 계산기는 0~24개월만 다룬다 [G0 D1].
// 지점: 0~14일 일 단위(생리적 체중감소 비단조) + 21~728일 주 단위 + 730(컷 — 731일부터 신장 서서재기 불연속). 지점 사이 선형 보간(편차는 qa/growth-verify.cjs 전수 검증, 최대 0.163백분위).
// 형식: [일수, L, M, S]
export type LmsRow = [number, number, number, number]
export const WHO_WEIGHT: Record<'boy' | 'girl', LmsRow[]> = {
  boy: ${JSON.stringify(pick(wt, 1))},
  girl: ${JSON.stringify(pick(wt, 2))},
}
export const WHO_LENGTH: Record<'boy' | 'girl', LmsRow[]> = {
  boy: ${JSON.stringify(pick(len, 1))},
  girl: ${JSON.stringify(pick(len, 2))},
}
export const MAX_DAYS = ${DAYS[DAYS.length - 1]} // 24개월
`
fs.writeFileSync(path.join(__dirname, '..', 'src', 'data', 'growthLms.ts'), out)
console.log(`생성: ${DAYS.length}지점 × 2성별 × 2지표 → src/data/growthLms.ts (MAX ${DAYS[DAYS.length - 1]}일)`)
