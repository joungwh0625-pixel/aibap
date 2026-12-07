// 선택 일괄 공개/비공개 E2E [GH 7/17] — 선택 UI·확인 다이얼로그·RLS 실효(anon 가시성)·필터 초기화·자가정리
const { chromium } = require('playwright')
const fs = require('fs')
const { createClient } = require('@supabase/supabase-js')
const BASE = process.env.BASE || 'http://localhost:5180'
const env = fs.readFileSync('.env.local', 'utf8')
const SB_URL = env.match(/VITE_SUPABASE_URL=(.+)/)[1].trim()
const ANON = env.match(/VITE_SUPABASE_ANON_KEY=(.+)/)[1].trim()
const ADMIN = { email: 'admin@aibap.test', password: require('./creds.cjs').pw }
const ts = Date.now().toString(36)
let fail = 0
const check = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++ }

;(async () => {
  const sb = createClient(SB_URL, ANON)
  await sb.auth.signInWithPassword(ADMIN)
  const ids = []
  for (const n of [1, 2, 3]) {
    const { data, error } = await sb.rpc('admin_save_recipe', { p: {
      id: null, slug: `e2e-bulk-${n}-${ts}`, title: `일괄테스트${n} ${ts}`, thumbnail_url: '',
      month_stage: 'mid', category_id: '', main_ingredient_id: '', servings: '1회분', cook_minutes: '5',
      difficulty: '1', summary: 'bulk e2e', nutrition: {}, allergen_flags: [], is_published: false,
      ingredients: [{ name: `일괄재료${ts}`, amount: '10g', coupang_url: '' }, { name: '물', amount: '10ml', coupang_url: '' }],
      steps: [{ body: '하나', image_url: '' }, { body: '둘', image_url: '' }, { body: '셋', image_url: '' }],
    } })
    if (error) { console.error('셋업 실패:', error.message); process.exit(1) }
    ids.push(data)
  }

  const b = await chromium.launch({ channel: 'chrome' })
  const p = await (await b.newContext({ viewport: { width: 1280, height: 1000 } })).newPage()
  const errs = []
  p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()) })
  p.on('pageerror', (e) => errs.push('PE: ' + e.message))
  p.on('dialog', (d) => d.accept()) // confirm 수락

  await p.goto(BASE + '/login?returnTo=/admin/recipes', { waitUntil: 'networkidle' })
  await p.fill('input[aria-label="이메일"]', ADMIN.email)
  await p.fill('input[aria-label="비밀번호"]', ADMIN.password)
  await p.getByRole('button', { name: '로그인' }).click()
  await p.waitForSelector('table.adm-table', { timeout: 15000 })

  // 검색으로 전용 3건만 필터 → 전체선택 → 일괄 공개
  await p.fill('input[placeholder="제목 검색"]', `일괄테스트`); await p.waitForTimeout(700)
  check((await p.locator('tbody tr').count()) === 3, '전용 3건 필터')
  await p.check('input[aria-label="전체 선택"]'); await p.waitForTimeout(200)
  check(/3개 선택/.test(await p.textContent('body')), '전체선택 → 3개 선택 표시')
  await p.getByRole('button', { name: '일괄 공개' }).click(); await p.waitForTimeout(1200)
  const after = await p.textContent('tbody')
  check(!/비공개/.test(after) && (after.match(/공개/g) ?? []).length >= 3, '일괄 공개 반영(3행 전부)')
  check(!/개 선택/.test(await p.textContent('body')), '작업 후 선택 초기화')

  // anon 가시성 실검증(RLS 실효)
  const anonC = createClient(SB_URL, ANON)
  const { data: vis } = await anonC.from('recipes').select('slug').in('id', ids)
  check(vis.length === 3, `anon 공개 확인(${vis.length}/3)`)

  // 개별 선택 → 일괄 비공개
  await p.locator('tbody tr').nth(0).locator('input[type=checkbox]').check()
  await p.locator('tbody tr').nth(1).locator('input[type=checkbox]').check()
  check(/2개 선택/.test(await p.textContent('body')), '개별선택 2건 카운트')
  await p.getByRole('button', { name: '일괄 비공개' }).click(); await p.waitForTimeout(1200)
  const { data: vis2 } = await anonC.from('recipes').select('slug').in('id', ids)
  check(vis2.length === 1, `일괄 비공개 후 anon 1건만(${vis2.length})`)

  // 필터 변경 시 선택 초기화
  await p.locator('tbody tr').nth(0).locator('input[type=checkbox]').check()
  await p.selectOption('select[aria-label="공개 필터"]', 'n'); await p.waitForTimeout(700)
  check(!/개 선택/.test(await p.textContent('body')), '필터 변경 → 선택 초기화')
  await p.screenshot({ path: 'qa/shots-admin/bulk.png' })

  // 정리
  for (const id of ids) await sb.from('recipes').delete().eq('id', id)
  const { data: left } = await sb.from('recipes').select('id').in('id', ids)
  check(left.length === 0, '전용 레시피 정리 완료')

  console.log('\n=== errors:', errs.length, '==='); errs.forEach((e) => console.log(' -', e))
  console.log(`\n=== 일괄공개 E2E: ${fail === 0 && errs.length === 0 ? 'ALL PASS' : `${fail} FAIL / ${errs.length} err`} ===`)
  await b.close()
  process.exit(fail === 0 && errs.length === 0 ? 0 : 1)
})().catch((e) => { console.error(e); process.exit(1) })
