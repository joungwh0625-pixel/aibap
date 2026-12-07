// 아이밥 R1 G2 E2E — 실 Supabase. 아이정보=회원전용(로그인 게이트) 흐름.
// 첫실행=홈(게스트) → 스크랩→로그인인터셉트 → 가입 → 온보딩(회원 등록) → 복귀/영속.
const { chromium, devices } = require('playwright')
const BASE = process.env.BASE || 'http://localhost:5187'
const EMAIL = `e2e_${Date.now()}@gmail.com`
const PW = 'test123456'

let fail = 0
const check = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++ }

;(async () => {
  const errs = []
  const b = await chromium.launch({ channel: 'chrome' })
  const ctx = await b.newContext({ ...devices['iPhone 13'] })
  const p = await ctx.newPage()
  p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()) })
  p.on('pageerror', (e) => errs.push('PAGEERROR: ' + e.message))
  const T = (ms = 400) => p.waitForTimeout(ms)

  // 1. 첫 실행 → 홈(게스트, 강제 온보딩 없음)
  await p.goto(BASE + '/', { waitUntil: 'networkidle' }); await T()
  check(new URL(p.url()).pathname === '/', '첫 실행 → 홈(온보딩 강제 없음)')
  check((await p.textContent('body')).includes('아이 정보 등록'), '게스트: 아이 정보 등록 안내')

  // 2. 아이정보 등록 클릭 → 로그인 게이트(회원전용)
  await p.locator('.child-chip').click(); await T(400)
  check(/\/login/.test(p.url()), '아이정보 등록 → 로그인 게이트 [위스키]')
  await p.goto(BASE + '/', { waitUntil: 'networkidle' }); await T()

  // 3. 상세 → 스크랩(게스트) → 로그인 인터셉트 → 회원가입
  await p.goto(BASE + '/recipe/beef-zucchini-mid', { waitUntil: 'networkidle' }); await T()
  check((await p.textContent('body')).includes('쿠팡 파트너스'), '상세 제휴고지')
  await p.locator('.headerbar button[aria-label="스크랩"]').click(); await T(400)
  check(/\/login/.test(p.url()), '게스트 스크랩 → 로그인 인터셉트')
  await p.getByRole('button', { name: /회원가입/ }).click(); await T(200)
  await p.fill('input[aria-label="닉네임"]', '콩이맘')
  await p.fill('input[aria-label="이메일"]', EMAIL)
  await p.fill('input[aria-label="비밀번호"]', PW)
  await p.check('input[aria-label="약관 동의"]')
  await p.check('input[aria-label="민감정보 동의"]')
  await p.getByRole('button', { name: '회원가입' }).click()
  // 아이 없음 → 온보딩(회원 등록)으로
  await p.waitForURL(/\/onboarding/, { timeout: 8000 })
  check(true, '가입(아이없음) → 온보딩(회원 등록)')

  // 4. 온보딩(로그인 상태): 아이 등록 → returnTo(상세) 복귀
  await p.fill('#child-name', '콩이')
  await p.selectOption('select[aria-label="출생 연도"]', '2025')
  await p.selectOption('select[aria-label="출생 월"]', '11')
  await p.selectOption('select[aria-label="출생 일"]', '10')
  await p.getByRole('button', { name: '계란' }).click()
  await p.getByRole('button', { name: '다음' }).click()
  await p.waitForURL(/\/recipe\/beef-zucchini-mid/, { timeout: 8000 })
  check(true, '아이 등록(DB) → 상세 복귀')

  // 5. pending 스크랩(로그인 시 흡수) 반영
  await p.locator('.headerbar button[aria-label="스크랩 해제"]').waitFor({ timeout: 8000 }).catch(() => {})
  check(await p.locator('.headerbar button[aria-label="스크랩 해제"]').count() > 0, 'pending 스크랩 DB 반영')

  // 6. 홈 개인화(등록한 아이)
  await p.goto(BASE + '/', { waitUntil: 'networkidle' }); await T(600)
  const homeTxt = await p.textContent('body')
  check(homeTxt.includes('콩이'), '홈 아이 칩 애칭')
  check(/알러지\s*1종\s*제외/.test(homeTxt), '추천 알러지 제외(개인화)')

  // 7. 스크랩 탭 / MY (DB)
  await p.goto(BASE + '/scraps', { waitUntil: 'networkidle' }); await T(700)
  check((await p.textContent('body')).includes('소고기 애호박'), '스크랩 탭(DB)')
  await p.goto(BASE + '/my', { waitUntil: 'networkidle' }); await T(700)
  const myTxt = await p.textContent('body')
  check(myTxt.includes('콩이맘') && myTxt.includes('콩이'), 'MY 닉네임+아이')

  // 8. 로그아웃 → 재로그인 영속
  await p.getByRole('button', { name: '로그아웃' }).click(); await T(600)
  await p.goto(BASE + '/scraps', { waitUntil: 'networkidle' }); await T()
  check((await p.textContent('body')).includes('로그인하고'), '로그아웃 → 스크랩 로그인 게이트')
  await p.goto(BASE + '/login', { waitUntil: 'networkidle' }); await T()
  await p.fill('input[aria-label="이메일"]', EMAIL)
  await p.fill('input[aria-label="비밀번호"]', PW)
  await p.getByRole('button', { name: '로그인' }).click(); await T(1500)
  await p.goto(BASE + '/my', { waitUntil: 'networkidle' }); await T(800)
  check((await p.textContent('body')).includes('콩이맘') && (await p.textContent('body')).includes('콩이'), '재로그인 → 닉네임·아이 영속')
  await p.goto(BASE + '/scraps', { waitUntil: 'networkidle' }); await T(800)
  check((await p.textContent('body')).includes('소고기 애호박'), '재로그인 → 스크랩 영속')

  // 8b. 편집모드: 비동기 아이 로드 후 폼 프리필(빈폼 덮어쓰기 방지) [G1d-D2]
  await p.goto(BASE + '/onboarding?edit=1', { waitUntil: 'networkidle' }); await T(1200)
  check((await p.inputValue('#child-name')) === '콩이' && (await p.inputValue('select[aria-label="출생 연도"]')) === '2025', '편집모드 비동기 프리필')

  // 9. 검색
  await p.goto(BASE + '/search', { waitUntil: 'networkidle' }); await T()
  await p.fill('input[aria-label=검색어]', '소고기'); await p.keyboard.press('Enter')
  await p.getByText('소고기 애호박').first().waitFor({ timeout: 6000 }).catch(() => {})
  check((await p.textContent('body')).includes('소고기 애호박'), '검색 결과')

  console.log('\n=== console/page errors:', errs.length, '===')
  errs.forEach((e) => console.log(' -', e))
  console.log(`\n=== G2 실백엔드: ${fail === 0 && errs.length === 0 ? 'ALL PASS' : `${fail} FAIL / ${errs.length} err`} (계정 ${EMAIL}) ===`)
  await b.close()
  process.exit(fail === 0 && errs.length === 0 ? 0 : 1)
})().catch((e) => { console.error(e); process.exit(1) })
