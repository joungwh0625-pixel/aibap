// 성장 계산 검증 — WHO 원본(일 단위) 전수 대조 + 공표 기준점 [G0 검증 계약]
// ①보간 LMS로 낸 백분위 vs 원본 LMS 백분위: 0~730일 전 일자 × 2성별 × 2지표 × Z∈{-2,-1,0,1,2} 최대 편차
// ②기준점: WHO 공표 중앙값(남0일 3.3464kg·49.8842cm 등)에서 50th
// 사용: node qa/growth-verify.cjs [원본 디렉터리] — 인자 없으면 ①(원본 대조) 스킵, ②(기준점)만 실행
const fs = require('fs')
const path = require('path')

const src = process.argv[2] || null // 없으면 레포 단독 모드(기준점만) [G1 P2]

// growth.ts 로직 미러(CJS — ts import 대신 동일 수식 검증)
const tsSrc = fs.readFileSync(path.join(__dirname, '..', 'src', 'data', 'growthLms.ts'), 'utf8')
const grab2 = (name) => {
  const m = tsSrc.match(new RegExp(name + '[^=]*= \\{\\s*boy: (\\[\\[.*?\\]\\]),\\s*girl: (\\[\\[.*?\\]\\])', 's'))
  return { boy: JSON.parse(m[1]), girl: JSON.parse(m[2]) }
}
const W = grab2('WHO_WEIGHT'), L = grab2('WHO_LENGTH')

function lmsAt(rows, day) {
  if (day <= rows[0][0]) return rows[0].slice(1)
  const last = rows[rows.length - 1]
  if (day >= last[0]) return last.slice(1)
  let i = 1
  while (rows[i][0] < day) i++
  const [d0, l0, m0, s0] = rows[i - 1], [d1, l1, m1, s1] = rows[i]
  const t = (day - d0) / (d1 - d0)
  return [l0 + (l1 - l0) * t, m0 + (m1 - m0) * t, s0 + (s1 - s0) * t]
}
const erf = (x) => { const s = x < 0 ? -1 : 1; x = Math.abs(x); const t = 1 / (1 + 0.3275911 * x); return s * (1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x)) }
const phi = (z) => (1 + erf(z / Math.SQRT2)) / 2
const zOf = ([l, m, s], x) => l !== 0 ? (Math.pow(x / m, l) - 1) / (l * s) : Math.log(x / m) / s
const xOf = ([l, m, s], z) => l !== 0 ? m * Math.pow(1 + l * s * z, 1 / l) : m * Math.exp(s * z)

function parse(file) {
  const rows = fs.readFileSync(path.join(src, file), 'utf8').trim().split('\n').slice(1)
  const map = { 1: new Map(), 2: new Map() }
  for (const r of rows) { const [sex, age, l, m, s] = r.split('\t'); map[sex].set(Number(age), [Number(l), Number(m), Number(s)]) }
  return map
}
const rawW = src ? parse('weianthro.txt') : null, rawL = src ? parse('lenanthro.txt') : null

let fail = 0
const check = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++ }

// ① 전수 편차(원본 필요)
let worst = 0, worstAt = ''
if (src) {
for (const [ours, raw, tag] of [[W, rawW, '체중'], [L, rawL, '신장']]) {
  for (const [sex, key] of [[1, 'boy'], [2, 'girl']]) {
    for (let d = 0; d <= 730; d++) {
      const lmsRaw = raw[sex].get(d)
      for (const zTrue of [-2, -1, 0, 1, 2]) {
        const x = xOf(lmsRaw, zTrue)                    // 원본 기준 정확히 z=zTrue인 측정값
        const pctTrue = phi(zTrue) * 100
        const pctOurs = phi(zOf(lmsAt(ours[key], d), x)) * 100
        const diff = Math.abs(pctTrue - pctOurs)
        if (diff > worst) { worst = diff; worstAt = `${tag} ${key} d${d} z${zTrue}` }
      }
    }
  }
}
check(worst < 0.5, `보간 전수 편차 최대 ${worst.toFixed(3)} 백분위 (${worstAt}) < 0.5`)
} else console.log('SKIP 원본 대조(디렉터리 미지정 — 기준점만 검사)')

// ② 공표 기준점 — 원본 자체 정합(추출 무결성)
check(Math.abs(W.boy[0][2] - 3.3464) < 1e-9, `남아 0일 체중 M=3.3464 (실제 ${W.boy[0][2]})`)
check(Math.abs(L.boy[0][2] - 49.8842) < 1e-9, `남아 0일 신장 M=49.8842 (실제 ${L.boy[0][2]})`)
check(Math.abs(W.girl[0][2] - 3.2322) < 1e-9, `여아 0일 체중 M=3.2322 (실제 ${W.girl[0][2]})`)
if (src) {
  const d365 = lmsAt(W.girl, 365)
  check(Math.abs(d365[1] - rawW[2].get(365)[1]) < 0.02, `여아 12개월 체중 M 보간 ${d365[1].toFixed(4)} ≈ 원본 ${rawW[2].get(365)[1]}`)
}
const z0 = zOf(lmsAt(W.boy, 0), 3.3464)
check(Math.abs(phi(z0) - 0.5) < 0.002, `중앙값 입력 → 50th (실제 ${(phi(z0) * 100).toFixed(2)})`)

console.log(`\n=== 성장 검증: ${fail === 0 ? 'ALL PASS' : fail + ' FAIL'} ===`)
process.exit(fail ? 1 : 0)
