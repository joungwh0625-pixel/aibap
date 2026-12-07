// AI 대표이미지 생성 v2 — 나노바나나(gemini-3.1-flash-image) + 비전 적대 QC (7/17 위스키 GH: 죽 아닌데 죽으로 나옴)
// v2: 프롬프트에 카테고리·조리스텝 전체 주입(형태는 조리법이 결정) + 생성 직후 비전 QC→불일치 자동 재생성(최대 2회)
// 사용: GEMINI_API_KEY 필요. node scripts/gen-thumbs.cjs <slug...> | --all(썸네일 없는 전체) | --qc(기존 이미지 전수 검사만)
//   --prompts [slug...|없으면 썸네일 없는 전체] : API 안 태우고 복붙용 프롬프트만 추출(qa/prompts.md) — Gemini 앱 수동 생성용(구독 0원)
//   --ingest <폴더> : 폴더의 <slug>.png|jpg|webp를 QC(1.5원/장)→통과분만 업로드·DB 연결. 반려는 사유 출력(--force로 강제 업로드)
const fs = require('fs')
const path = require('path')
const { createClient } = require('@supabase/supabase-js')

const KEY = process.env.GEMINI_API_KEY
if (!KEY) { console.error('GEMINI_API_KEY 없음'); process.exit(1) }
// 기본=lite(40원, 7/17 티어비교: 형태·스타일 유지 확인). 고품질 필요 시 GEN_MODEL=gemini-3.1-flash-image
const GEN_MODEL = process.env.GEN_MODEL ?? 'gemini-3.1-flash-lite-image'
const QC_MODEL = 'gemini-flash-latest'
// 실측 단가(KRW/호출) — 구글 청구서가 정본 [0021]: 3.1-flash 135(7/18)·lite 58(7/18 청구 347÷6장, 달러 과금 환산이라 소수)·QC ~50(관찰). 2.5만 추정치
const RATE = { 'gemini-3.1-flash-image': 135, 'gemini-3.1-flash-lite-image': 58, 'gemini-2.5-flash-image': 85, [QC_MODEL]: 50 } // 외부(Antigravity) 루트가 기본, API는 폴백
const usage = new Map() // `${kind}|${model}` → calls
const track = (kind, model) => usage.set(`${kind}|${model}`, (usage.get(`${kind}|${model}`) ?? 0) + 1)
async function flushUsage(sb) {
  for (const [k, calls] of usage) {
    const [kind, model] = k.split('|')
    const { error } = await sb.rpc('admin_log_api_usage', { p_kind: kind, p_model: model, p_calls: calls, p_cost: calls * (RATE[model] ?? 0) })
    if (error) console.error('[사용량 기록 실패]', k, error.message)
  }
  if (usage.size) console.log('사용량 기록:', [...usage.entries()].map(([k, n]) => `${k}×${n}`).join(' · '))
}
const env = fs.readFileSync(path.join(__dirname, '..', '.env.local'), 'utf8')
const SB_URL = env.match(/VITE_SUPABASE_URL=(.+)/)[1].trim()
const ANON = env.match(/VITE_SUPABASE_ANON_KEY=(.+)/)[1].trim()
const ADMIN = { email: process.env.SEED_ADMIN ?? 'admin@aibap.test', password: process.env.SEED_PW ?? require('../qa/creds.cjs').pw }
const OUT = path.join(__dirname, '..', 'qa', 'shots-thumbs'); fs.mkdirSync(OUT, { recursive: true })

// 월령 안전 크기(형태가 아닌 "조각 크기" 지침 — 형태는 조리스텝이 결정)
const STAGE_SIZE = {
  early: 'completely smooth and thin — this stage eats silky purees only',
  mid: 'very finely minced, soft',
  late: 'small tender pieces a baby can gum',
  complete: 'small bite-sized pieces for a toddler',
  toddler: 'small safe pieces for a toddler',
}
// 카테고리 → 형태 계열(조리스텝과 함께 형태를 고정)
const CAT_FORM = {
  '미음': 'a Korean rice porridge (juk)',
  '큐브': 'frozen baby-food cubes — small uniform cubes in or beside a silicone freezing tray, or a cube placed on top of plain porridge (topping-style baby food)',
  '죽·진밥': 'a Korean porridge (juk) or soft-cooked rice dish — follow the steps for thickness',
  '진밥': 'a soft-cooked rice dish',
  '밥': 'a rice dish',
  '국·탕': 'a clear Korean soup (guk) in a bowl with visible broth',
  '반찬': 'a Korean side dish (banchan) — NOT a porridge, NOT mixed into rice',
  '간식': 'a baby snack — NOT a porridge unless the steps say so',
  '특식': 'a special dish — follow the cooking steps for its exact form',
}
// slug별 형태 힌트(QC로도 못 잡는 케이스 수동 교정 — 최우선 적용)
const SHAPE_HINTS = {
  'banana-pancake-fingers': 'soft banana pancake cut into finger-length strips for baby-led weaning, strips stacked in the bowl',
  'grape-yogurt-cup': 'plain white yogurt topped with PEELED green grapes cut lengthwise into quarters — small pale translucent wedge pieces without skin, NO whole grapes (choking safety)',
  'zucchini-soft-namul': 'Korean zucchini namul side dish — thin soft half-moon slices of cooked zucchini only, lightly glossy, NO rice and NO porridge in the bowl',
  'recipe-mrne1wtg': 'baked chicken-and-cheese sticks — golden finger-shaped sticks stacked in the bowl, soft texture for toddlers',
  'steamed-sweet-potato-sticks': 'steamed sweet potato cut into soft finger-length sticks, stacked in the bowl',
  'spinach-namul': 'blanched spinach chopped into short small pieces (Korean namul), lightly dressed with sesame',
}

const genPrompt = (r) => {
  const hasRice = r.ings.some((i) => /쌀|밥|누룽지/.test(i))
  return `Professional overhead food photography for a Korean baby-food recipe app.
Dish: "${r.title}" — ${SHAPE_HINTS[r.slug] ?? CAT_FORM[r.cat] ?? 'follow the cooking steps for its exact form'}.
Made ONLY with these ingredients: ${r.ings.join(', ')}.${hasRice ? '' : ' There is NO rice and NO porridge base in this dish — do not add any.'}
Cooking steps that define the final appearance:
${r.steps.map((s, i) => `${i + 1}. ${s}`).join('\n')}
Texture/size guide for this age stage: ${STAGE_SIZE[r.month_stage] ?? STAGE_SIZE.complete}.
Served in a small mint-pastel ceramic baby bowl sitting on a warm cream linen cloth, a tiny beige silicone baby spoon beside the bowl.
Soft natural window light from the left, gentle shadows, minimalist clean styling, realistic, appetizing, high resolution.
Strict top-down 90 degree camera angle, square composition, the bowl centered.
No text, no watermark, no hands, no people, no metal chopsticks, no adult tableware.`
}

async function callGemini(model, parts, config) {
  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${KEY}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ contents: [{ parts }], ...(config ? { generationConfig: config } : {}) }),
  })
  if (!res.ok) throw new Error(`API ${res.status}: ${(await res.text()).slice(0, 200)}`)
  return res.json()
}

async function generate(r) {
  const j = await callGemini(GEN_MODEL, [{ text: genPrompt(r) }], { imageConfig: { aspectRatio: '1:1' } })
  track('image-gen', GEN_MODEL)
  const part = j.candidates?.[0]?.content?.parts?.find((p) => p.inlineData)
  if (!part) throw new Error('이미지 파트 없음')
  return Buffer.from(part.inlineData.data, 'base64')
}

// 적대 QC — 이미지를 레시피(카테고리·재료·조리스텝)와 대조. 스타일은 감점 안 함(형태·재료·안전만)
async function verify(r, buf, mime = 'image/png') {
  track('image-qc', QC_MODEL)
  const j = await callGemini(QC_MODEL, [
    { inlineData: { mimeType: mime, data: buf.toString('base64') } },
    { text: `너는 영유아식 레시피 앱의 이미지 QA 검수자다. 아래 레시피와 사진이 일치하는지 엄격히 판정하라.
레시피: "${r.title}" (분류: ${r.cat ?? '?'} / 월령: ${r.month_stage})
재료(이것만 사용): ${r.ings.join(', ')}
조리 순서: ${r.steps.join(' → ')}

판정 기준(이것만 — 스타일·색감·그릇은 판정하지 마라):
1) 음식 형태가 조리 순서의 결과물과 일치하는가 (무침/볶음/부침/스틱/볼/찜을 죽·밥으로 그리면 불합격)
2) 재료에 없는 것이 주요하게 보이면 불합격 — 특히 재료에 쌀·밥이 없는데 죽/밥이 보이는 경우
3) 질식 위험 형태(통포도·통견과·통방울토마토)가 보이면 불합격
4) 아기용 음식으로 보이는가

JSON만 출력: {"ok": true|false, "issues": ["짧은 한국어 문제점"...]}` },
  ])
  const txt = j.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('') ?? ''
  const m = txt.match(/\{[\s\S]*\}/)
  if (!m) return { ok: false, issues: ['QC 응답 파싱 실패'] }
  try { return JSON.parse(m[0]) } catch { return { ok: false, issues: ['QC JSON 파싱 실패'] } }
}

async function fetchRecipes(sb, opts) {
  let q = sb.from('recipes').select('id,slug,title,month_stage,category_id,thumbnail_url,recipe_ingredients(name,sort),recipe_steps(step_no,body)')
  if (opts.all) q = q.or('thumbnail_url.is.null,thumbnail_url.eq.')
  else if (opts.qc) q = q.not('thumbnail_url', 'is', null).neq('thumbnail_url', '')
  else q = q.in('slug', opts.slugs)
  const { data, error } = await q
  if (error) { console.error(error.message); process.exit(1) }
  const { data: cats } = await sb.from('categories').select('id,name')
  const catName = new Map((cats ?? []).map((c) => [c.id, c.name]))
  return (data ?? []).map((r) => ({
    ...r, cat: catName.get(r.category_id),
    ings: (r.recipe_ingredients ?? []).sort((a, b) => a.sort - b.sort).map((i) => i.name),
    steps: (r.recipe_steps ?? []).sort((a, b) => a.step_no - b.step_no).map((s) => s.body),
  }))
}

async function upload(sb, r, buf) {
  const key = `recipes/${r.id}/ai-${Date.now().toString(36)}.png` // 유니크 경로 — storage upsert RLS 이슈 회피 + CDN 캐시 무효화
  const { error: upErr } = await sb.storage.from('images').upload(key, buf, { contentType: 'image/png' })
  if (upErr) throw new Error('업로드: ' + upErr.message)
  const url = `${SB_URL}/storage/v1/object/public/images/${key}`
  const { error: dbErr } = await sb.from('recipes').update({ thumbnail_url: url }).eq('id', r.id)
  if (dbErr) throw new Error('DB: ' + dbErr.message)
}

;(async () => {
  const rawArgs = process.argv.slice(2)
  const ingestDir = rawArgs.includes('--ingest') ? rawArgs[rawArgs.indexOf('--ingest') + 1] : null
  const args = rawArgs.filter((a, i) => !a.startsWith('--') && rawArgs[i - 1] !== '--ingest')
  const mode = { all: process.argv.includes('--all'), qc: process.argv.includes('--qc'), prompts: process.argv.includes('--prompts'), slugs: args }
  if (!mode.all && !mode.qc && !mode.prompts && !ingestDir && !args.length) { console.error('사용: gen-thumbs.cjs <slug...> | --all | --qc | --prompts | --ingest <폴더>'); process.exit(1) }
  const sb = createClient(SB_URL, ANON)
  const { error: le } = await sb.auth.signInWithPassword(ADMIN)
  if (le) { console.error('로그인 실패:', le.message); process.exit(1) }

  // ── --prompts: 수동 생성용 프롬프트 추출(API 0원) — Gemini 앱에 복붙, 결과는 --ingest로 ──
  if (mode.prompts) {
    const rs = await fetchRecipes(sb, args.length ? { slugs: args } : { all: true })
    const inbox = path.join(__dirname, '..', 'qa', 'ingest-inbox')
    fs.mkdirSync(inbox, { recursive: true })
    const md = rs.map((r) => `## ${r.slug} — ${r.title}\n\n\`\`\`\n${genPrompt(r)}\n\`\`\``).join('\n\n')
    const out = path.join(__dirname, '..', 'qa', 'prompts.md')
    fs.writeFileSync(out, `# 이미지 생성 작업 지시서 (${rs.length}건 · ${new Date().toISOString().slice(0, 10)})

**에이전트 지시**: 아래 각 섹션의 프롬프트로 이미지를 1장씩 생성해 \`qa/ingest-inbox/\`에 저장하라.
- 파일명은 반드시 섹션 제목의 slug 그대로: \`<slug>.png\` (예: \`beef-rice-porridge.png\`)
- 정사각형(1:1), 사진 위 텍스트·워터마크 금지, 프롬프트 문구를 수정하지 말 것
- 전부 저장하면 완료 보고만. 업로드·검수는 별도 파이프라인이 한다.

**사람(위스키) 다음 단계**: ① **별도 대화의 Antigravity 에이전트**에게 qa/qc-prompts.md로 적대 QC 지시 ② \`node scripts/gen-thumbs.cjs --ingest qa/ingest-inbox\` → 판정 통과분 자동 업로드.

${md}
`, 'utf8')
    // 적대 QC 지시서 — 생성과 "별도 에이전트"가 수행(자기 채점 금지), 판정은 qc-report.json [7/18 위스키: QC도 Antigravity로(50원/건 절감)]
    const qcMd = rs.map((r) => `## ${r.slug} — ${r.title}\n- 분류: ${r.cat ?? '?'} / 월령: ${r.month_stage}\n- 재료(이것만): ${r.ings.join(', ')}\n- 조리 순서: ${r.steps.join(' → ')}`).join('\n\n')
    fs.writeFileSync(path.join(__dirname, '..', 'qa', 'qc-prompts.md'), `# 이미지 적대 QC 지시서 (${rs.length}건)

**중요: 너는 이미지를 생성한 에이전트가 아니다. 별도 검수자로서 엄격하게 반려를 찾아라.**

qa/ingest-inbox/의 각 \`<slug>.png\`를 아래 해당 레시피 정보와 대조해 판정하고,
결과를 \`qa/ingest-inbox/qc-report.json\` 한 파일로 작성하라. 형식:
\`{ "<slug>": { "ok": true|false, "issues": ["짧은 한국어 문제점"] } }\`

판정 기준(이것만 — 스타일·색감·그릇은 판정하지 마라):
1) 음식 형태가 조리 순서의 결과물과 일치 (무침/볶음/스틱/큐브를 죽·밥으로 그리면 불합격. 큐브 레시피는 큐브 틀/큐브 형태가 보여야 함)
2) 재료에 없는 것이 주요하게 보이면 불합격 — 특히 재료에 쌀·밥이 없는데 죽/밥이 보이는 경우
3) 질식 위험 형태(통포도·통견과·통방울토마토) 불합격
4) 아기용 음식으로 보일 것. 텍스트·워터마크·손·사람 불합격

${qcMd}
`, 'utf8')
    console.log(`작업 지시서 ${rs.length}건 → qa/prompts.md · QC 지시서 → qa/qc-prompts.md · 수신함 → qa/ingest-inbox/`)
    process.exit(0)
  }

  // ── --ingest: 수동 생성분 QC→업로드. qc-report.json 있으면 외부(Antigravity 별도 에이전트) 판정 사용(0원) ──
  if (ingestDir) {
    const files = fs.readdirSync(ingestDir).filter((f) => /\.(png|jpe?g|webp)$/i.test(f))
    if (!files.length) { console.error('폴더에 이미지 없음:', ingestDir); process.exit(1) }
    let report = null
    const reportPath = path.join(ingestDir, 'qc-report.json')
    if (fs.existsSync(reportPath)) {
      try { report = JSON.parse(fs.readFileSync(reportPath, 'utf8')); console.log('외부 QC 판정 사용(qc-report.json — API 0원)') }
      catch { console.error('qc-report.json 파싱 실패 — API QC로 폴백') }
    }
    const slugs = files.map((f) => f.replace(/\.(png|jpe?g|webp)$/i, ''))
    const rs = await fetchRecipes(sb, { slugs })
    const bySlug = new Map(rs.map((r) => [r.slug, r]))
    let ok = 0, rej = 0, skip = 0
    for (const f of files) {
      const slug = f.replace(/\.(png|jpe?g|webp)$/i, '')
      const r = bySlug.get(slug)
      if (!r) { console.log(`SKIP ${f}: slug '${slug}' 레시피 없음`); skip++; continue }
      const buf = fs.readFileSync(path.join(ingestDir, f))
      const mime = /\.webp$/i.test(f) ? 'image/webp' : /\.jpe?g$/i.test(f) ? 'image/jpeg' : 'image/png'
      // 외부 판정 우선 — 판정 누락 slug만 API QC 폴백
      const v = report?.[slug] && typeof report[slug].ok === 'boolean' ? report[slug] : await verify(r, buf, mime)
      if (!v.ok && !process.argv.includes('--force')) {
        console.log(`REJ  ${slug}: ${(v.issues ?? []).join(' / ')}`); rej++; continue
      }
      fs.writeFileSync(path.join(OUT, `${slug}.png`), buf)
      await upload(sb, r, buf)
      console.log(`OK   ${slug}${v.ok ? '' : ' (--force 강제)'}`); ok++
    }
    console.log(`\n인제스트: ${ok}업로드 · ${rej}반려 · ${skip}스킵`)
    await flushUsage(sb)
    process.exit(rej ? 1 : 0)
  }

  const recipes = await fetchRecipes(sb, mode)

  // ── --qc: 기존 이미지 전수 적대 검사(생성 없음) ──
  if (mode.qc) {
    const fails = []
    for (const r of recipes) {
      const local = path.join(OUT, `${r.slug}.png`)
      let buf
      if (fs.existsSync(local)) buf = fs.readFileSync(local)
      else {
        const res = await fetch(r.thumbnail_url)
        if (!res.ok) { console.log(`SKIP ${r.slug}: 이미지 다운로드 ${res.status}`); continue }
        buf = Buffer.from(await res.arrayBuffer())
      }
      try {
        const v = await verify(r, buf)
        if (!v.ok) { fails.push({ slug: r.slug, issues: v.issues }); console.log(`FAIL ${r.slug}: ${(v.issues ?? []).join(' / ')}`) }
        else console.log(`PASS ${r.slug}`)
      } catch (e) { console.log(`ERR  ${r.slug}: ${e.message}`); fails.push({ slug: r.slug, issues: ['QC 호출 실패'] }) }
    }
    console.log(`\nQC 완료: ${recipes.length - fails.length}/${recipes.length} 통과`)
    if (fails.length) console.log('재생성 대상:', fails.map((f) => f.slug).join(' '))
    await flushUsage(sb)
    process.exit(0)
  }

  // ── 생성: 생성→QC→불합격 시 문제점 반영 재생성(최대 2회)→그래도 실패면 사람 검토로 ──
  let ok = 0, warn = 0, fail = 0
  for (const r of recipes) {
    try {
      let buf, verdict
      for (let attempt = 1; attempt <= 2; attempt++) {
        buf = await generate(attempt === 1 ? r : { ...r, title: r.title, steps: [...r.steps, `(이전 시도 문제점 교정: ${verdict.issues.join(', ')})`] })
        verdict = process.argv.includes('--no-qc') ? { ok: true, issues: [] } : await verify(r, buf) // --no-qc: 외부/사람 검수 전제 [7/19 단가 실측]
        if (verdict.ok) break
        console.log(`  [QC반려 ${attempt}/2] ${r.slug}: ${(verdict.issues ?? []).join(' / ')}`)
      }
      fs.writeFileSync(path.join(OUT, `${r.slug}.png`), buf)
      await upload(sb, r, buf)
      if (verdict.ok) { console.log(`OK  ${r.slug}`); ok++ }
      else { console.log(`WARN ${r.slug}: QC 2회 반려 — 업로드는 했으나 사람 확인 필요`); warn++ }
    } catch (e) { console.log(`ERR ${r.slug}: ${e.message}`); fail++ }
  }
  console.log(`\n완료: ${ok}통과 · ${warn}사람확인 · ${fail}실패 (로컬: qa/shots-thumbs/)`)
  await flushUsage(sb)
  process.exit(fail ? 1 : 0)
})()
