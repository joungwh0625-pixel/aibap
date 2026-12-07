const { chromium } = require('playwright')
const fs = require('fs'); const path = require('path')
const BASE = process.env.BASE || 'http://localhost:5180'
const dir = path.join(__dirname, 'shots-desk'); fs.mkdirSync(dir, { recursive: true })
;(async () => {
  const errs = []
  const b = await chromium.launch({ channel: 'chrome' })
  const ctx = await b.newContext({ viewport: { width: 1280, height: 900 } })
  const p = await ctx.newPage()
  p.on('console', m => { if (m.type()==='error') errs.push(m.text()) })
  p.on('pageerror', e => errs.push('PAGEERROR: '+e.message))
  const shot = async n => { await p.waitForTimeout(400); await p.screenshot({ path: path.join(dir, n+'.png'), fullPage: true }); console.log('shot', n, p.url()) }
  await p.goto(BASE+'/', { waitUntil:'networkidle' }); await shot('01-onboarding-desk')
  await p.evaluate(()=>{ localStorage.setItem('aibap.onboarded','1'); localStorage.setItem('aibap.child', JSON.stringify({name:'콩이',birthDate:'2025-01-10',allergies:['egg','milk']})) })
  await p.goto(BASE+'/', { waitUntil:'networkidle' }); await shot('02-home-desk')
  await p.goto(BASE+'/explore', { waitUntil:'networkidle' }); await shot('03-explore-desk')
  await p.goto(BASE+'/recipe/beef-zucchini-mid', { waitUntil:'networkidle' }); await shot('04-detail-desk')
  await p.goto(BASE+'/login', { waitUntil:'networkidle' }); await shot('05-login-desk')
  console.log('\n=== errors:', errs.length, '==='); errs.forEach(e=>console.log(' -',e))
  await b.close()
})().catch(e=>{console.error(e);process.exit(1)})
