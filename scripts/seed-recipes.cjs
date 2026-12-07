// 런칭 레시피 적재 — admin_save_recipe RPC로 전량 비공개 적재(검토 게이트) [content-plan]
// 사용: node scripts/seed-recipes.cjs [--wipe-seed]  (--wipe-seed: 구 테스트 시드 삭제, 위스키 작성분 보존)
const fs = require('fs')
const path = require('path')
const { createClient } = require('@supabase/supabase-js')

const env = fs.readFileSync(path.join(__dirname, '..', '.env.local'), 'utf8')
const URL = (env.match(/VITE_SUPABASE_URL=(.+)/) || [])[1]?.trim()
const ANON = (env.match(/VITE_SUPABASE_ANON_KEY=(.+)/) || [])[1]?.trim()
const ADMIN_EMAIL = process.env.SEED_ADMIN ?? 'admin@aibap.test'
const ADMIN_PW = process.env.SEED_PW ?? require('../qa/creds.cjs').pw
// 구 테스트 시드 slug(0002) — 위스키 작성분은 여기 없으므로 보존됨
const OLD_SEED_SLUGS = ['rice-porridge-10x', 'pumpkin-puree', 'broccoli-rice-early', 'beef-zucchini-mid', 'egg-tofu-mid', 'white-fish-mid', 'chicken-veg-late', 'shrimp-porridge-late', 'sweet-potato-late', 'bibim-rice-complete', 'cream-pasta-complete', 'tofu-steak-complete', 'kimbap-mini-toddler', 'curry-rice-toddler', 'walnut-muffin-toddler']

;(async () => {
  const sb = createClient(URL, ANON)
  const { error: loginErr } = await sb.auth.signInWithPassword({ email: ADMIN_EMAIL, password: ADMIN_PW })
  if (loginErr) { console.error('로그인 실패:', loginErr.message); process.exit(1) }

  // 카테고리 id 해석
  const { data: cats } = await sb.from('categories').select('id,parent_id,name')
  const rootId = (name) => cats.find((c) => !c.parent_id && c.name === name)?.id
  const subId = (rootName, name) => {
    const r = rootId(rootName)
    return cats.find((c) => c.parent_id === r && c.name === name)?.id
  }

  if (process.argv.includes('--wipe-seed')) {
    for (const slug of OLD_SEED_SLUGS) {
      const { data } = await sb.from('recipes').select('id').eq('slug', slug).maybeSingle()
      if (data) { await sb.from('recipes').delete().eq('id', data.id); console.log('삭제:', slug) }
    }
  }

  // 기존 상태 맵 — 업서트 시 공개상태·썸네일·영양 보존 [7/18 사고: 전량 재적재가 공개 80종을 비공개+썸네일 소실시킴]
  const { data: existing } = await sb.from('recipes').select('id,slug,is_published,thumbnail_url,nutrition')
  const bySlug = new Map((existing ?? []).map((r) => [r.slug, r]))

  // 기본은 --file <이름> 필수 — 무심코 전량 업서트 방지. 전체는 --all-files 명시
  const fileArgIdx = process.argv.indexOf('--file')
  const onlyFile = fileArgIdx > -1 ? process.argv[fileArgIdx + 1] : null
  if (!onlyFile && !process.argv.includes('--all-files')) {
    console.error('사용: seed-recipes.cjs --file <seed파일명> | --all-files [--wipe-seed]\n(전량 업서트는 --all-files 명시 필요)')
    process.exit(1)
  }

  const seedDir = path.join(__dirname, '..', 'seed')
  let ok = 0, fail = 0
  for (const file of fs.readdirSync(seedDir).filter((f) => f.endsWith('.json') && (!onlyFile || f === onlyFile))) {
    const list = JSON.parse(fs.readFileSync(path.join(seedDir, file), 'utf8'))
    for (const r of list) {
      const categoryId = rootId(r.category) ?? ''
      const mainId = r.mainIngredient ? (subId(r.category, r.mainIngredient) ?? '') : ''
      if (r.mainIngredient && !mainId) console.log(`  [주의] ${r.slug}: 2차 '${r.mainIngredient}' 미등록 — 비워둠(어드민에서 지정)`)
      const ex = bySlug.get(r.slug)
      const payload = {
        id: ex?.id ?? null, slug: r.slug, title: r.title, thumbnail_url: ex?.thumbnail_url ?? '',
        month_stage: r.monthStage, category_id: categoryId, main_ingredient_id: mainId,
        servings: r.servings ?? '', cook_minutes: r.cookMinutes != null ? String(r.cookMinutes) : '',
        difficulty: r.difficulty != null ? String(r.difficulty) : '1', summary: r.summary ?? '',
        nutrition: ex?.nutrition ?? {}, allergen_flags: r.allergens ?? [],
        is_published: ex?.is_published ?? false, // 신규만 비공개(검토 게이트) — 기존 상태 보존
        ingredients: (r.ingredients ?? []).map((i) => ({ name: i.name, amount: i.amount ?? '', coupang_url: '' })),
        steps: (r.steps ?? []).map((s) => ({ body: s, image_url: '' })),
      }
      const { error } = await sb.rpc('admin_save_recipe', { p: payload })
      if (error) { console.log(`  [실패] ${r.slug}: ${error.message}`); fail++ }
      else ok++
    }
  }
  console.log(`\n적재 완료: ${ok}종 성공 · ${fail}종 실패 (전량 비공개 — 어드민에서 검토 후 공개)`)
  process.exit(fail > 0 ? 1 : 0)
})()
