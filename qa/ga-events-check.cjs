// aibap 의 맞춤 이벤트가 실제 화면에서 나가는지 본다. 구글로 가는 요청과 Supabase 로 가는 쓰기는 막는다(운영 자료와 통계를 건드리지 않게).
const { chromium } = require('playwright'); const base = 'http://127.0.0.1:4397';
(async () => { const b = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {}); const ctx = await b.newContext({ viewport: { width: 420, height: 900 } }); const blocked = { ga: 0, writes: 0 };
  await ctx.route(/google-analytics\.com|googletagmanager\.com|analytics\.google\.com/, (r) => { blocked.ga++; r.abort(); });
  await ctx.route(/supabase\.co/, (r) => { const m = r.request().method(); if (m === 'GET' || m === 'HEAD' || m === 'OPTIONS') return r.continue(); blocked.writes++; r.fulfill({ status: 200, contentType: 'application/json', body: '[]' }); });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(String(e).slice(0, 120)));
  const events = async () => p.evaluate(() => (window.dataLayer || []).map((a) => Array.from(a)).filter((a) => a[0] === 'event').map((a) => [a[1], a[2]]));
  const names = (ev) => ev.map((e) => e[0]); const out = {};
  // 1) 레시피 보기 + 저장
  await p.goto(base + '/recipe/mini-veggie-kimbap'); await p.waitForTimeout(2500);
  let ev = await events(); out.view_item = ev.find((e) => e[0] === 'view_item')?.[1]; out.page_view_recipe = names(ev).includes('page_view');
  // 로그인하지 않은 사람이 저장을 누르면 로그인 화면으로 가고, 그 사실이 남는다(저장 이벤트는 나가지 않는다)
  await p.locator('button[aria-label="스크랩"]').first().click(); await p.waitForTimeout(600);
  ev = await events(); out.login_prompt = ev.find((e) => e[0] === 'login_prompt')?.[1]; out.wishlist_without_login = names(ev).filter((n) => n === 'add_to_wishlist').length; out.after_scrap_url = p.url().replace(base, '').split('?')[0];
  // 2) 구매 링크
  await p.goto(base + '/recipe/recipe-mrne1wtg'); await p.waitForTimeout(2500);
  const buy = p.locator('a.chip.warm', { hasText: '구매' }).first(); out.buy_links = await buy.count();
  if (out.buy_links) { await buy.evaluate((a) => a.addEventListener('click', (e) => e.preventDefault())); await buy.click(); await p.waitForTimeout(300); out.coupang_click = (await events()).find((e) => e[0] === 'coupang_click')?.[1]; }
  // 3) 검색
  await p.goto(base + '/search'); await p.waitForTimeout(1200); const inp = p.locator('.search-pill input').first(); await inp.fill('소고기'); await inp.press('Enter'); await p.waitForTimeout(1500);
  out.search = (await events()).find((e) => e[0] === 'search')?.[1];
  // 4) 계산기: 결과가 처음 나올 때 한 번만
  await p.goto(base + '/tools/growth-percentile'); await p.waitForTimeout(1500);
  await p.locator('button.chip', { hasText: '남아' }).first().click().catch(() => {}); const y = new Date().getFullYear();
  await p.selectOption('select[aria-label="출생 연도"]', String(y)).catch(async () => { await p.selectOption('select[aria-label="출생 연도"]', { index: 1 }); });
  await p.selectOption('select[aria-label="출생 월"]', '3'); await p.selectOption('select[aria-label="출생 일"]', '10');
  await p.fill('input[aria-label="몸무게 kg"]', '8.4'); await p.waitForTimeout(500); await p.fill('input[aria-label="몸무게 kg"]', '8.6'); await p.fill('input[aria-label="키 cm"]', '70'); await p.waitForTimeout(500);
  ev = await events(); out.tool_growth = ev.filter((e) => e[0] === 'tool_calculate').map((e) => e[1]);
  await p.goto(base + '/tools/baby-food-stage'); await p.waitForTimeout(1500);
  await p.selectOption('select[aria-label="출생 연도"]', String(y)).catch(async () => { await p.selectOption('select[aria-label="출생 연도"]', { index: 1 }); }); await p.selectOption('select[aria-label="출생 월"]', '3'); await p.selectOption('select[aria-label="출생 일"]', '10'); await p.waitForTimeout(500);
  out.tool_stage = (await events()).filter((e) => e[0] === 'tool_calculate').map((e) => e[1]);
  // 5) 운영자 화면은 세지 않는다
  await p.goto(base + '/admin'); await p.waitForTimeout(1800); ev = await events(); out.admin_events = ev.filter((e) => JSON.stringify(e).includes('/admin')).length; out.admin_final_url = p.url().replace(base, '');
  console.log(JSON.stringify({ out, blocked, errs }, null, 1)); await b.close(); })();
