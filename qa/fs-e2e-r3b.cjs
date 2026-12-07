// R3b E2E — 동의가입·방문지표·이벤트·공지(홈띠)·FAQ/문의(답변뱃지)·알러지22종·대시보드
const { chromium, devices } = require('playwright')
const fs = require('fs')
const BASE = process.env.BASE || 'http://localhost:5180'
const OUT = 'qa/shots-r3b'; fs.mkdirSync(OUT, { recursive: true })
const ADMIN = { email: 'admin@aibap.test', pw: require('./creds.cjs').pw }
let fail = 0
const check = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++ }
const ts = Date.now().toString(36)

;(async () => {
  const errs = []
  const b = await chromium.launch({ channel: 'chrome' })

  // ── A. 어드민: 이벤트·공지·FAQ 생성 ──
  const actx = await b.newContext({ viewport: { width: 1280, height: 1000 } })
  const p = await actx.newPage()
  p.on('console', (m) => { if (m.type() === 'error') errs.push('A: ' + m.text()) })
  p.on('pageerror', (e) => errs.push('A PE: ' + e.message))
  const T = (ms = 600) => p.waitForTimeout(ms)
  p.on('dialog', (d) => d.accept())

  await p.goto(BASE + '/login?returnTo=/admin', { waitUntil: 'networkidle' }); await T()
  await p.fill('input[aria-label="이메일"]', ADMIN.email)
  await p.fill('input[aria-label="비밀번호"]', ADMIN.pw)
  await p.getByRole('button', { name: '로그인' }).click()
  await p.waitForURL(/\/admin/, { timeout: 10000 })
  await p.waitForSelector('text=공개 레시피', { timeout: 10000 })

  // 대시보드: 방문지표(DAU 셀 로드)
  await p.waitForFunction(() => {
    const els = document.querySelectorAll('.adm-stat .n')
    return els.length > 0 && [...els].every((e) => e.textContent.trim() !== '–')
  }, { timeout: 10000 }).catch(() => {})
  const dashTxt = await p.textContent('body')
  check(/DAU/.test(dashTxt) && /MAU/.test(dashTxt), '대시보드 방문지표(DAU/MAU) 노출')
  await p.waitForSelector('text=이번 달 누적', { timeout: 8000 }).catch(() => {}) // api_usage_log 비동기 로드 대기
  check(/AI API 사용/.test(await p.textContent('body')) && /이번 달 누적/.test(await p.textContent('body')), 'AI API 사용량 섹션 노출 [0021]')
  await p.screenshot({ path: `${OUT}/dashboard.png`, fullPage: true })
  // 회원 리스트는 대시보드→회원 탭으로 분리 [GH 7/17 IA 변경]
  await p.goto(BASE + '/admin/members', { waitUntil: 'networkidle' }); await T(1200)
  check(/@/.test(await p.textContent('body')), '회원 탭 리스트(이메일) 노출')
  await p.goto(BASE + '/admin', { waitUntil: 'networkidle' }); await T(800)

  // 이벤트 생성(텍스트 블록)
  await p.goto(BASE + '/admin/events', { waitUntil: 'networkidle' }); await T(800)
  await p.getByRole('button', { name: /새 이벤트/ }).click(); await T(300)
  const modal = p.locator('.modal-card')
  await modal.locator('label:has-text("제목") input').fill(`여름 기획전 ${ts}`)
  await modal.locator('label:has-text("slug") input').fill(`summer-${ts}`)
  await modal.getByRole('button', { name: /텍스트 블록/ }).click(); await T(200)
  await modal.locator('textarea').fill('이유식 재료 특가! 이번 주만.')
  await modal.locator('.adm-check input').check()
  await modal.getByRole('button', { name: '저장' }).click(); await T(900)
  check((await p.textContent('body')).includes(`/event/summer-${ts}`), '이벤트 생성 → slug 주소 노출')

  // 공지 생성(핀+발행)
  await p.goto(BASE + '/admin/notices', { waitUntil: 'networkidle' }); await T(800)
  await p.getByRole('button', { name: /새 공지/ }).click(); await T(300)
  const nm = p.locator('.modal-card')
  await nm.locator('label:has-text("제목") input').fill(`점검 공지 ${ts}`)
  await nm.locator('textarea').fill('7/20 새벽 서버 점검이 있어요.')
  await nm.locator('.adm-check input').check() // 핀
  await nm.getByRole('button', { name: '저장' }).click(); await T(800)
  // 발행 토글
  const nrow = p.locator('tr').filter({ hasText: `점검 공지 ${ts}` })
  await nrow.getByRole('button', { name: '비공개' }).click(); await T(800)
  check((await nrow.textContent()).includes('발행'), '공지 발행(핀)')

  // FAQ 생성
  await p.goto(BASE + '/admin/support', { waitUntil: 'networkidle' }); await T(800)
  await p.getByRole('button', { name: /추가/ }).first().click(); await T(200)
  await p.locator('input[placeholder="질문"]').fill(`배송은 하나요? ${ts}`)
  await p.locator('textarea[placeholder="답변"]').fill('아이밥은 레시피 서비스라 배송이 없어요.')
  await p.locator('.adm-cat').getByRole('button', { name: '추가' }).click(); await T(800)
  check((await p.textContent('body')).includes(`배송은 하나요? ${ts}`), 'FAQ 추가')

  // ── B. 유저: 가입(동의)→이벤트 페이지→공지 띠→문의 작성 ──
  const uctx = await b.newContext({ ...devices['iPhone 13'] })
  const u = await uctx.newPage()
  u.on('console', (m) => { if (m.type() === 'error') errs.push('B: ' + m.text()) })
  u.on('pageerror', (e) => errs.push('B PE: ' + e.message))
  const TU = (ms = 500) => u.waitForTimeout(ms)

  await u.goto(BASE + '/', { waitUntil: 'networkidle' }); await TU()
  // 홈 핀 공지 띠 (#9)
  check((await u.textContent('body')).includes(`점검 공지 ${ts}`), '홈 핀 공지 띠 노출')

  await u.locator('.child-chip').click(); await TU()
  await u.getByRole('button', { name: /회원가입/ }).click(); await TU(200)
  await u.fill('input[aria-label="닉네임"]', '문의맘')
  await u.fill('input[aria-label="이메일"]', `r3b_${ts}@gmail.com`)
  await u.fill('input[aria-label="비밀번호"]', 'test123456')
  const before = await u.getByRole('button', { name: '회원가입' }).isDisabled()
  check(before === true, '동의 전 가입 버튼 비활성(#3)')
  await u.check('input[aria-label="약관 동의"]')
  await u.check('input[aria-label="민감정보 동의"]')
  await u.getByRole('button', { name: '회원가입' }).click(); await u.waitForURL(/onboarding/, { timeout: 8000 }); await TU(800)
  // 온보딩 22종 그룹핑
  const ob = await u.textContent('body')
  check(/해산물/.test(ob) && /메밀/.test(ob) && /돼지고기/.test(ob), '온보딩 22종 그룹 노출')
  await u.fill('#child-name', '콩이'); await u.selectOption('select[aria-label="출생 연도"]', '2025'); await u.selectOption('select[aria-label="출생 월"]', '11'); await u.selectOption('select[aria-label="출생 일"]', '10')
  await u.getByRole('button', { name: '새우' }).click() // 신키(implies: 갑각류)
  await u.getByRole('button', { name: '다음' }).click(); await TU(1500)
  await u.screenshot({ path: `${OUT}/onboarding-22.png`, fullPage: false })

  // implies: 새우 알러지 → 새우 애호박죽(crustacean 플래그) 상세에 경고
  await u.goto(BASE + '/recipe/shrimp-porridge-late', { waitUntil: 'networkidle' }); await TU(900)
  check(/알러지 성분 포함/.test(await u.textContent('body')), 'implies 확장: 새우 알러지 → 갑각류 레시피 경고(#1 안전)')

  // 이벤트 페이지
  await u.goto(`${BASE}/event/summer-${ts}`, { waitUntil: 'networkidle' }); await TU(800)
  const ev = await u.textContent('body')
  check(ev.includes(`여름 기획전 ${ts}`) && ev.includes('특가'), '이벤트 페이지 렌더')
  await u.screenshot({ path: `${OUT}/event.png` })

  // 고객센터: FAQ + 문의 작성
  await u.goto(BASE + '/support', { waitUntil: 'networkidle' }); await TU(800)
  check((await u.textContent('body')).includes(`배송은 하나요? ${ts}`), '고객센터 FAQ 노출')
  await u.getByRole('button', { name: /문의하기/ }).click(); await TU(300)
  await u.fill('input[aria-label="문의 제목"]', `레시피 요청 ${ts}`)
  await u.fill('textarea[aria-label="문의 내용"]', '소고기 미음 변형 레시피도 올려주세요!')
  await u.getByRole('button', { name: '접수' }).click(); await TU(900)
  check(/접수됐어요/.test(await u.textContent('body')), '1:1 문의 접수')

  // ── C. 어드민 답변 → 유저 뱃지 ──
  await p.goto(BASE + '/admin/support', { waitUntil: 'networkidle' }); await T(800)
  const irow = p.locator('tr').filter({ hasText: `레시피 요청 ${ts}` })
  await irow.getByRole('button', { name: '답변' }).click(); await T(300)
  await p.locator('textarea[placeholder="답변 내용"]').fill('다음 업데이트에 반영할게요!')
  await p.getByRole('button', { name: /답변 저장/ }).click(); await T(900)
  check((await irow.textContent()).includes('답변완료'), '어드민 답변 저장')

  await u.goto(BASE + '/my', { waitUntil: 'networkidle' }); await TU(900)
  check(/새 답변/.test(await u.textContent('body')), 'MY 새 답변 뱃지(#8)')
  await u.goto(BASE + '/support', { waitUntil: 'networkidle' }); await TU(800)
  await u.getByRole('button', { name: new RegExp(`레시피 요청 ${ts}`) }).click(); await TU(600)
  check(/다음 업데이트에 반영할게요/.test(await u.textContent('body')), '유저 답변 확인(열람 처리)')

  // ── 정리 ──
  await p.goto(BASE + '/admin/events', { waitUntil: 'networkidle' }); await T(700)
  await p.locator('tr').filter({ hasText: `여름 기획전 ${ts}` }).getByRole('button', { name: '삭제' }).click(); await T(600)
  await p.goto(BASE + '/admin/notices', { waitUntil: 'networkidle' }); await T(700)
  await p.locator('tr').filter({ hasText: `점검 공지 ${ts}` }).getByRole('button', { name: '삭제' }).click(); await T(600)
  await p.goto(BASE + '/admin/support', { waitUntil: 'networkidle' }); await T(700)
  await p.locator('.adm-cat').filter({ hasText: `배송은 하나요? ${ts}` }).getByRole('button', { name: '삭제' }).click(); await T(600)
  check(!(await p.textContent('body')).includes(`배송은 하나요? ${ts}`), '테스트 데이터 정리')

  console.log('\n=== errors:', errs.length, '==='); errs.forEach((e) => console.log(' -', e))
  console.log(`\n=== R3b E2E: ${fail === 0 && errs.length === 0 ? 'ALL PASS' : `${fail} FAIL / ${errs.length} err`} ===`)
  await b.close()
  process.exit(fail === 0 && errs.length === 0 ? 0 : 1)
})().catch((e) => { console.error(e); process.exit(1) })
