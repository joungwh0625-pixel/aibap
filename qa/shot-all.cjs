// 통합 QC 전 화면 스샷 — 모바일(iPhone13)+PC(1280) 주요 화면 전수 [최종 배포 전 QC 7/19]
const { chromium, devices } = require('playwright')
const fs = require('fs')
const { createClient } = require('@supabase/supabase-js')
const BASE = process.env.BASE || 'http://localhost:5180'
const env = fs.readFileSync('.env.local', 'utf8')
const sb = createClient(env.match(/VITE_SUPABASE_URL=(.+)/)[1].trim(), env.match(/VITE_SUPABASE_ANON_KEY=(.+)/)[1].trim())
const OUT = 'qa/shots-final'
fs.mkdirSync(OUT, { recursive: true })

;(async () => {
  // 데이터 있는 계정(생성기·식단 포함)
  const email = `final_${Date.now().toString(36)}@gmail.com`
  const { data: su } = await sb.auth.signUp({ email, password: 'test123456' })
  await sb.from('children').insert({ user_id: su.user.id, name: '검수', birth_date: '2026-01-10', allergies: ['egg'], is_active: true })

  const b = await chromium.launch({ channel: 'chrome' })
  const shots = []
  for (const [tag, ctxOpt] of [['m', { ...devices['iPhone 13'] }], ['pc', { viewport: { width: 1280, height: 900 } }]]) {
    const ctx = await b.newContext(ctxOpt)
    const p = await ctx.newPage()
    p.on('dialog', (d) => d.accept())
    const shot = async (name, path, wait = 1500, full = true) => {
      await p.goto(BASE + path, { waitUntil: 'networkidle' }).catch(() => {})
      await p.waitForTimeout(wait)
      await p.screenshot({ path: `${OUT}/${tag}-${name}.png`, fullPage: full })
      shots.push(`${tag}-${name}`)
    }
    // 비로그인 공개 화면
    await shot('home-guest', '/')
    await shot('explore', '/explore')
    await shot('search', '/search', 1000)
    await shot('login', '/login', 800)
    await shot('tool-stage', '/tools/baby-food-stage')
    await shot('tool-roadmap', '/tools/allergy-roadmap')
    await shot('tool-topping', '/tools/topping-guide')
    await shot('tool-growth', '/tools/growth-percentile')
    await shot('policy', '/policy/terms', 800)
    await shot('notfound', '/nope-404', 800)
    // 로그인
    await p.goto(BASE + '/login', { waitUntil: 'networkidle' })
    await p.fill('input[aria-label="이메일"]', email)
    await p.fill('input[aria-label="비밀번호"]', 'test123456')
    await p.getByRole('button', { name: '로그인' }).click(); await p.waitForTimeout(2500)
    // 생성기로 데이터 채우기(모바일 1회만)
    if (tag === 'm') {
      await p.goto(BASE + '/roadmap', { waitUntil: 'networkidle' }); await p.waitForTimeout(1200)
      const cta = p.getByRole('button', { name: /초기 식단표 만들기/ })
      if (await cta.count()) { await cta.click(); await p.waitForTimeout(600); await p.locator('.modal-card').getByRole('button', { name: /식단표에 담기/ }).click(); await p.waitForTimeout(3000) }
    }
    await shot('home-user', '/')
    await shot('recipe', '/recipe/rice-porridge-base')
    await shot('mealplan', '/meal-plan')
    await shot('diary', '/diary')
    await shot('roadmap-user', '/roadmap')
    await shot('scraps', '/scraps', 1000)
    await shot('my', '/my', 1000)
    await ctx.close()
  }
  await b.close()
  console.log('shots:', shots.length)
})().catch((e) => { console.error(e); process.exit(1) })
