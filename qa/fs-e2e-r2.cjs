// 아이밥 R2 식단표 E2E — 자동담기·담기·제거·장보기·알러지필터. 실 Supabase.
const { chromium, devices } = require('playwright')
const BASE = process.env.BASE || 'http://localhost:5180'
const EMAIL = `r2_${Date.now()}@gmail.com`, PW = 'test123456'
let fail = 0
const check = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++ }

;(async () => {
  const errs = []
  const b = await chromium.launch({ channel: 'chrome' })
  const ctx = await b.newContext({ ...devices['iPhone 13'] })
  const p = await ctx.newPage()
  p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()) })
  p.on('pageerror', (e) => errs.push('PE: ' + e.message))
  const T = (ms = 500) => p.waitForTimeout(ms)

  // 가입 + 아이(중기, 계란 알러지)
  await p.goto(BASE + '/', { waitUntil: 'networkidle' }); await T()
  await p.locator('.child-chip').click(); await T()
  await p.getByRole('button', { name: /회원가입/ }).click(); await T(200)
  await p.fill('input[aria-label="닉네임"]', '밥마'); await p.fill('input[aria-label="이메일"]', EMAIL); await p.fill('input[aria-label="비밀번호"]', PW)
  await p.check('input[aria-label="약관 동의"]')
  await p.check('input[aria-label="민감정보 동의"]')
  await p.getByRole('button', { name: '회원가입' }).click(); await p.waitForURL(/onboarding/, { timeout: 8000 }); await T()
  await p.fill('#child-name', '콩이'); await p.selectOption('select[aria-label="출생 연도"]', '2025'); await p.selectOption('select[aria-label="출생 월"]', '11'); await p.selectOption('select[aria-label="출생 일"]', '10')
  await p.getByRole('button', { name: '계란' }).click()
  await p.getByRole('button', { name: '다음' }).click(); await T(1500)

  // 식단표 → 자동 담기
  await p.goto(BASE + '/meal-plan', { waitUntil: 'networkidle' }); await T(800)
  check((await p.textContent('body')).includes('이번 주'), '식단표 진입')
  await p.getByRole('button', { name: /추천 식단 자동 담기/ }).click(); await T(2500)
  const afterFill = await p.textContent('body')
  check(!afterFill.includes('담기') || /아침[\s\S]*저녁/.test(afterFill), '자동담기 후 슬롯 채워짐')
  // 계란 알러지 → 계란 두부 무름은 식단에 없어야(자동담기도 알러지 제외)
  check(!afterFill.includes('계란 두부 무름'), '자동담기 알러지 제외(계란 레시피 없음)')

  // 담기 시트: 알러지 필터 + 멀티슬롯(시트 유지·담김 표시·개별 제거) [R4b D29·G0 #9]
  await p.goto(BASE + '/meal-plan', { waitUntil: 'networkidle' }); await T(800)
  const before = await p.getByRole('button', { name: /제거$/ }).count()
  await p.getByRole('button', { name: /레시피 추가|^담기$/ }).first().click(); await T(900)
  const sheet = await p.textContent('body')
  check(!sheet.includes('계란 두부 무름'), '담기 시트 알러지 제외(계란 레시피 없음)')
  // 시트 내부 담기 — 시트 유지형: 두 개 연속 담기
  const pickBtns = p.locator('.modal-overlay').getByRole('button', { name: '담기' })
  await pickBtns.first().click(); await T(900)
  check((await p.locator('.modal-overlay').count()) === 1, '담기 후 시트 유지(연속 담기)')
  check((await p.locator('.modal-overlay').getByText('담김').count()) >= 1, '담긴 레시피 담김 표시')
  if (await pickBtns.count()) { await pickBtns.first().click(); await T(900) } // 두 번째 레시피
  await p.locator('.modal-overlay').getByRole('button', { name: '닫기' }).click(); await T(500)
  const after = await p.getByRole('button', { name: /제거$/ }).count()
  check(after > before, `멀티슬롯 담기(제거버튼 ${before}→${after})`)
  // 개별 제거
  await p.getByRole('button', { name: /제거$/ }).first().click(); await T(800)
  check((await p.getByRole('button', { name: /제거$/ }).count()) === after - 1, '레시피 개별 제거')

  // 장보기
  await p.goto(BASE + '/meal-plan', { waitUntil: 'networkidle' }); await T(600)
  await p.getByRole('button', { name: /장보기/ }).click(); await p.waitForURL(/shopping/, { timeout: 6000 }); await T(1500)
  const shop = await p.textContent('body')
  check(/회 사용 예정/.test(shop), '장보기 재료 취합(수량 라벨 정직화 ★3)')
  check(shop.includes('쿠팡 파트너스'), '장보기 제휴고지')

  // 상세 → 식단 담기: 알러지 레시피는 담기 시트에 경고 노출(안전)
  await p.goto(BASE + '/recipe/egg-tofu-mid', { waitUntil: 'networkidle' }); await T(900)
  await p.getByRole('button', { name: /식단에 담기/ }).click(); await T(700)
  const warnSheet = await p.textContent('body')
  check(/알러지 성분 포함/.test(warnSheet), '상세→담기 알러지 경고 노출')
  await p.locator('.modal-overlay').getByRole('button', { name: /이 슬롯에 담기/ }).click(); await T(800)
  check(!(await p.locator('.modal-overlay').count()), '경고 후에도 담기 가능(도입 결정은 부모)')

  console.log('\n=== console/page errors:', errs.length, '===')
  errs.forEach((e) => console.log(' -', e))
  console.log(`\n=== R2 E2E: ${fail === 0 && errs.length === 0 ? 'ALL PASS' : `${fail} FAIL / ${errs.length} err`} ===`)
  await b.close()
  process.exit(fail === 0 && errs.length === 0 ? 0 : 1)
})().catch((e) => { console.error(e); process.exit(1) })
