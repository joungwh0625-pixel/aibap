// 초기 식단표 생성기 E2E [토핑, docs/topping-plan-g0.md] — CTA·시트·병합생성·NEW뱃지·딥링크·allergic 정리
const { chromium, devices } = require('playwright')
const fs = require('fs')
const { createClient } = require('@supabase/supabase-js')
const BASE = process.env.BASE || 'http://localhost:5180'
const env = fs.readFileSync('.env.local', 'utf8')
const SB_URL = env.match(/VITE_SUPABASE_URL=(.+)/)[1].trim()
const ANON = env.match(/VITE_SUPABASE_ANON_KEY=(.+)/)[1].trim()
const ts = Date.now().toString(36)
let fail = 0
const check = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++ }

;(async () => {
  const sb = createClient(SB_URL, ANON)
  const email = `gen_${ts}@gmail.com`
  const { data: su } = await sb.auth.signUp({ email, password: 'test123456' })
  const { data: ch } = await sb.from('children').insert({ user_id: su.user.id, name: '토핑이', birth_date: '2026-02-01', allergies: [], is_active: true }).select('id').single()

  const b = await chromium.launch({ channel: 'chrome' })
  const p = await (await b.newContext({ ...devices['iPhone 13'] })).newPage()
  const errs = []
  p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()) })
  p.on('pageerror', (e) => errs.push('PE: ' + e.message))
  p.on('dialog', (d) => d.accept())

  await p.goto(BASE + '/login', { waitUntil: 'networkidle' })
  await p.fill('input[aria-label="이메일"]', email)
  await p.fill('input[aria-label="비밀번호"]', 'test123456')
  await p.getByRole('button', { name: '로그인' }).click(); await p.waitForTimeout(2000)

  // CTA(early만) → 시트
  await p.goto(BASE + '/roadmap', { waitUntil: 'networkidle' }); await p.waitForTimeout(1200)
  check(/초기 식단표 만들기/.test(await p.textContent('body')), 'CTA 노출(early 아이)')
  await p.getByRole('button', { name: /초기 식단표 만들기/ }).click(); await p.waitForTimeout(600)
  const sheetTxt = await p.locator('.modal-card').textContent()
  check(/테스트할 재료/.test(sheetTxt) && /미리보기/.test(sheetTxt), '시트: 재료 체크+미리보기')
  check((await p.locator('.modal-card tbody tr').count()) === 30, '기본 체크 = 30일 수용분')
  check(/쌀/.test(await p.locator('.modal-card tbody tr').first().textContent()), '첫 NEW = 쌀(로드맵 순서)')

  // 생성 → 식단표
  await p.locator('.modal-card').getByRole('button', { name: /식단표에 담기/ }).click(); await p.waitForTimeout(3500)
  check(p.url().includes('/meal-plan'), '생성 후 식단표 이동')
  const mealTxt = await p.textContent('body')
  check(/NEW · 쌀 테스트/.test(mealTxt), '아침 슬롯 NEW 뱃지')
  check(/쌀죽 베이스/.test(mealTxt), '아침 슬롯 베이스 채움(토핑 v2)')
  const { count: rows } = await sb.from('meal_plan_items').select('*', { count: 'exact', head: true }).eq('child_id', ch.id)
  check(rows === 63, `DB 슬롯 63행(곡류12일 + 비곡류 베이스/NEW/곁들임) — 실제 ${rows}`)

  // 병합: 재생성해도 중복 생성 없음
  await p.goto(BASE + '/roadmap', { waitUntil: 'networkidle' }); await p.waitForTimeout(900)
  await p.getByRole('button', { name: /초기 식단표 만들기/ }).click(); await p.waitForTimeout(500)
  await p.locator('.modal-card').getByRole('button', { name: /식단표에 담기/ }).click(); await p.waitForTimeout(3000)
  const { count: rows2 } = await sb.from('meal_plan_items').select('*', { count: 'exact', head: true }).eq('child_id', ch.id)
  check(rows2 === rows, `재생성=병합(겹치는 날 스킵, ${rows2}행 유지)`)

  // NEW 뱃지 → 로드맵 시트 딥링크
  await p.goto(BASE + '/meal-plan', { waitUntil: 'networkidle' }); await p.waitForTimeout(1200)
  await p.getByRole('button', { name: /쌀 테스트/ }).click(); await p.waitForTimeout(1200)
  check(p.url().includes('/roadmap?test=rice'), '뱃지 탭 → 로드맵 테스트 시트 직결')

  // 테스트 시작 → 이상 반응 판정 → 미래 생성분 정리(확인 2단 + window.confirm)
  await p.getByRole('button', { name: /테스트 시작/ }).click(); await p.waitForTimeout(1200)
  await p.goto(BASE + '/roadmap?test=rice', { waitUntil: 'networkidle' }); await p.waitForTimeout(1000)
  await p.getByRole('button', { name: /이상 반응/ }).click(); await p.waitForTimeout(400)
  await p.getByRole('button', { name: '확인', exact: true }).click(); await p.waitForTimeout(3000)
  const { data: rice } = await sb.from('recipes').select('id').eq('slug', 'rice-porridge-base').single()
  const today = new Date(); const iso = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`
  const { count: remain } = await sb.from('meal_plan_items').select('*', { count: 'exact', head: true }).eq('child_id', ch.id).eq('recipe_id', rice.id).gte('date', iso)
  check(remain === 0, 'allergic 판정 → 미래 생성 슬롯 정리(0)')

  // 자동 생성분 일괄 삭제 [GH 7/18 #2] — 수동 담기 보존 확인 포함
  await p.goto(BASE + '/meal-plan', { waitUntil: 'networkidle' }); await p.waitForTimeout(1200)
  const { data: anyRec } = await sb.from('recipes').select('id').eq('is_published', true).limit(1).single()
  await sb.from('meal_plan_items').insert({ user_id: su.user.id, child_id: ch.id, date: iso, meal_type: 'dinner', recipe_id: anyRec.id }) // 수동 담기(is_gen=false)
  await p.getByRole('button', { name: /자동 생성분 일괄 삭제/ }).click(); await p.waitForTimeout(2500)
  const { count: genLeft } = await sb.from('meal_plan_items').select('*', { count: 'exact', head: true }).eq('child_id', ch.id).eq('is_gen', true).gte('date', iso)
  check(genLeft === 0, '일괄 삭제 → 오늘 이후 생성분 0')
  const { count: manualLeft } = await sb.from('meal_plan_items').select('*', { count: 'exact', head: true }).eq('child_id', ch.id).eq('is_gen', false)
  check(manualLeft === 1, '수동 담기 보존(1행)')
  const { data: genRow } = await sb.from('meal_plan_gen').select('child_id').eq('child_id', ch.id).maybeSingle()
  check(!genRow, 'gen 파라미터 제거(뱃지 파생 소멸)')

  console.log('\n=== errors:', errs.length, '==='); errs.forEach((e) => console.log(' -', e))
  console.log(`\n=== 생성기 E2E: ${fail === 0 && errs.length === 0 ? 'ALL PASS' : `${fail} FAIL / ${errs.length} err`} ===`)
  await b.close()
  process.exit(fail === 0 && errs.length === 0 ? 0 : 1)
})().catch((e) => { console.error(e); process.exit(1) })
