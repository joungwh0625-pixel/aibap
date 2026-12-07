// 런칭 레시피 안전 린트 — 스키마·안전규칙·알러지 플래그 휴리스틱 검증 [content-plan]
const fs = require('fs')
const path = require('path')

const SEED = path.join(__dirname, '..', 'seed')
const STAGES = ['early', 'mid', 'late', 'complete', 'toddler']
const CATS = ['미음', '큐브', '죽·진밥', '밥', '국·탕', '반찬', '간식', '특식'] // C안 재편 7/18
const ALLERGEN_KEYS = ['wheat', 'buckwheat', 'egg', 'milk', 'soy', 'peanut', 'nut', 'walnut', 'pinenut', 'fish', 'mackerel', 'crustacean', 'shrimp', 'crab', 'squid', 'shellfish', 'pork', 'chicken', 'beef', 'peach', 'tomato', 'sulfite']
// 재료명 → 기대 플래그(누락 검출 휴리스틱, 사람 확인용)
const HINTS = [
  [/달걀|계란|노른자|흰자/, 'egg'], [/밀가루|중력분|박력분|빵|파스타|국수|소면|카레|간장/, 'wheat'], [/두부|(?<!땅)콩|된장|간장/, 'soy'],
  [/치즈|요거트|우유|(?<!땅콩)버터|생크림/, 'milk'], [/새우/, 'shrimp'], [/게살|꽃게/, 'crab'], [/오징어/, 'squid'],
  [/바지락|조개|홍합|전복/, 'shellfish'], [/대구|가자미|조기|연어|생선|동태/, 'fish'], [/땅콩/, 'peanut'],
  [/돼지/, 'pork'], [/닭/, 'chicken'], [/소고기|쇠고기|우둔살?/, 'beef'], [/토마토/, 'tomato'], [/복숭아/, 'peach'], [/호두/, 'walnut'], [/잣(?!나무)/, 'pinenut'], [/고등어/, 'mackerel'],
]
// 12개월 미만(early/mid/late) 금지 재료
const BANNED_U12 = [/꿀/, /^소금$/, /^설탕$/, /생우유/]

let errors = 0, warns = 0
const err = (f, s, m) => { console.log(`  [ERR] ${f} ${s}: ${m}`); errors++ }
const warn = (f, s, m) => { console.log(`  [WARN] ${f} ${s}: ${m}`); warns++ }

const slugs = new Set()
let total = 0
for (const file of fs.readdirSync(SEED).filter((f) => f.endsWith('.json'))) {
  const list = JSON.parse(fs.readFileSync(path.join(SEED, file), 'utf8'))
  console.log(`\n== ${file}: ${list.length}종 ==`)
  total += list.length
  for (const r of list) {
    const tag = r.slug ?? r.title ?? '?'
    // 스키마
    for (const k of ['slug', 'title', 'monthStage', 'category', 'servings', 'summary']) if (!r[k]) err(file, tag, `${k} 누락`)
    if (!/^[a-z0-9-]{3,60}$/.test(r.slug ?? '')) err(file, tag, `slug 형식(${r.slug})`)
    if (slugs.has(r.slug)) err(file, tag, 'slug 중복'); slugs.add(r.slug)
    if (!STAGES.includes(r.monthStage)) err(file, tag, `monthStage(${r.monthStage})`)
    if (!CATS.includes(r.category)) err(file, tag, `category(${r.category})`)
    if (!Array.isArray(r.ingredients) || r.ingredients.length < 2) err(file, tag, '재료 2개 미만')
    if (!Array.isArray(r.steps) || r.steps.length < 3) err(file, tag, '스텝 3개 미만')
    if (!Array.isArray(r.allergens)) err(file, tag, 'allergens 배열 아님')
    for (const a of r.allergens ?? []) if (!ALLERGEN_KEYS.includes(a)) err(file, tag, `미등록 알러지 키(${a})`)
    // 재료 양 파서 호환
    for (const ing of r.ingredients ?? []) {
      if (!ing.name) { err(file, tag, '재료명 누락'); continue }
      if (ing.amount && !/^\d+(\.\d+)?\s*(g|ml)$/i.test(ing.amount) && !/^(\d+\/\d+|\d+(\.\d+)?)\s*(장|개|알|모|쪽)$/.test(ing.amount)) {
        warn(file, tag, `양 파싱 불가 '${ing.name}: ${ing.amount}' (영양계산 제외됨)`)
      }
    }
    // 안전: 12개월 미만 금지 재료
    if (['early', 'mid', 'late'].includes(r.monthStage)) {
      for (const ing of r.ingredients ?? []) {
        for (const b of BANNED_U12) if (b.test(ing.name)) err(file, tag, `12개월 미만 금지 재료(${ing.name})`)
      }
      if ((r.steps ?? []).some((s) => /꿀/.test(s))) err(file, tag, '스텝에 꿀 언급')
    }
    // 알러지 플래그 누락 휴리스틱
    const names = (r.ingredients ?? []).map((i) => i.name).join(' ')
    for (const [re, key] of HINTS) {
      if (re.test(names) && !(r.allergens ?? []).includes(key)) warn(file, tag, `플래그 누락 의심: 재료에 ${re} → '${key}' 없음`)
    }
    // 역방향: 플래그 있는데 재료에 근거 없음
    for (const a of r.allergens ?? []) {
      const hint = HINTS.find(([, k]) => k === a)
      if (hint && !hint[0].test(names)) warn(file, tag, `플래그 '${a}' 근거 재료 불명`)
    }
  }
}
// 로드맵 생성기 매핑 slug가 seed에 실재하는지 [G0 #12]
const mapSrc = fs.readFileSync(path.join(__dirname, '..', 'src', 'data', 'roadmapRecipeMap.ts'), 'utf8')
const mapped = [...mapSrc.matchAll(/:\s*'([a-z0-9-]+)'/g)].map((m) => m[1])
console.log(`\n== roadmapRecipeMap: ${mapped.length}개 slug ==`)
for (const s of mapped) if (!slugs.has(s)) err('roadmapRecipeMap.ts', s, 'seed에 없는 slug (생성기에서 조용히 제외됨)')

console.log(`\n총 ${total}종 · 오류 ${errors} · 경고 ${warns}`)
process.exit(errors > 0 ? 1 : 0)
