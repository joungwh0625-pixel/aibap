const { chromium, devices } = require('playwright')
const fs = require('fs')
const path = require('path')

const BASE = process.env.BASE || 'http://localhost:5175'
const dir = path.join(__dirname, 'shots')
fs.mkdirSync(dir, { recursive: true })

;(async () => {
  const errs = []
  const b = await chromium.launch({ channel: 'chrome' })
  const ctx = await b.newContext({ ...devices['iPhone 13'] })
  const p = await ctx.newPage()
  p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()) })
  p.on('pageerror', (e) => errs.push('PAGEERROR: ' + e.message))

  const shot = async (name) => {
    await p.waitForTimeout(350)
    await p.screenshot({ path: path.join(dir, name + '.png'), fullPage: true })
    console.log('shot', name, '→', p.url())
  }

  // 1. 첫 실행 → 온보딩 리다이렉트
  await p.goto(BASE + '/', { waitUntil: 'networkidle' })
  await shot('01-onboarding')

  // 온보딩 완료 상태 + 아이(중기) 주입
  await p.evaluate(() => {
    localStorage.setItem('aibap.onboarded', '1')
    localStorage.setItem('aibap.child', JSON.stringify({ birthDate: '2025-01-10', allergies: ['egg', 'milk'] }))
  })
  await p.goto(BASE + '/', { waitUntil: 'networkidle' }); await shot('02-home')
  await p.goto(BASE + '/explore', { waitUntil: 'networkidle' }); await shot('03-explore')
  await p.goto(BASE + '/recipe/beef-zucchini-mid', { waitUntil: 'networkidle' }); await shot('04-detail')
  await p.goto(BASE + '/recipe/egg-tofu-mid', { waitUntil: 'networkidle' }); await shot('05-detail-allergy')
  await p.goto(BASE + '/search', { waitUntil: 'networkidle' }); await shot('06-search')
  await p.goto(BASE + '/scraps', { waitUntil: 'networkidle' }); await shot('07-scraps-guest')
  await p.goto(BASE + '/login', { waitUntil: 'networkidle' }); await shot('08-login')

  console.log('\n=== console/page errors:', errs.length, '===')
  errs.forEach((e) => console.log(' -', e))
  await b.close()
})().catch((e) => { console.error(e); process.exit(1) })
