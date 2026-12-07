// 상세→식단 담기 + 홈 오늘의식단 진입점 캡처
const { chromium, devices } = require('playwright')
const fs = require('fs')
const BASE = process.env.BASE || 'http://localhost:5180'
const EMAIL = `e_${Date.now()}@gmail.com`, PW = 'test123456'
const OUT = 'qa/shots-entry'
fs.mkdirSync(OUT, { recursive: true })

;(async () => {
  const errs = []
  const b = await chromium.launch({ channel: 'chrome' })
  const ctx = await b.newContext({ ...devices['iPhone 13'] })
  const p = await ctx.newPage()
  p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()) })
  p.on('pageerror', (e) => errs.push('PE: ' + e.message))
  const T = (ms = 500) => p.waitForTimeout(ms)

  // 가입 + 아이(중기)
  await p.goto(BASE + '/', { waitUntil: 'networkidle' }); await T()
  await p.locator('.child-chip').click(); await T()
  await p.getByRole('button', { name: /회원가입/ }).click(); await T(200)
  await p.fill('input[aria-label="닉네임"]', '밥마'); await p.fill('input[aria-label="이메일"]', EMAIL); await p.fill('input[aria-label="비밀번호"]', PW)
  await p.check('input[aria-label="약관 동의"]')
  await p.check('input[aria-label="민감정보 동의"]')
  await p.getByRole('button', { name: '회원가입' }).click(); await p.waitForURL(/onboarding/, { timeout: 8000 }); await T()
  await p.fill('#child-name', '콩이'); await p.selectOption('select[aria-label="출생 연도"]', '2025'); await p.selectOption('select[aria-label="출생 월"]', '11'); await p.selectOption('select[aria-label="출생 일"]', '10')
  await p.getByRole('button', { name: '다음' }).click(); await T(1500)

  // 자동담기 → 오늘 슬롯 채움
  await p.goto(BASE + '/meal-plan', { waitUntil: 'networkidle' }); await T(800)
  await p.getByRole('button', { name: /추천 식단 자동 담기/ }).click(); await T(2500)

  // 홈 오늘의식단 카드
  await p.goto(BASE + '/', { waitUntil: 'networkidle' }); await T(1200)
  await p.screenshot({ path: `${OUT}/home-today.png` })

  // 상세 → 식단 담기 버튼 + 시트
  await p.locator('.card-h').first().click(); await p.waitForURL(/recipe\//, { timeout: 6000 }); await T(1200)
  await p.screenshot({ path: `${OUT}/detail-mobile.png` })
  await p.getByRole('button', { name: /식단에 담기/ }).click(); await T(700)
  await p.screenshot({ path: `${OUT}/add-sheet.png` })
  // 실제 담기 → 토스트
  await p.getByRole('button', { name: /이 슬롯에 담기/ }).click(); await T(700)
  await p.screenshot({ path: `${OUT}/toast.png` })

  // 데스크탑 상세
  const dctx = await b.newContext({ viewport: { width: 1280, height: 900 } })
  const dp = await dctx.newPage()
  dp.on('console', (m) => { if (m.type() === 'error') errs.push('DESK: ' + m.text()) })
  dp.on('pageerror', (e) => errs.push('DESK PE: ' + e.message))
  // 세션 이식
  await dctx.addCookies(await ctx.cookies())
  await dp.goto(BASE + '/', { waitUntil: 'networkidle' }); await dp.waitForTimeout(1000)
  // localStorage(child) 이식
  const ls = await p.evaluate(() => JSON.stringify(localStorage))
  await dp.evaluate((s) => { const o = JSON.parse(s); for (const k in o) localStorage.setItem(k, o[k]) }, ls)
  await dp.goto(BASE + '/', { waitUntil: 'networkidle' }); await dp.waitForTimeout(1200)
  await dp.screenshot({ path: `${OUT}/home-desk.png` })
  const slug = p.url().split('/recipe/')[1]
  await dp.goto(BASE + '/recipe/' + slug, { waitUntil: 'networkidle' }); await dp.waitForTimeout(1200)
  await dp.screenshot({ path: `${OUT}/detail-desk.png`, fullPage: false })

  console.log('errors:', errs.length); errs.forEach((e) => console.log(' -', e))
  await b.close()
  process.exit(0)
})().catch((e) => { console.error(e); process.exit(1) })
