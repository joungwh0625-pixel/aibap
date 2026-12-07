// 아이밥 R2 축2 로드맵 E2E — 목록·테스트시작·one-at-a-time·식단표 테스트배지·충돌배지(#1)
const { chromium, devices } = require('playwright')
const fs = require('fs')
const BASE = process.env.BASE || 'http://localhost:5180'
const OUT = 'qa/shots-roadmap'; fs.mkdirSync(OUT, { recursive: true })
let fail = 0
const check = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++ }

async function signup(p, T, allergen) {
  const EMAIL = `rm_${Date.now()}_${Math.floor(performance.now())}@gmail.com`
  await p.goto(BASE + '/', { waitUntil: 'networkidle' }); await T()
  await p.locator('.child-chip').click(); await T()
  await p.getByRole('button', { name: /회원가입/ }).click(); await T(200)
  await p.fill('input[aria-label="닉네임"]', '밥마'); await p.fill('input[aria-label="이메일"]', EMAIL); await p.fill('input[aria-label="비밀번호"]', 'test123456')
  await p.check('input[aria-label="약관 동의"]')
  await p.check('input[aria-label="민감정보 동의"]')
  await p.getByRole('button', { name: '회원가입' }).click(); await p.waitForURL(/onboarding/, { timeout: 8000 }); await T()
  await p.fill('#child-name', '콩이'); await p.selectOption('select[aria-label="출생 연도"]', '2025'); await p.selectOption('select[aria-label="출생 월"]', '11'); await p.selectOption('select[aria-label="출생 일"]', '10')
  if (allergen) await p.getByRole('button', { name: allergen }).click()
  await p.getByRole('button', { name: '다음' }).click(); await T(1500)
}

;(async () => {
  const errs = []
  const b = await chromium.launch({ channel: 'chrome' })
  const ctx = await b.newContext({ ...devices['iPhone 13'] })
  const p = await ctx.newPage()
  p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()) })
  p.on('pageerror', (e) => errs.push('PE: ' + e.message))
  const T = (ms = 500) => p.waitForTimeout(ms)

  // ── A. 로드맵 목록 + 테스트 시작 + one-at-a-time (알러지 없음) ──
  await signup(p, T)
  await p.goto(BASE + '/roadmap', { waitUntil: 'networkidle' }); await T(800)
  const rm = await p.textContent('body')
  check(rm.includes('알러지 도입 로드맵'), '로드맵 진입')
  check(/계란/.test(rm) && /노른자/.test(rm), '중기 그룹·재료 노출')
  check(rm.includes('다음 추천'), '다음 추천 강조')
  check(/\d+\/\d+ 확인/.test(rm), '진행률 표시')
  await p.screenshot({ path: `${OUT}/list.png`, fullPage: true })

  // 노른자 테스트 시작
  await p.getByRole('button', { name: /노른자/ }).first().click(); await T(700)
  await p.screenshot({ path: `${OUT}/sheet.png` })
  await p.getByRole('button', { name: /테스트 시작/ }).click(); await T(1200)
  const afterStart = await p.textContent('body')
  check(/테스트 중/.test(afterStart) && /D\+1\/3/.test(afterStart), '테스트 시작 → active 배너 D+1/3')
  check(/테스트중/.test(afterStart), '목록 칩 테스트중')
  await p.screenshot({ path: `${OUT}/active.png`, fullPage: true })

  // ★1 안전: 테스트 중(D+1)에도 '이상 반응' 판정 가능해야(안전은 D+3 게이트)
  await p.getByRole('button', { name: /노른자/ }).first().click(); await T(600)
  const tSheet = await p.textContent('body')
  check(/이상 반응/.test(tSheet), '테스트 중 이상반응 버튼 노출(즉시 기록)')
  check(/안전 \(D\+1\/3\)/.test(tSheet) || /3일 관찰 후/.test(tSheet), '안전은 D+3까지 비활성')
  await p.locator('.modal-overlay').getByRole('button', { name: '닫기' }).click(); await T(300)

  // one-at-a-time: 다른 재료(밀가루) 시작 차단
  await p.getByRole('button', { name: /밀가루/ }).first().click(); await T(600)
  await p.getByRole('button', { name: /테스트 시작/ }).click(); await T(800)
  check(/이미.*테스트가 진행 중/.test(await p.textContent('body')), 'one-at-a-time 차단(중복 테스트 금지)')
  await p.locator('.modal-overlay').getByRole('button', { name: '닫기' }).click(); await T(300)

  // 식단표 테스트 배지 (오늘이 테스트 구간)
  await p.goto(BASE + '/meal-plan', { waitUntil: 'networkidle' }); await T(800)
  check(/알러지 테스트 중/.test(await p.textContent('body')), '식단표 테스트 배지(D14)')

  // 홈에 진행 중 테스트 노출 [GH #2]
  await p.goto(BASE + '/', { waitUntil: 'networkidle' }); await T(900)
  check(/노른자 알러지 테스트 중/.test(await p.textContent('body')), '홈 배너에 진행중 테스트 노출')

  // 테스트 취소 [GH #1]
  await p.goto(BASE + '/roadmap', { waitUntil: 'networkidle' }); await T(800)
  await p.getByRole('button', { name: /노른자/ }).first().click(); await T(600)
  await p.getByRole('button', { name: '테스트 취소' }).click(); await T(1000)
  const afterCancel = await p.textContent('body')
  check(!/테스트 중/.test(afterCancel) && !/테스트중/.test(afterCancel), '테스트 취소 → 미시작 복귀(배너·칩 사라짐)')

  // ── B. 충돌 배지(#1): 계란 알러지 아이 + 상세담기로 계란 레시피 → 식단표 충돌 배지 ──
  const ctx2 = await b.newContext({ ...devices['iPhone 13'] })
  const p2 = await ctx2.newPage()
  p2.on('console', (m) => { if (m.type() === 'error') errs.push('B: ' + m.text()) })
  p2.on('pageerror', (e) => errs.push('B PE: ' + e.message))
  const T2 = (ms = 500) => p2.waitForTimeout(ms)
  await signup(p2, T2, '계란')
  // 상세 → 오늘 아침에 담기(경고에도 담기 허용)
  await p2.goto(BASE + '/recipe/egg-tofu-mid', { waitUntil: 'networkidle' }); await T2(900)
  await p2.getByRole('button', { name: /식단에 담기/ }).click(); await T2(700)
  await p2.locator('.modal-overlay').getByRole('button', { name: /이 슬롯에 담기/ }).click(); await T2(900)
  await p2.goto(BASE + '/meal-plan', { waitUntil: 'networkidle' }); await T2(900)
  check(/알러지 성분 포함/.test(await p2.textContent('body')), '식단표 충돌 배지(#1 안전)')
  await p2.screenshot({ path: `${OUT}/conflict.png`, fullPage: true })

  // 데스크탑 로드맵
  const dctx = await b.newContext({ viewport: { width: 1280, height: 1000 } })
  const dp = await dctx.newPage()
  dp.on('console', (m) => { if (m.type() === 'error') errs.push('DESK: ' + m.text()) })
  await dctx.addCookies(await ctx.cookies())
  await dp.goto(BASE + '/', { waitUntil: 'networkidle' }); await dp.waitForTimeout(800)
  const ls = await p.evaluate(() => JSON.stringify(localStorage))
  await dp.evaluate((s) => { const o = JSON.parse(s); for (const k in o) localStorage.setItem(k, o[k]) }, ls)
  await dp.goto(BASE + '/roadmap', { waitUntil: 'networkidle' }); await dp.waitForTimeout(1000)
  await dp.screenshot({ path: `${OUT}/desk.png` })

  console.log('\n=== errors:', errs.length, '==='); errs.forEach((e) => console.log(' -', e))
  console.log(`\n=== 로드맵 E2E: ${fail === 0 && errs.length === 0 ? 'ALL PASS' : `${fail} FAIL / ${errs.length} err`} ===`)
  await b.close()
  process.exit(fail === 0 && errs.length === 0 ? 0 : 1)
})().catch((e) => { console.error(e); process.exit(1) })
