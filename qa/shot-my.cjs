const { chromium, devices } = require('playwright')
const path = require('path'); const fs = require('fs')
const BASE = process.env.BASE || 'http://localhost:5180'
const dir = path.join(__dirname, 'shots'); fs.mkdirSync(dir, { recursive: true })
;(async () => {
  const errs = []
  const b = await chromium.launch({ channel: 'chrome' })
  for (const [tag, ctxOpt] of [['my-mobile', { ...devices['iPhone 13'] }], ['my-desk', { viewport: { width: 1280, height: 900 } }]]) {
    const ctx = await b.newContext(ctxOpt)
    const p = await ctx.newPage()
    p.on('console', m => { if (m.type()==='error') errs.push(tag+': '+m.text()) })
    await p.goto(BASE+'/', { waitUntil: 'networkidle' })
    await p.evaluate(() => { localStorage.setItem('aibap.onboarded','1'); localStorage.setItem('aibap.child', JSON.stringify({name:'콩이',birthDate:'2025-01-10',allergies:['egg','milk']})); localStorage.setItem('aibap.session', JSON.stringify({email:'kong@gmail.com',name:'콩이맘'})); localStorage.setItem('aibap.scraps.kong@gmail.com', JSON.stringify(['beef-zucchini-mid','bibim-rice-complete'])) })
    await p.goto(BASE+'/my', { waitUntil: 'networkidle' }); await p.waitForTimeout(400)
    await p.screenshot({ path: path.join(dir, tag+'.png'), fullPage: true })
    console.log('shot', tag, p.url())
    await ctx.close()
  }
  console.log('errors:', errs.length); errs.forEach(e=>console.log(' -',e))
  await b.close()
})().catch(e=>{console.error(e);process.exit(1)})
