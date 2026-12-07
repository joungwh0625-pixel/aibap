// QA 픽스처 — E2E가 의존하는 구 시드(0002) 형질의 테스트 레시피를 생성/삭제
// 콘텐츠 초기화(7/17) 후 스위트 데이터 독립화. 사용: node qa/fixtures.cjs up|down
const fs = require('fs')
const { createClient } = require('@supabase/supabase-js')

const env = fs.readFileSync('.env.local', 'utf8')
const BASE_URL = (env.match(/VITE_SUPABASE_URL=(.+)/) || [])[1]?.trim()
const ANON = (env.match(/VITE_SUPABASE_ANON_KEY=(.+)/) || [])[1]?.trim()
const ADMIN = { email: process.env.SEED_ADMIN ?? 'admin@aibap.test', password: process.env.SEED_PW ?? require('./creds.cjs').pw }

// 0002 원본 형질 보존: 공개/비공개·알러지·쿠팡링크 혼재 (테스트 단언이 이 형질에 묶여 있음)
const FIXTURES = [
  { slug: 'broccoli-rice-early', title: '브로콜리 쌀미음', stage: 'early', cat: '미음', servings: '1회분', min: 20, dif: 1, sum: '브로콜리를 곱게 갈아 넣은 미음', allergens: [], pub: false,
    ings: [['브로콜리', '10g', ''], ['불린 쌀', '20g', 'https://www.coupang.com/vp/products/rice']],
    steps: ['브로콜리 꽃 부분만 데쳐 곱게 다진다.', '쌀미음에 섞어 한 번 더 끓인다.'] },
  { slug: 'beef-zucchini-mid', title: '소고기 애호박 이유식', stage: 'mid', cat: '죽·진밥', servings: '2회분', min: 30, dif: 2, sum: '중기 대표 소고기 애호박', allergens: ['beef'], pub: true,
    ings: [['다진 소고기', '30g', 'https://link.coupang.com/a/beef'], ['애호박', '20g', ''], ['불린 쌀', '40g', 'https://www.coupang.com/vp/products/rice']],
    steps: ['소고기를 삶아 곱게 다진다.', '애호박을 잘게 다져 함께 볶는다.', '불린 쌀과 물을 넣고 진밥으로 끓인다.'] },
  { slug: 'egg-tofu-mid', title: '계란 두부 무름', stage: 'mid', cat: '반찬', servings: '2회분', min: 25, dif: 2, sum: '단백질 가득 계란 두부', allergens: ['egg', 'soy'], pub: true,
    ings: [['계란 노른자', '1개', ''], ['두부', '30g', 'https://www.coupang.com/vp/products/tofu']],
    steps: ['두부를 데쳐 으깬다.', '노른자와 섞어 약불에 익힌다.'] },
  { slug: 'white-fish-mid', title: '대구살 채소죽', stage: 'mid', cat: '죽·진밥', servings: '2회분', min: 30, dif: 2, sum: '담백한 대구살 채소죽', allergens: ['fish'], pub: true,
    ings: [['대구살', '30g', ''], ['애호박', '15g', ''], ['불린 쌀', '40g', 'https://www.coupang.com/vp/products/rice']],
    steps: ['대구살을 삶아 가시를 제거하고 다진다.', '채소·쌀과 함께 죽으로 끓인다.'] },
  { slug: 'chicken-veg-late', title: '닭고기 채소 진밥', stage: 'late', cat: '죽·진밥', servings: '2회분', min: 35, dif: 2, sum: '후기 닭고기 채소 진밥', allergens: ['chicken'], pub: true,
    ings: [['닭안심', '40g', 'https://link.coupang.com/a/chicken'], ['당근', '15g', '']],
    steps: ['닭안심을 삶아 잘게 찢는다.', '당근을 다져 함께 진밥에 넣는다.'] },
  { slug: 'shrimp-porridge-late', title: '새우 애호박죽', stage: 'late', cat: '죽·진밥', servings: '2회분', min: 30, dif: 2, sum: '감칠맛 새우 애호박죽', allergens: ['shrimp'], pub: true,
    ings: [['새우살', '20g', ''], ['애호박', '15g', '']],
    steps: ['새우살을 손질해 다진다.', '애호박·쌀과 함께 죽으로 끓인다.'] },
  { slug: 'bibim-rice-complete', title: '아기 비빔밥', stage: 'complete', cat: '반찬', servings: '2회분', min: 30, dif: 2, sum: '완료기 채소 비빔밥', allergens: [], pub: true,
    ings: [['진밥', '100g', ''], ['시금치', '20g', 'https://www.coupang.com/vp/products/spinach']],
    steps: ['채소를 데쳐 잘게 썬다.', '진밥 위에 채소를 올린다.', '참기름 한 방울 넣고 섞는다.'] },
]

;(async () => {
  const mode = process.argv[2]
  if (!['up', 'down'].includes(mode)) { console.error('사용: node qa/fixtures.cjs up|down'); process.exit(1) }
  const sb = createClient(BASE_URL, ANON)
  const { error: le } = await sb.auth.signInWithPassword(ADMIN)
  if (le) { console.error('로그인 실패:', le.message); process.exit(1) }

  if (mode === 'down') {
    for (const f of FIXTURES) {
      const { data } = await sb.from('recipes').select('id').eq('slug', f.slug).maybeSingle()
      if (data) await sb.from('recipes').delete().eq('id', data.id)
    }
    console.log('픽스처 삭제 완료:', FIXTURES.length)
    process.exit(0)
  }

  const { data: cats } = await sb.from('categories').select('id,parent_id,name')
  const rootId = (name) => cats.find((c) => !c.parent_id && c.name === name)?.id
  const { data: existing } = await sb.from('recipes').select('id,slug').in('slug', FIXTURES.map((f) => f.slug))
  const idBySlug = new Map((existing ?? []).map((r) => [r.slug, r.id]))
  let ok = 0
  for (const f of FIXTURES) {
    const { error } = await sb.rpc('admin_save_recipe', { p: {
      id: idBySlug.get(f.slug) ?? null, slug: f.slug, title: f.title, thumbnail_url: '',
      month_stage: f.stage, category_id: rootId(f.cat) ?? '', main_ingredient_id: '',
      servings: f.servings, cook_minutes: String(f.min), difficulty: String(f.dif), summary: f.sum,
      nutrition: {}, allergen_flags: f.allergens, is_published: f.pub,
      ingredients: f.ings.map(([name, amount, coupang_url]) => ({ name, amount, coupang_url })),
      steps: f.steps.map((body) => ({ body, image_url: '' })),
    } })
    if (error) console.log(`  [실패] ${f.slug}: ${error.message}`)
    else ok++
  }
  console.log(`픽스처 생성: ${ok}/${FIXTURES.length}`)
  process.exit(ok === FIXTURES.length ? 0 : 1)
})()
