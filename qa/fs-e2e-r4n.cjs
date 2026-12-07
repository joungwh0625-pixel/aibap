// R4-3 영양 자동계산 E2E — 파싱 엄격·매칭·실패목록·적용
const { chromium } = require('playwright')
const BASE = process.env.BASE || 'http://localhost:5180'
const ADMIN = { email: 'admin@aibap.test', pw: require('./creds.cjs').pw }
let fail = 0
const check = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++ }

;(async () => {
  const errs = []
  const b = await chromium.launch({ channel: 'chrome' })
  const ctx = await b.newContext({ viewport: { width: 1280, height: 1000 } })
  const p = await ctx.newPage()
  p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()) })
  p.on('pageerror', (e) => errs.push('PE: ' + e.message))
  const T = (ms = 600) => p.waitForTimeout(ms)

  await p.goto(BASE + '/login?returnTo=/admin/recipes/new', { waitUntil: 'networkidle' }); await T()
  await p.fill('input[aria-label="이메일"]', ADMIN.email)
  await p.fill('input[aria-label="비밀번호"]', ADMIN.pw)
  await p.getByRole('button', { name: '로그인' }).click()
  await p.waitForURL(/recipes\/new/, { timeout: 10000 }); await T(1200)

  // 재료: 매칭 2건(다진 소고기 30g·애호박 1.5g) + 실패 2건(우유 150ml·아기치즈 1/2장)
  await p.fill('input[placeholder="재료명"]', '다진 소고기')
  await p.fill('input[placeholder="양 (30g)"]', '30g')
  for (const [n, a] of [['애호박', '1.5g'], ['우유', '150ml'], ['아기치즈', '1/2장']]) {
    await p.getByRole('button', { name: /재료 추가/ }).click(); await T(150)
    const rows = p.locator('input[placeholder="재료명"]')
    await rows.nth(await rows.count() - 1).fill(n)
    const amts = p.locator('input[placeholder="양 (30g)"]')
    await amts.nth(await amts.count() - 1).fill(a)
  }
  await p.getByRole('button', { name: /자동 계산/ }).click(); await T(1200)
  const body = await p.textContent('body')
  check(/재료 전량 총합/.test(body), '분량 미입력 → 전량 총합 라벨(★2 — 1회분 거짓 라벨 금지)')
  check(/다진 소고기→소고기 30g/.test(body) && /애호박→애호박 1.5g/.test(body), '매칭 쌍 표시(#3)')
  // R4b D30: ml≈g 근사·낱개(1/2장=9g) 환산이 계산에 포함
  check(/우유→우유 150g\(ml≈g\)/.test(body), 'ml≈g 근사 계산(D30, 위스키 GH)')
  check(/아기치즈→아기치즈 9g\(0.5장=9g\)/.test(body), '1/2장 낱개 환산(D30)')
  check(/검수 전 수기 근사치/.test(body), '검수 경고 상시(#7)')
  // 값: 소고기 44.4 + 애호박 0.33 + 우유 97.5 + 치즈 24.3 ≈ 167kcal
  check(/열량 16[67]kcal/.test(body), '근사값 정합(167kcal 내외)')
  // 분량 2회분 입력 → 1회분 환산(절반)
  await p.fill('input[placeholder="2회분"]', '2회분')
  await p.getByRole('button', { name: /자동 계산/ }).click(); await T(900)
  const body2 = await p.textContent('body')
  check(/1회분\(총 2회분 나눔\)/.test(body2) && /열량 8[34]kcal/.test(body2), '회분 환산(★2: 167→83kcal)')
  await p.getByRole('button', { name: '영양 정보에 적용' }).click(); await T(400)
  const kcalInput = await p.locator('input[placeholder="항목 (열량)"]').first().inputValue()
  check(kcalInput.includes('근사'), '적용 → kv에 (근사) 라벨')
  await p.screenshot({ path: 'qa/shots-r4/nutrition.png' })

  console.log('\n=== errors:', errs.length, '==='); errs.forEach((e) => console.log(' -', e))
  console.log(`\n=== R4-3 E2E: ${fail === 0 && errs.length === 0 ? 'ALL PASS' : `${fail} FAIL / ${errs.length} err`} ===`)
  await b.close()
  process.exit(fail === 0 && errs.length === 0 ? 0 : 1)
})().catch((e) => { console.error(e); process.exit(1) })
