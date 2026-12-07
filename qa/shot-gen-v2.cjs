// 생성기 v2 토핑 구조 스샷 — GenSheet 미리보기(베이스 컬럼) + 식단표 슬롯, 모바일/데스크탑
const { chromium, devices } = require('playwright')
const fs = require('fs')
const { createClient } = require('@supabase/supabase-js')
const BASE = process.env.BASE || 'http://localhost:5180'
const env = fs.readFileSync('.env.local', 'utf8')
const SB_URL = env.match(/VITE_SUPABASE_URL=(.+)/)[1].trim()
const ANON = env.match(/VITE_SUPABASE_ANON_KEY=(.+)/)[1].trim()
const ts = Date.now().toString(36)

;(async () => {
  const sb = createClient(SB_URL, ANON)
  const email = `shot_${ts}@gmail.com`
  const { data: su } = await sb.auth.signUp({ email, password: 'test123456' })
  await sb.from('children').insert({ user_id: su.user.id, name: '토핑이', birth_date: '2026-02-01', allergies: [], is_active: true })

  const b = await chromium.launch({ channel: 'chrome' })
  for (const [tag, ctxOpt] of [['m', { ...devices['iPhone 13'] }], ['pc', { viewport: { width: 1280, height: 900 } }]]) {
    const p = await (await b.newContext(ctxOpt)).newPage()
    await p.goto(BASE + '/login', { waitUntil: 'networkidle' })
    await p.fill('input[aria-label="이메일"]', email)
    await p.fill('input[aria-label="비밀번호"]', 'test123456')
    await p.getByRole('button', { name: '로그인' }).click(); await p.waitForTimeout(2000)
    await p.goto(BASE + '/roadmap', { waitUntil: 'networkidle' }); await p.waitForTimeout(1200)
    await p.getByRole('button', { name: /초기 식단표 만들기/ }).click(); await p.waitForTimeout(800)
    await p.screenshot({ path: `qa/shots/gen-v2-sheet-${tag}.png` })
    if (tag === 'm') { // 생성은 1회만(모바일에서), PC는 기존 데이터 열람
      p.on('dialog', (d) => d.accept())
      await p.locator('.modal-card').getByRole('button', { name: /식단표에 담기/ }).click(); await p.waitForTimeout(3500)
    } else { await p.keyboard.press('Escape'); await p.waitForTimeout(400) }
    await p.goto(BASE + '/meal-plan', { waitUntil: 'networkidle' }); await p.waitForTimeout(1500)
    await p.screenshot({ path: `qa/shots/gen-v2-meal-${tag}.png`, fullPage: tag === 'm' })
    await p.context().close()
  }
  await b.close()
  console.log('shots done')
})().catch((e) => { console.error(e); process.exit(1) })
