const { chromium, devices } = require('playwright')
const path=require('path'),fs=require('fs'); const BASE='http://localhost:5180'; const E=`meal_${Date.now()}@gmail.com`,PW='test123456'
const dir=path.join(__dirname,'shots'); fs.mkdirSync(dir,{recursive:true})
;(async()=>{
  const errs=[]; const b=await chromium.launch({channel:'chrome'}); const ctx=await b.newContext({...devices['iPhone 13']}); const p=await ctx.newPage()
  p.on('console',m=>{if(m.type()==='error')errs.push(m.text())}); p.on('pageerror',e=>errs.push('PE:'+e.message))
  const T=(ms=500)=>p.waitForTimeout(ms)
  await p.goto(BASE+'/',{waitUntil:'networkidle'}); await T()
  // 가입
  await p.locator('.child-chip').click(); await T()
  await p.getByRole('button',{name:/회원가입/}).click(); await T(200)
  await p.fill('input[aria-label="닉네임"]','밥마'); await p.fill('input[aria-label="이메일"]',E); await p.fill('input[aria-label="비밀번호"]',PW)
  await p.check('input[aria-label="약관 동의"]')
  await p.check('input[aria-label="민감정보 동의"]')
  await p.getByRole('button',{name:'회원가입'}).click(); await p.waitForURL(/onboarding/,{timeout:8000}); await T()
  // 아이 등록(중기)
  await p.fill('#child-name','콩이'); await p.selectOption('select[aria-label="출생 연도"]','2025'); await p.selectOption('select[aria-label="출생 월"]','11'); await p.selectOption('select[aria-label="출생 일"]','10')
  await p.getByRole('button',{name:'다음'}).click(); await T(1500)
  // 식단표
  await p.goto(BASE+'/meal-plan',{waitUntil:'networkidle'}); await T(800)
  await p.screenshot({path:path.join(dir,'meal-1-empty.png'),fullPage:true}); console.log('식단표 빈:', p.url())
  // 자동 담기
  await p.getByRole('button',{name:/추천 식단 자동 담기/}).click(); await T(2500)
  await p.screenshot({path:path.join(dir,'meal-2-filled.png'),fullPage:true}); console.log('자동담기 후')
  // 장보기
  await p.getByRole('button',{name:/장보기/}).click(); await p.waitForURL(/shopping/,{timeout:6000}); await T(1500)
  await p.screenshot({path:path.join(dir,'meal-3-shopping.png'),fullPage:true}); console.log('장보기:', p.url())
  console.log('errors:',errs.length); errs.slice(0,5).forEach(e=>console.log(' -',e))
  await b.close()
})().catch(e=>{console.error(e);process.exit(1)})
