// 데스크탑(1280) UI QC — 홈 정렬·진행중 테스트 노출·로드맵·식단표·테스트 취소 [GH 수정 검증]
const { chromium, devices } = require('playwright')
const fs = require('fs')
const BASE = process.env.BASE || 'http://localhost:5180'
const OUT = 'qa/shots-deskrm'; fs.mkdirSync(OUT, { recursive: true })

;(async () => {
  const errs = []
  const b = await chromium.launch({ channel: 'chrome' })
  // 1) 모바일서 가입+아이(중기)
  const mctx = await b.newContext({ ...devices['iPhone 13'] })
  const mp = await mctx.newPage()
  const EMAIL = `dr_${Date.now()}@gmail.com`
  const T = (ms = 500) => mp.waitForTimeout(ms)
  await mp.goto(BASE + '/', { waitUntil: 'networkidle' }); await T()
  await mp.locator('.child-chip').click(); await T()
  await mp.getByRole('button', { name: /회원가입/ }).click(); await T(200)
  await mp.fill('input[aria-label="닉네임"]', '밥마'); await mp.fill('input[aria-label="이메일"]', EMAIL); await mp.fill('input[aria-label="비밀번호"]', 'test123456')
  await mp.check('input[aria-label="약관 동의"]')
  await mp.check('input[aria-label="민감정보 동의"]')
  await mp.getByRole('button', { name: '회원가입' }).click(); await mp.waitForURL(/onboarding/, { timeout: 8000 }); await T()
  await mp.fill('#child-name', '콩이'); await mp.selectOption('select[aria-label="출생 연도"]', '2025'); await mp.selectOption('select[aria-label="출생 월"]', '11'); await mp.selectOption('select[aria-label="출생 일"]', '10')
  await mp.getByRole('button', { name: '다음' }).click(); await T(1500)

  // 2) 데스크탑 컨텍스트로 세션 이식
  const dctx = await b.newContext({ viewport: { width: 1280, height: 1000 } })
  const p = await dctx.newPage()
  p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()) })
  p.on('pageerror', (e) => errs.push('PE: ' + e.message))
  const D = (ms = 900) => p.waitForTimeout(ms)
  await dctx.addCookies(await mctx.cookies())
  await p.goto(BASE + '/', { waitUntil: 'networkidle' }); await D(600)
  const ls = await mp.evaluate(() => JSON.stringify(localStorage))
  await p.evaluate((s) => { const o = JSON.parse(s); for (const k in o) localStorage.setItem(k, o[k]) }, ls)

  // 홈(테스트 전) — today카드+로드맵배너 정렬
  await p.goto(BASE + '/', { waitUntil: 'networkidle' }); await D(1000)
  await p.screenshot({ path: `${OUT}/home-before.png` })

  // 로드맵 → 노른자 테스트 시작
  await p.goto(BASE + '/roadmap', { waitUntil: 'networkidle' }); await D(900)
  await p.screenshot({ path: `${OUT}/roadmap.png` })
  await p.getByRole('button', { name: /노른자/ }).first().click(); await D(600)
  await p.screenshot({ path: `${OUT}/sheet-start.png` })
  await p.getByRole('button', { name: /테스트 시작/ }).click(); await D(1200)

  // 홈(테스트 중) — 진행중 테스트 배너 노출 확인 [GH #2]
  await p.goto(BASE + '/', { waitUntil: 'networkidle' }); await D(1000)
  await p.screenshot({ path: `${OUT}/home-testing.png` })

  // 식단표(데스크) — 테스트 배지
  await p.goto(BASE + '/meal-plan', { waitUntil: 'networkidle' }); await D(900)
  await p.screenshot({ path: `${OUT}/mealplan.png` })

  // 테스트 취소 시트 [GH #1]
  await p.goto(BASE + '/roadmap', { waitUntil: 'networkidle' }); await D(900)
  await p.getByRole('button', { name: /노른자/ }).first().click(); await D(600)
  await p.screenshot({ path: `${OUT}/sheet-testing.png` })

  console.log('errors:', errs.length); errs.forEach((e) => console.log(' -', e))
  await b.close()
  process.exit(0)
})().catch((e) => { console.error(e); process.exit(1) })
