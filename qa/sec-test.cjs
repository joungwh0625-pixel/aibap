// 아이밥 R1 G1 보안 음성테스트 — 실 Supabase RLS 검증(anon vs service_role)
// 실행: SB_SR=<service_role> node qa/sec-test.cjs  (URL·anon은 .env.local에서 로드)
// ⚠️ service_role는 env로만. 이 파일엔 시크릿 하드코딩 없음.
const { createClient } = require('@supabase/supabase-js')
const fs = require('fs')

const env = {}
for (const line of fs.readFileSync(__dirname + '/../.env.local', 'utf8').split('\n')) {
  const m = line.match(/^(\w+)=(.*)$/); if (m) env[m[1]] = m[2].trim()
}
const URL = env.VITE_SUPABASE_URL, ANON = env.VITE_SUPABASE_ANON_KEY, SR = process.env.SB_SR
if (!URL || !ANON || !SR) { console.error('URL/ANON/.env.local 또는 SB_SR 누락'); process.exit(1) }

let pass = 0, fail = 0
const check = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (c) pass++; else fail++ }

;(async () => {
  const anon = createClient(URL, ANON, { auth: { persistSession: false } })
  const svc = createClient(URL, SR, { auth: { persistSession: false } })

  // 1. anon = 공개 레시피만 (RLS recipes_read_published + is_admin 재귀 없음)
  // 개수는 데이터 독립 상대 단언: anon 가시 = 공개 전량, service = 전체(공개+비공개)
  const { data: pub, error: e1 } = await anon.from('recipes').select('slug,is_published')
  check(!e1 && pub && pub.length > 0 && pub.every(r => r.is_published), `anon 공개만 조회 · 재귀에러 없음: ${e1 ? e1.message : pub && pub.length}`)

  // 2. anon = 미공개 레시피 직접 접근 차단
  const { data: unp } = await anon.from('recipes').select('slug').eq('slug', 'broccoli-rice-early')
  check(unp && unp.length === 0, 'anon 미공개 레시피(broccoli) 차단')
  const { data: all } = await svc.from('recipes').select('slug,is_published')
  const svcPub = (all ?? []).filter(r => r.is_published).length
  check(all && all.length > pub.length && svcPub === pub.length, `service_role 전체>anon · 공개수 일치(anon ${pub && pub.length}/전체 ${all && all.length})`)

  // 3. 자식 테이블 RLS — 미공개 레시피 재료 차단 / 공개는 허용 (C3 EXISTS published)
  const { data: unpRec } = await svc.from('recipes').select('id').eq('is_published', false).limit(1).single()
  const { data: unpIng } = await anon.from('recipe_ingredients').select('id').eq('recipe_id', unpRec.id)
  check(unpIng && unpIng.length === 0, 'anon 미공개 레시피 재료 차단(자식 RLS)')
  const { data: pubRec } = await svc.from('recipes').select('id').eq('slug', 'beef-zucchini-mid').single()
  const { data: pubIng } = await anon.from('recipe_ingredients').select('id').eq('recipe_id', pubRec.id)
  check(pubIng && pubIng.length > 0, 'anon 공개 레시피 재료 조회 가능')

  // 4. 가입 → 프로필 자동생성 → role 자가승격 차단 (C1 컬럼권한)
  const email = `sec_${Date.now()}@gmail.com`
  const { data: su, error: se } = await anon.auth.signUp({ email, password: 'test123456' })
  check(!se, `가입: ${se ? se.message : 'ok'}`)
  const uid = su && su.user && su.user.id
  const authed = createClient(URL, ANON, { auth: { persistSession: false } })
  const { error: sie } = await authed.auth.signInWithPassword({ email, password: 'test123456' })
  if (sie) { check(false, `로그인 실패(이메일 확인 설정?): ${sie.message}`) }
  else {
    const { data: prof } = await authed.from('profiles').select('id,role').eq('id', uid).single()
    check(prof && prof.role === 'user', `프로필 자동생성 + role=user`)
    await authed.from('profiles').update({ role: 'admin' }).eq('id', uid)
    const { data: prof2 } = await svc.from('profiles').select('role').eq('id', uid).single()
    check(prof2 && prof2.role === 'user', `role 자가승격 차단(여전히 user): ${prof2 && prof2.role}`)

    // 7. 스크랩 owner 격리 — 새 익명 클라이언트로(anon은 signUp으로 로그인된 상태라 부적합)
    await authed.from('scraps').insert({ user_id: uid, recipe_id: pubRec.id })
    const anonFresh = createClient(URL, ANON, { auth: { persistSession: false } })
    const { data: anonScraps } = await anonFresh.from('scraps').select('id')
    check(anonScraps && anonScraps.length === 0, 'anon은 타인 스크랩 조회 불가(owner RLS)')

    // 미래 생년월일 트리거(C9)
    const { error: fbErr } = await authed.from('children').insert({ user_id: uid, birth_date: '2099-01-01', allergies: [] })
    check(!!fbErr, `미래 생년월일 삽입 차단: ${fbErr ? fbErr.code : '허용됨(문제)'}`)
  }

  // 5. anon 레시피 삽입 차단 (admin-only write)
  const { error: insErr } = await anon.from('recipes').insert({ slug: 'hack-' + Date.now(), title: 'x', month_stage: 'early' })
  check(!!insErr, `anon 레시피 삽입 차단: ${insErr ? insErr.code : '허용됨(문제!)'}`)

  // 6. 조회수 RPC(C2) — anon 호출 시 +1
  const before = (await svc.from('recipes').select('view_count').eq('slug', 'beef-zucchini-mid').single()).data.view_count
  await anon.rpc('increment_recipe_view', { p_recipe_id: pubRec.id })
  const after = (await svc.from('recipes').select('view_count').eq('slug', 'beef-zucchini-mid').single()).data.view_count
  check(after === before + 1, `조회수 RPC +1: ${before}→${after}`)

  console.log(`\n=== 보안 결과: ${fail === 0 ? `ALL PASS (${pass}/${pass})` : `${fail} FAIL`} ===`)
  process.exit(fail ? 1 : 0)
})().catch(e => { console.error('FATAL', e.message); process.exit(1) })
