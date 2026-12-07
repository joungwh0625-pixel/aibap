// 데스크탑 상호작용 E2E — 로그인 모달 닫기(X·Esc·오버레이) 루프 없음 + 회원가입→온보딩
const { chromium } = require('playwright')
const BASE = process.env.BASE || 'http://localhost:5188'
const EMAIL = `desk_${Date.now()}@gmail.com`, PW = 'test123456'
let fail = 0; const check = (c, m) => { console.log((c?'PASS ':'FAIL ')+m); if(!c) fail++ }
;(async () => {
  const errs = []
  const b = await chromium.launch({ channel: 'chrome' })
  const ctx = await b.newContext({ viewport: { width: 1280, height: 900 } })
  const p = await ctx.newPage()
  p.on('console', m => { if (m.type()==='error') errs.push(m.text()) })
  p.on('pageerror', e => errs.push('PAGEERROR: '+e.message))
  const T = (ms=350)=>p.waitForTimeout(ms)
  const modalVisible = () => p.locator('.modal-card').isVisible().catch(()=>false)

  await p.goto(BASE+'/', { waitUntil:'networkidle' }); await T()
  check(new URL(p.url()).pathname==='/', '데스크 첫실행 홈')

  // 아이정보 등록 → 로그인 모달
  await p.locator('.child-chip').click(); await T(400)
  check(await modalVisible(), '아이정보 등록 → 로그인 모달 표시')
  // X 닫기 → 홈(루프 없음) ★버그
  await p.locator('.modal-close').click(); await T(500)
  check(new URL(p.url()).pathname==='/' && !(await modalVisible()), 'X 닫기 → 홈 (로그인 루프 없음) ★')

  // 다시 열고 Esc
  await p.locator('.child-chip').click(); await T(300)
  await p.keyboard.press('Escape'); await T(400)
  check(new URL(p.url()).pathname==='/' && !(await modalVisible()), 'Esc → 홈')
  // 다시 열고 오버레이 클릭
  await p.locator('.child-chip').click(); await T(300)
  await p.mouse.click(60, 60); await T(400)
  check(!(await modalVisible()), '오버레이 클릭 → 닫힘')

  // 스크랩 인터셉트 → 모달 X → 홈(디테일 아님이어도 루프 없음)
  await p.goto(BASE+'/recipe/beef-zucchini-mid', { waitUntil:'networkidle' }); await T()
  await p.locator('.desk-detail').getByRole('button', { name: '스크랩' }).first().click(); await T(400) // R2에서 담기 CTA 추가 → 스크랩 특정
  check(await modalVisible(), '데스크 상세 스크랩 → 로그인 모달')
  await p.locator('.modal-close').click(); await T(400)
  check(!(await modalVisible()), '스크랩 모달 X → 닫힘')

  // 회원가입 → 온보딩(데스크 카드) → 등록
  await p.goto(BASE+'/', { waitUntil:'networkidle' }); await T()
  await p.locator('.child-chip').click(); await T(300)
  await p.getByRole('button', { name: /회원가입/ }).click(); await T(200)
  await p.fill('input[aria-label="닉네임"]','데스크맘'); await p.fill('input[aria-label="이메일"]',EMAIL); await p.fill('input[aria-label="비밀번호"]',PW)
  await p.check('input[aria-label="약관 동의"]')
  await p.check('input[aria-label="민감정보 동의"]')
  await p.getByRole('button', { name:'회원가입' }).click()
  await p.waitForURL(/\/onboarding/, { timeout:8000 })
  check(true, '가입→온보딩(회원등록)')
  await p.fill('#child-name','콩이'); await p.selectOption('select[aria-label="출생 연도"]','2025'); await p.selectOption('select[aria-label="출생 월"]','11'); await p.selectOption('select[aria-label="출생 일"]','10')
  await p.getByRole('button', { name:'다음' }).click(); await T(3000)
  check(new URL(p.url()).pathname === '/' && (await p.textContent('body')).includes('콩이'), '아이 등록 후 홈 개인화 (url=' + new URL(p.url()).pathname + ')')

  console.log('\nerrors:', errs.length); errs.forEach(e=>console.log(' -',e))
  console.log(`\n=== 데스크 E2E: ${fail===0&&errs.length===0?'ALL PASS':fail+' FAIL/'+errs.length+' err'} ===`)
  await b.close(); process.exit(fail===0&&errs.length===0?0:1)
})().catch(e=>{console.error(e);process.exit(1)})
