// 아이밥 R3 어드민 E2E — 대시보드·카테고리CRUD·레시피 밀어넣기·공개/핀·배너·USER반영·보안음성
const { chromium, devices } = require('playwright')
const fs = require('fs')
const BASE = process.env.BASE || 'http://localhost:5180'
const OUT = 'qa/shots-admin'; fs.mkdirSync(OUT, { recursive: true })
const ADMIN = { email: 'admin@aibap.test', pw: require('./creds.cjs').pw }
let fail = 0
const check = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++ }
const ts = Date.now().toString(36)

;(async () => {
  const errs = []
  const b = await chromium.launch({ channel: 'chrome' })
  const ctx = await b.newContext({ viewport: { width: 1280, height: 1000 } })
  const p = await ctx.newPage()
  p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()) })
  p.on('pageerror', (e) => errs.push('PE: ' + e.message))
  const T = (ms = 600) => p.waitForTimeout(ms)

  // ── A. 어드민 로그인 → 대시보드 ──
  await p.goto(BASE + '/login?returnTo=/admin', { waitUntil: 'networkidle' }); await T()
  await p.fill('input[aria-label="이메일"]', ADMIN.email)
  await p.fill('input[aria-label="비밀번호"]', ADMIN.pw)
  await p.getByRole('button', { name: '로그인' }).click()
  await p.waitForURL(/\/admin/, { timeout: 10000 })
  await p.waitForSelector('text=공개 레시피', { timeout: 10000 }) // 권한확인→대시보드 렌더 대기(플레이크 방지)
  check(/대시보드/.test(await p.textContent('body')), '어드민 대시보드 진입')
  await p.waitForFunction(() => {
    const el = document.querySelector('.adm-stat .n')
    return el && el.textContent.trim() !== '–'
  }, { timeout: 10000 })
  check(true, '카운트 로드(admin_stats)')
  await p.screenshot({ path: `${OUT}/dashboard.png` })

  // ── B. 카테고리: 진밥 밑 2차 추가 ──
  await p.goto(BASE + '/admin/categories', { waitUntil: 'networkidle' }); await T(900)
  await p.screenshot({ path: `${OUT}/categories.png` })
  const jinbap = p.locator('.adm-cat').filter({ hasText: '죽·진밥' })
  await jinbap.getByRole('button', { name: /재료 추가/ }).click(); await T(200)
  await jinbap.locator('input[placeholder="이름"]').fill(`버섯${ts}`)
  await jinbap.getByRole('button', { name: '추가' }).click(); await T(900)
  check((await p.textContent('body')).includes(`버섯${ts}`), '2차(재료) 카테고리 추가')

  // ── C. 레시피 밀어넣기 ──
  await p.goto(BASE + '/admin/recipes/new', { waitUntil: 'networkidle' }); await T(900)
  await p.fill('input[placeholder="예: 소고기 애호박 이유식"]', `버섯 진밥 ${ts}`)
  await p.selectOption('select >> nth=0', 'late') // 연령
  // 1차=진밥 → 2차=버섯
  const rootSel = p.locator('select').nth(1)
  const rootVal = await rootSel.locator('option', { hasText: '죽·진밥' }).getAttribute('value')
  await rootSel.selectOption(rootVal); await T(300)
  const subSel = p.locator('select').nth(2)
  const subVal = await subSel.locator('option', { hasText: `버섯${ts}` }).getAttribute('value')
  await subSel.selectOption(subVal)
  await p.fill('input[placeholder="재료명"]', '버섯')
  await p.fill('input[placeholder="양 (30g)"]', '20g')
  await p.fill('input[placeholder="조리 설명"]', '버섯을 곱게 다져 진밥에 섞는다')
  await p.locator('.adm-check input').check() // 공개
  await p.screenshot({ path: `${OUT}/recipe-form.png` })
  await p.getByRole('button', { name: '저장' }).click(); await T(1500)
  check(p.url().endsWith('/admin/recipes'), '레시피 저장 → 목록 복귀')
  const list1 = await p.textContent('body')
  check(list1.includes(`버섯 진밥 ${ts}`), '새 레시피 목록 노출')
  await p.screenshot({ path: `${OUT}/recipes.png` })

  // 핀 토글
  const row = p.locator('tr').filter({ hasText: `버섯 진밥 ${ts}` })
  await row.getByRole('button', { name: '추천 핀' }).click(); await T(900)
  check((await row.textContent()).includes('핀'), '추천 핀 토글')

  // ── D. 배너 추가 ──
  await p.goto(BASE + '/admin/banners', { waitUntil: 'networkidle' }); await T(900)
  await p.getByRole('button', { name: /새 배너/ }).click(); await T(300)
  await p.fill('input[placeholder="이번 달 이유식 재료 기획전 🛒"]', `테스트 배너 ${ts}`)
  await p.locator('.modal-card').getByRole('button', { name: '저장' }).click(); await T(900)
  check((await p.textContent('body')).includes(`테스트 배너 ${ts}`), '배너 추가')
  await p.screenshot({ path: `${OUT}/banners.png` })

  // ── E. USER 반영: 탐색 2차 칩 + 새 레시피, 홈 캐러셀 ──
  await p.goto(BASE + '/explore', { waitUntil: 'networkidle' }); await T(1200)
  const rootChip = p.locator('.filterbar').first().locator('..').getByRole('button', { name: /진밥/ }).first()
  await rootChip.click(); await T(900)
  const exp = await p.textContent('body')
  check(exp.includes(`버섯${ts}`), '탐색 2차(재료) 칩 노출')
  check(exp.includes(`버섯 진밥 ${ts}`), '공개한 새 레시피 탐색 노출')
  await p.getByRole('button', { name: `버섯${ts}` }).click(); await T(900)
  const exp2 = await p.textContent('body')
  check(exp2.includes(`버섯 진밥 ${ts}`), '2차 칩 필터 동작(버섯→해당 레시피)')
  await p.screenshot({ path: `${OUT}/explore-chips.png` })

  await p.goto(BASE + '/', { waitUntil: 'networkidle' }); await T(1500)
  // 방금 만든 테스트 배너가 실제 캐러셀에 로드되는지 — 항진식 금지 [G1 7/19: aria 프리픽스 '배너 N:'이 아무 슬라이드나 매치하던 결함]
  const slideLabels = await p.locator('.carousel-slide').evaluateAll((els) => els.map((e) => e.getAttribute('aria-label') ?? ''))
  check(slideLabels.some((l) => l.includes(`테스트 배너 ${ts}`)), `홈 캐러셀 DB 배너 실로드(${slideLabels.length}슬라이드)`)

  // ── F. 보안 음성: 일반회원이 categories/banners write ──
  const ctx2 = await b.newContext({ ...devices['iPhone 13'] })
  const p2 = await ctx2.newPage()
  const T2 = (ms = 500) => p2.waitForTimeout(ms)
  await p2.goto(BASE + '/', { waitUntil: 'networkidle' }); await T2()
  await p2.locator('.child-chip').click(); await T2()
  await p2.getByRole('button', { name: /회원가입/ }).click(); await T2(200)
  await p2.fill('input[aria-label="닉네임"]', '일반')
  await p2.fill('input[aria-label="이메일"]', `user_${ts}@gmail.com`)
  await p2.fill('input[aria-label="비밀번호"]', 'test123456')
  await p2.check('input[aria-label="약관 동의"]')
  await p2.check('input[aria-label="민감정보 동의"]')
  await p2.getByRole('button', { name: '회원가입' }).click(); await p2.waitForURL(/onboarding/, { timeout: 8000 }); await T2(800)
  const token = await p2.evaluate(() => {
    const raw = Object.keys(localStorage).find((k) => k.includes('auth-token'))
    try { return raw ? JSON.parse(localStorage.getItem(raw)).access_token : null } catch { return null }
  })
  if (token) {
    const envUrl = (fs.readFileSync('.env.local', 'utf8').match(/VITE_SUPABASE_URL=(.+)/) || [])[1].trim()
    const anon = readAnon()
    const hdr = { apikey: anon, Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', Prefer: 'return=minimal' }
    const res = await ctx2.request.post(`${envUrl}/rest/v1/categories`, { headers: hdr, data: { name: `해킹${ts}`, parent_id: null } })
    check(res.status() === 401 || res.status() === 403, `일반회원 categories insert 차단 (${res.status()})`)
    const res2 = await ctx2.request.post(`${envUrl}/rest/v1/banners`, { headers: hdr, data: { title: `해킹배너${ts}`, link_path: '/x' } })
    check(res2.status() === 401 || res2.status() === 403, `일반회원 banners insert 차단 (${res2.status()})`)
    const res3 = await ctx2.request.post(`${envUrl}/rest/v1/rpc/admin_save_recipe`, { headers: hdr, data: { p: { slug: `hack-${ts}`, title: '해킹', month_stage: 'early', ingredients: [], steps: [] } } })
    check(res3.status() >= 400, `일반회원 admin_save_recipe RPC 차단 (${res3.status()})`)
  } else check(false, '일반회원 토큰 확보')

  // 비관리자 /admin 접근 → 리다이렉트
  const dctx2 = await b.newContext({ viewport: { width: 1280, height: 900 } })
  const dp2 = await dctx2.newPage()
  await dctx2.addCookies(await ctx2.cookies())
  await dp2.goto(BASE + '/', { waitUntil: 'networkidle' }); await dp2.waitForTimeout(600)
  const ls = await p2.evaluate(() => JSON.stringify(localStorage))
  await dp2.evaluate((s) => { const o = JSON.parse(s); for (const k in o) localStorage.setItem(k, o[k]) }, ls)
  await dp2.goto(BASE + '/admin', { waitUntil: 'networkidle' }); await dp2.waitForTimeout(1800)
  check(!dp2.url().includes('/admin'), '비관리자 /admin → 홈 리다이렉트')

  // ── 정리: 테스트 쓰레기 삭제(레시피→카테고리 순서 = FK restrict) ──
  await p.goto(BASE + '/admin/recipes', { waitUntil: 'networkidle' }); await T(900)
  p.on('dialog', (d) => d.accept())
  const junkRow = p.locator('tr').filter({ hasText: `버섯 진밥 ${ts}` })
  await junkRow.getByRole('button', { name: '삭제' }).click(); await T(1000)
  await p.goto(BASE + '/admin/categories', { waitUntil: 'networkidle' }); await T(900)
  const junkCat = p.locator('.adm-cat-sub').filter({ hasText: `버섯${ts}` })
  if (await junkCat.count()) { await junkCat.getByRole('button', { name: '실삭제' }).click(); await T(900) }
  await p.goto(BASE + '/admin/banners', { waitUntil: 'networkidle' }); await T(900)
  const junkBn = p.locator('tr').filter({ hasText: `테스트 배너 ${ts}` })
  if (await junkBn.count()) { await junkBn.getByRole('button', { name: '삭제' }).click(); await T(800) }
  const leftovers = await p.textContent('body')
  check(!leftovers.includes(`테스트 배너 ${ts}`), '테스트 데이터 정리(배너)')

  console.log('\n=== errors:', errs.length, '==='); errs.forEach((e) => console.log(' -', e))
  console.log(`\n=== R3 어드민 E2E: ${fail === 0 && errs.length === 0 ? 'ALL PASS' : `${fail} FAIL / ${errs.length} err`} ===`)
  await b.close()
  process.exit(fail === 0 && errs.length === 0 ? 0 : 1)
})().catch((e) => { console.error(e); process.exit(1) })

function readAnon() {
  try {
    const env = fs.readFileSync('.env.local', 'utf8')
    return (env.match(/VITE_SUPABASE_ANON_KEY=(.+)/) || [])[1]?.trim() ?? ''
  } catch { return '' }
}
