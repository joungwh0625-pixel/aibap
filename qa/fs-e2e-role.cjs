// 권한 관리 E2E — 지정/해제·본인 강등 차단·일반회원 RPC 차단
const { chromium } = require('playwright')
const fs = require('fs')
const BASE = process.env.BASE || 'http://localhost:5180'
const ADMIN = { email: 'admin@aibap.test', pw: require('./creds.cjs').pw }
let fail = 0
const check = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++ }

function readAnon() {
  try { return (fs.readFileSync('.env.local', 'utf8').match(/VITE_SUPABASE_ANON_KEY=(.+)/) || [])[1]?.trim() ?? '' } catch { return '' }
}

;(async () => {
  const errs = []
  const b = await chromium.launch({ channel: 'chrome' })
  const ctx = await b.newContext({ viewport: { width: 1600, height: 1000 } })
  const p = await ctx.newPage()
  p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()) })
  p.on('pageerror', (e) => errs.push('PE: ' + e.message))
  const T = (ms = 600) => p.waitForTimeout(ms)

  await p.goto(BASE + '/login?returnTo=/admin/members', { waitUntil: 'networkidle' }); await T()
  await p.fill('input[aria-label="이메일"]', ADMIN.email)
  await p.fill('input[aria-label="비밀번호"]', ADMIN.pw)
  await p.getByRole('button', { name: '로그인' }).click()
  await p.waitForURL(/\/admin\/members/, { timeout: 10000 })
  await p.waitForSelector('.adm-table td', { timeout: 10000 })
  p.on('dialog', (d) => d.accept())

  // 검색: 이메일로 특정 회원 찾기 [GH — 검색 없던 결함]
  await p.fill('input[placeholder="이메일·닉네임 검색"]', 'e2e_')
  await T(1200)
  const rows = await p.locator('.adm-table tbody tr').count()
  const allMatch = await p.locator('.adm-table tbody tr').evaluateAll((trs) => trs.every((tr) => tr.textContent.includes('e2e_')))
  check(rows > 0 && allMatch, `회원 검색(e2e_ → ${rows}행 전부 매치)`)

  // 권한 필터
  await p.selectOption('select[aria-label="권한 필터"]', 'admin'); await p.fill('input[placeholder="이메일·닉네임 검색"]', ''); await T(1200)
  const adminRows = await p.locator('.adm-table tbody tr').evaluateAll((trs) => trs.every((tr) => tr.textContent.includes('관리자')))
  check(adminRows, '권한 필터(관리자만)')
  await p.selectOption('select[aria-label="권한 필터"]', ''); await T(800)

  // 일반 회원 하나 골라 지정→해제 왕복
  await p.fill('input[placeholder="이메일·닉네임 검색"]', 'e2e_'); await T(1200)
  const userRow = p.locator('tr').filter({ has: p.locator('.adm-pill:not(.warm)', { hasText: '일반' }) }).first()
  const email = await userRow.locator('td').nth(1).textContent()
  await userRow.getByRole('button', { name: '일반' }).click(); await T(1200)
  const row2 = p.locator('tr').filter({ hasText: email })
  check((await row2.textContent()).includes('관리자'), `관리자 지정(${email})`)
  await row2.getByRole('button', { name: '관리자' }).click(); await T(1200)
  check((await row2.textContent()).includes('일반'), '관리자 해제(왕복)')

  // 본인 강등 차단(서버 가드) — 관리자 본인 토큰으로 RPC 직접 호출
  const token = await p.evaluate(() => {
    const raw = Object.keys(localStorage).find((k) => k.includes('auth-token'))
    try { return raw ? JSON.parse(localStorage.getItem(raw)).access_token : null } catch { return null }
  })
  const myId = await p.evaluate(() => {
    const raw = Object.keys(localStorage).find((k) => k.includes('auth-token'))
    try { return raw ? JSON.parse(localStorage.getItem(raw)).user.id : null } catch { return null }
  })
  const anon = readAnon()
  const envUrl = (fs.readFileSync('.env.local', 'utf8').match(/VITE_SUPABASE_URL=(.+)/) || [])[1].trim()
  const selfRes = await ctx.request.post(`${envUrl}/rest/v1/rpc/admin_set_role`, {
    headers: { apikey: anon, Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    data: { p_user_id: myId, p_role: 'user' },
  })
  const selfBody = await selfRes.text()
  check(selfRes.status() >= 400 && /본인의 권한/.test(selfBody), `본인 강등 차단 (${selfRes.status()})`)
  const res = await ctx.request.post(`${envUrl}/rest/v1/rpc/admin_set_role`, {
    headers: { apikey: anon, 'Content-Type': 'application/json' }, // anon(비로그인)
    data: { p_user_id: '00000000-0000-0000-0000-000000000000', p_role: 'admin' },
  })
  check(res.status() >= 400, `비로그인 admin_set_role 차단 (${res.status()})`)

  console.log('\n=== errors:', errs.length, '==='); errs.forEach((e) => console.log(' -', e))
  console.log(`\n=== 권한관리 E2E: ${fail === 0 && errs.length === 0 ? 'ALL PASS' : `${fail} FAIL / ${errs.length} err`} ===`)
  await b.close()
  process.exit(fail === 0 && errs.length === 0 ? 0 : 1)
})().catch((e) => { console.error(e); process.exit(1) })
