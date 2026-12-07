// 다이어리 v2 E2E [7/18 재작성] — 월달력 단일뷰·하루페이지·사진일기(맛로그)·식사량·배변·달력 표시·데스크탑
const { chromium, devices } = require('playwright')
const fs = require('fs')
const { createClient } = require('@supabase/supabase-js')
const BASE = process.env.BASE || 'http://localhost:5180'
fs.mkdirSync('qa/shots-r4', { recursive: true })
const env = fs.readFileSync('.env.local', 'utf8')
const SB_URL = env.match(/VITE_SUPABASE_URL=(.+)/)[1].trim()
const ANON = env.match(/VITE_SUPABASE_ANON_KEY=(.+)/)[1].trim()
const ts = Date.now().toString(36)
let fail = 0
const check = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++ }
const iso = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

;(async () => {
  const sb = createClient(SB_URL, ANON)
  const email = `r4v2_${ts}@gmail.com`
  const { data: su } = await sb.auth.signUp({ email, password: 'test123456' })
  await sb.from('children').insert({ user_id: su.user.id, name: '기록이', birth_date: '2025-11-01', allergies: [], is_active: true })

  const b = await chromium.launch({ channel: 'chrome' })
  const p = await (await b.newContext({ ...devices['iPhone 13'] })).newPage()
  const errs = []
  p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()) })
  p.on('pageerror', (e) => errs.push('PE: ' + e.message))

  await p.goto(BASE + '/login', { waitUntil: 'networkidle' })
  await p.fill('input[aria-label="이메일"]', email)
  await p.fill('input[aria-label="비밀번호"]', 'test123456')
  await p.getByRole('button', { name: '로그인' }).click(); await p.waitForTimeout(2000)

  // ── 월 달력 단일 뷰 ──
  await p.goto(BASE + '/diary', { waitUntil: 'networkidle' }); await p.waitForTimeout(1200)
  check((await p.locator('[role=tablist]').count()) === 0, '주/월 토글 폐지(월 달력 단일)')
  check(/완식률/.test(await p.textContent('body')), '월 요약 유지')
  const today = iso()

  // ── 하루 페이지: 오늘 탭 ──
  await p.locator(`button[aria-label="${today} 오늘"]`).click(); await p.waitForTimeout(1200)
  check(p.url().includes(`/diary/${today}`), '날짜 탭 → 하루 페이지')
  check(/오늘 기록하기/.test(await p.textContent('body')), '빈 일기 CTA')

  // ── 일기 작성(사진 2장 + 본문) ──
  await p.getByRole('button', { name: /기록하기/ }).click(); await p.waitForTimeout(400)
  await p.locator('input[type=file]').setInputFiles(['qa/shots-thumbs/beef-rice-porridge.png', 'qa/shots-thumbs/apple-puree.png'])
  await p.waitForTimeout(4500)
  check((await p.locator('.modal-card img').count()) === 2, '사진 2장 업로드·프리뷰')
  await p.fill('textarea', `첫 이유식 일기 ${ts}`)
  await p.getByRole('button', { name: /저장/ }).click(); await p.waitForTimeout(1800)
  check((await p.locator('.modal-card').count()) === 0, '저장 → 컴포즈 닫힘')
  check((await p.locator('.dd-photo').count()) === 2, '사진 카드 2장 렌더(맛로그 패턴)')
  check(new RegExp(`첫 이유식 일기 ${ts}`).test(await p.textContent('.dd-body')), '일기 본문 렌더')

  // ── 일기 수정: 사진 1장 삭제 ──
  await p.getByRole('button', { name: '일기 수정' }).click(); await p.waitForTimeout(400)
  await p.locator('button[aria-label="사진 삭제"]').first().click(); await p.waitForTimeout(200)
  await p.getByRole('button', { name: /저장/ }).click(); await p.waitForTimeout(1500)
  check((await p.locator('.dd-photo').count()) === 1, '수정으로 사진 1장 삭제 반영')

  // ── 식사량 + 배변 (메모는 일기로 승격 = 하루기록 카드에 텍스트영역 없음) ──
  await p.locator('[role=group][aria-label="아침 식사량"] button', { hasText: '완식' }).click(); await p.waitForTimeout(800)
  check((await p.locator('[role=group][aria-label="아침 식사량"] .chip.on').count()) === 1, '식사량 기록(아침 완식)')
  const cardOpen = await p.locator('button:has-text("정상")').count()
  if (!cardOpen) { await p.getByRole('button', { name: /하루 기록/ }).click(); await p.waitForTimeout(300) }
  await p.locator('button:has-text("정상")').first().click(); await p.waitForTimeout(800)
  check(/1회/.test(await p.textContent('body')), '배변 기록 추가')
  check((await p.locator('textarea').count()) === 0, '하루기록 카드에 메모 없음(일기로 승격)')

  // ── 달력 복귀: 일기 표시 — 사진 있는 날은 ✎ 대신 셀 썸네일 [GH 7/18 갱신] ──
  await p.goto(BASE + '/diary', { waitUntil: 'networkidle' }); await p.waitForTimeout(1400)
  check((await p.locator(`button[aria-label*="${today}"] img`).count()) >= 1, '달력 셀에 일기 사진 썸네일(✎ 대체)')
  await p.screenshot({ path: 'qa/shots-r4/diary2-month.png' })

  // ── 과거/미래/잘못된 날짜 ──
  const past = new Date(); past.setDate(past.getDate() - 2)
  await p.goto(BASE + `/diary/${iso(past)}`, { waitUntil: 'networkidle' }); await p.waitForTimeout(900)
  check(/이 날 기록하기/.test(await p.textContent('body')), '과거 날짜 일기 CTA')
  const fut = new Date(); fut.setDate(fut.getDate() + 2)
  await p.goto(BASE + `/diary/${iso(fut)}`, { waitUntil: 'networkidle' }); await p.waitForTimeout(900)
  const fb = await p.textContent('body')
  check(/당일부터/.test(fb) && !/오늘 기록하기/.test(fb), '미래 날짜 기록 차단 안내')
  await p.goto(BASE + '/diary/2026-13-99', { waitUntil: 'networkidle' }); await p.waitForTimeout(900)
  check(!p.url().includes('2026-13-99'), '잘못된 날짜 리다이렉트')

  // ── 데스크탑 뷰포트 ──
  const d = await (await b.newContext({ viewport: { width: 1280, height: 1000 } })).newPage()
  const ls = await p.evaluate(() => JSON.stringify(localStorage))
  await d.goto(BASE + '/', { waitUntil: 'networkidle' })
  await d.evaluate((s) => { const o = JSON.parse(s); for (const k in o) localStorage.setItem(k, o[k]) }, ls)
  await d.goto(BASE + `/diary/${today}`, { waitUntil: 'networkidle' }); await d.waitForTimeout(1500)
  check((await d.locator('.dd-photo').count()) === 1, '데스크탑 하루 페이지 렌더')
  await d.screenshot({ path: 'qa/shots-r4/diary2-desk.png' })

  console.log('\n=== errors:', errs.length, '==='); errs.forEach((e) => console.log(' -', e))
  console.log(`\n=== 다이어리 v2 E2E: ${fail === 0 && errs.length === 0 ? 'ALL PASS' : `${fail} FAIL / ${errs.length} err`} ===`)
  await b.close()
  process.exit(fail === 0 && errs.length === 0 ? 0 : 1)
})().catch((e) => { console.error(e); process.exit(1) })
