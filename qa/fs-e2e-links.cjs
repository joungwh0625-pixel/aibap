// 재료 쿠팡링크 중앙 관리 E2E [0020] — 일괄 적용·v3 자동적용·해제 비파괴·스텝이미지 보존·보안 음성
// 전용 유니크 재료명 레시피를 자가 생성/삭제 — 픽스처·실콘텐츠 무오염 [G0 #3]
const { chromium } = require('playwright')
const fs = require('fs')
const { createClient } = require('@supabase/supabase-js')
const BASE = process.env.BASE || 'http://localhost:5180'
const OUT = 'qa/shots-links'; fs.mkdirSync(OUT, { recursive: true })
const env = fs.readFileSync('.env.local', 'utf8')
const SB_URL = env.match(/VITE_SUPABASE_URL=(.+)/)[1].trim()
const ANON = env.match(/VITE_SUPABASE_ANON_KEY=(.+)/)[1].trim()
const ADMIN = { email: 'admin@aibap.test', password: require('./creds.cjs').pw }
const ts = Date.now().toString(36)
const ING = `E2E재료${ts}`
const URL1 = 'https://link.coupang.com/a/e2etest'
let fail = 0
const check = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++ }

;(async () => {
  const sb = createClient(SB_URL, ANON)
  const { error: le } = await sb.auth.signInWithPassword(ADMIN)
  if (le) { console.error('어드민 로그인 실패:', le.message); process.exit(1) }
  const recipe = (n, extra = {}) => ({
    id: null, slug: `e2e-links-${n}-${ts}`, title: `링크테스트${n} ${ts}`, thumbnail_url: '',
    month_stage: 'mid', category_id: '', main_ingredient_id: '', servings: '1회분',
    cook_minutes: '10', difficulty: '1', summary: 'e2e', nutrition: {}, allergen_flags: [],
    is_published: true,
    ingredients: [{ name: ING, amount: '10g', coupang_url: '' }, { name: `물${ts}`, amount: '100ml', coupang_url: '' }],
    steps: [{ body: '섞는다', image_url: '' }, { body: '끓인다', image_url: '' }, { body: '식힌다', image_url: '' }],
    ...extra,
  })
  const saved = []
  for (const n of [1, 2]) {
    const { data, error } = await sb.rpc('admin_save_recipe', { p: recipe(n) })
    if (error) { console.error('셋업 실패:', error.message); process.exit(1) }
    saved.push(data)
  }

  // ── UI: 탭 진입 → 검색 → 저장(일괄 적용) ──
  const b = await chromium.launch({ channel: 'chrome' })
  const p = await (await b.newContext({ viewport: { width: 1280, height: 1000 } })).newPage()
  const errs = []
  p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()) })
  p.on('pageerror', (e) => errs.push('PE: ' + e.message))
  await p.goto(BASE + '/login?returnTo=/admin/ingredients', { waitUntil: 'networkidle' })
  await p.fill('input[aria-label="이메일"]', ADMIN.email)
  await p.fill('input[aria-label="비밀번호"]', ADMIN.password)
  await p.getByRole('button', { name: '로그인' }).click()
  await p.waitForSelector('table.adm-table', { timeout: 15000 }); await p.waitForTimeout(800)
  check(/재료 링크/.test(await p.textContent('h1')), '재료 링크 탭 진입')

  await p.fill('input[aria-label="재료 검색"]', ING); await p.waitForTimeout(400)
  const row = p.locator('tr').filter({ hasText: ING })
  check((await row.count()) === 1, '전용 재료 검색 노출(집계 1행)')
  check(/미연결/.test(await row.textContent()), '초기 상태 = 미연결')
  check((await row.locator('td').nth(1).textContent()).trim() === '2', '사용 레시피 수 = 2')

  // 잘못된 도메인 거부(클라 검증)
  await row.locator('input').fill('https://evil.com/x')
  await row.getByTitle(/저장/).click(); await p.waitForTimeout(400)
  check(/coupang\.com/.test(await p.textContent('body')), '잘못된 도메인 거부 안내')

  await row.locator('input').fill(URL1)
  await row.getByTitle(/저장/).click(); await p.waitForTimeout(900)
  check(/일괄 적용했어요/.test(await p.textContent('body')), '저장 성공 메시지(적용 수)')
  check(/전체/.test(await row.textContent()), '저장 후 상태 = 전체')
  await p.screenshot({ path: `${OUT}/tab.png` })

  // DB: 두 레시피 모두 일괄 적용됐나
  const { data: rows1 } = await sb.from('recipe_ingredients').select('coupang_url,recipe_id').eq('name', ING)
  check(rows1.length === 2 && rows1.every((r) => r.coupang_url === URL1), '전 레시피 일괄 적용(DB)')

  // ── v3 자동 적용: 새 레시피 빈 URL → 마스터 채움 + 스텝 이미지 보존 [G0 #1·#7] ──
  const imgUrl = `${SB_URL}/storage/v1/object/public/images/recipes/e2e/${ts}.png`
  const { data: r3 } = await sb.rpc('admin_save_recipe', { p: recipe(3, { steps: [{ body: '이미지스텝', image_url: imgUrl }, { body: '둘', image_url: '' }, { body: '셋', image_url: '' }] }) })
  saved.push(r3)
  const { data: auto } = await sb.from('recipe_ingredients').select('coupang_url').eq('recipe_id', r3).eq('name', ING).single()
  check(auto?.coupang_url === URL1, '새 레시피 빈 URL → 마스터 자동 적용(v3)')
  // 재저장(업서트) 후 스텝 이미지 보존
  const { data: full } = await sb.from('recipes').select('id,slug,title,month_stage,recipe_ingredients(name,amount,coupang_url),recipe_steps(step_no,body,image_url)').eq('id', r3).single()
  await sb.rpc('admin_save_recipe', { p: recipe(3, {
    id: r3,
    steps: full.recipe_steps.sort((a, c) => a.step_no - c.step_no).map((s) => ({ body: s.body, image_url: s.image_url ?? '' })),
  }) })
  const { data: st2 } = await sb.from('recipe_steps').select('image_url').eq('recipe_id', r3).eq('step_no', 1).single()
  check(st2?.image_url === imgUrl, '재저장 후 스텝 이미지 보존(v2 회귀 방지)')

  // 개별 오버라이드 유지: 폼에 명시된 URL은 마스터가 안 덮음
  const OVERRIDE = 'https://www.coupang.com/vp/products/override'
  await sb.rpc('admin_save_recipe', { p: recipe(3, { id: r3, ingredients: [{ name: ING, amount: '10g', coupang_url: OVERRIDE }] }) })
  const { data: ov } = await sb.from('recipe_ingredients').select('coupang_url').eq('recipe_id', r3).eq('name', ING).single()
  check(ov?.coupang_url === OVERRIDE, '개별 오버라이드 URL 유지(v3가 안 덮음)')

  // ── 해제: 마스터만 삭제, 기존 행 유지 [G0 #6] ──
  await p.reload({ waitUntil: 'networkidle' }); await p.waitForTimeout(800) // v3 생성분 반영 목록으로 갱신
  await p.fill('input[aria-label="재료 검색"]', ING); await p.waitForTimeout(400)
  const row2 = p.locator('tr').filter({ hasText: ING })
  await row2.getByTitle(/마스터 해제/).click(); await p.waitForTimeout(800)
  check(/해제했어요/.test(await p.textContent('body')), '해제 성공 메시지')
  const { data: master } = await sb.from('ingredient_links').select('name').eq('name', ING)
  check(master.length === 0, '마스터 행 삭제(DB)')
  const { data: kept } = await sb.from('recipe_ingredients').select('coupang_url').eq('name', ING).eq('recipe_id', saved[0])
  check(kept[0]?.coupang_url === URL1, '해제 후 기존 레시피 링크 유지(비파괴)')

  // ── 보안 음성: anon RPC 차단 ──
  const anonRes = await fetch(`${SB_URL}/rest/v1/rpc/admin_set_ingredient_url`, {
    method: 'POST', headers: { apikey: ANON, 'Content-Type': 'application/json' },
    body: JSON.stringify({ p_name: ING, p_url: URL1 }),
  })
  check(anonRes.status >= 400, `anon admin_set_ingredient_url 차단 (${anonRes.status})`)
  const anonList = await fetch(`${SB_URL}/rest/v1/rpc/admin_ingredient_list`, {
    method: 'POST', headers: { apikey: ANON, 'Content-Type': 'application/json' }, body: '{}',
  })
  check(anonList.status >= 400, `anon admin_ingredient_list 차단 (${anonList.status})`)
  const { data: masterCheck } = await sb.from('ingredient_links').select('name').eq('name', ING)
  check(masterCheck.length === 0, 'anon 시도 후 마스터 미생성(쓰기 차단 실효)')

  // ── 혼재 상태 UI: recipe2를 URL2로 → urls 2종·마스터 없음 [G1 #4]
  const URL2 = 'https://www.coupang.com/vp/products/second'
  await sb.rpc('admin_save_recipe', { p: recipe(2, { id: saved[1], ingredients: [{ name: ING, amount: '10g', coupang_url: URL2 }] }) })
  await p.reload({ waitUntil: 'networkidle' }); await p.waitForTimeout(800)
  await p.fill('input[aria-label="재료 검색"]', ING); await p.waitForTimeout(400)
  const rowM = p.locator('tr').filter({ hasText: ING })
  check(/여러 링크 혼재/.test(await rowM.locator('input').getAttribute('placeholder') ?? ''), '혼재 placeholder(urls 2종)')

  // ── 레시피 내 중복 행(하나 링크·하나 빈) → 완전연결 아님 = '일부' [G1 #2]
  const { data: r4 } = await sb.rpc('admin_save_recipe', { p: recipe(4, { ingredients: [
    { name: ING, amount: '5g', coupang_url: URL1 }, { name: ING, amount: '5g', coupang_url: '' }] }) })
  saved.push(r4)
  await p.reload({ waitUntil: 'networkidle' }); await p.waitForTimeout(800)
  await p.fill('input[aria-label="재료 검색"]', ING); await p.waitForTimeout(400)
  check(/일부 3\/4/.test(await p.locator('tr').filter({ hasText: ING }).textContent()), "중복 행 레시피 = 미완전연결('일부 3/4')")

  // ── trim 변형: 공백 낀 이름/URL로 RPC 저장 → trim 매칭으로 전행(5곳) 적용 [G1 #8·G0 #2]
  const { data: nApplied } = await sb.rpc('admin_set_ingredient_url', { p_name: `  ${ING}  `, p_url: `  ${URL1}  ` })
  check(nApplied === 5, `trim 변형 저장 → 전행 적용(${nApplied}/5)`)
  const { data: masterTrim } = await sb.from('ingredient_links').select('name,coupang_url').eq('name', ING)
  check(masterTrim.length === 1 && masterTrim[0].coupang_url === URL1, 'trim된 이름·URL로 마스터 저장')

  // ── anon 테이블 직접 select 차단(RLS) — 마스터 존재 상태에서 [G1 #4]
  const anonC = createClient(SB_URL, ANON)
  const { data: anonSel } = await anonC.from('ingredient_links').select('name')
  check((anonSel ?? []).length === 0, 'anon ingredient_links select 차단(RLS)')

  // ── 일반회원(authenticated) RPC 차단 — 실공격 경로는 grant 대상인 로그인 회원 [G1 #3]
  const userC = createClient(SB_URL, ANON)
  const { error: suErr } = await userC.auth.signUp({ email: `linkuser_${ts}@gmail.com`, password: 'test123456' })
  if (suErr) check(false, `일반회원 가입(${suErr.message})`)
  const setTry = await userC.rpc('admin_set_ingredient_url', { p_name: ING, p_url: URL2 })
  check(!!setTry.error && /권한이 없습니다/.test(setTry.error.message), '일반회원 admin_set_ingredient_url 차단(is_admin 가드)')
  const listTry = await userC.rpc('admin_ingredient_list')
  check(!!listTry.error, '일반회원 admin_ingredient_list 차단')
  const { data: afterUser } = await sb.from('ingredient_links').select('coupang_url').eq('name', ING)
  check(afterUser[0]?.coupang_url === URL1, '일반회원 시도 후 마스터 불변')

  // ── 고아 마스터: 레시피 전부 삭제 → 목록에 '고아' 노출 → 해제로 행 제거 [G0 #4·G1 #4]
  for (const id of saved) await sb.from('recipes').delete().eq('id', id)
  await p.reload({ waitUntil: 'networkidle' }); await p.waitForTimeout(800)
  await p.fill('input[aria-label="재료 검색"]', ING); await p.waitForTimeout(400)
  const rowO = p.locator('tr').filter({ hasText: ING })
  check(/고아/.test(await rowO.textContent()), '고아 마스터 목록 노출')
  await rowO.getByTitle(/마스터 해제/).click(); await p.waitForTimeout(800)
  check((await p.locator('tr').filter({ hasText: ING }).count()) === 0, '고아 해제 시 목록에서 제거')

  // ── 정리 확인: 전용 재료 행·마스터 잔재 0 [G0 #3] ──
  const { data: leftovers } = await sb.from('recipe_ingredients').select('id').eq('name', ING)
  const { data: leftMaster } = await sb.from('ingredient_links').select('name').eq('name', ING)
  check(leftovers.length === 0 && leftMaster.length === 0, '전용 레시피·재료·마스터 정리 완료')

  console.log('\n=== errors:', errs.length, '==='); errs.forEach((e) => console.log(' -', e))
  console.log(`\n=== 재료링크 E2E: ${fail === 0 && errs.length === 0 ? 'ALL PASS' : `${fail} FAIL / ${errs.length} err`} ===`)
  await b.close()
  process.exit(fail === 0 && errs.length === 0 ? 0 : 1)
})().catch((e) => { console.error(e); process.exit(1) })
