// 어드민 AI 썸네일 생성 — Vercel Function [GH 7/19: 신규 레시피 등록 시 레시피를 읽고 썸네일 생성]
// 인증: 어드민 JWT(RLS로 업로드·업데이트 권한 자연 검증). 생성: Gemini lite(실측 58원/장, 0021 사용량 로그).
// 프롬프트 = scripts/gen-thumbs.cjs 이식(카테고리 형태 + 조리 스텝 주입 — 제목만 쓰면 죽化).
import { createClient } from '@supabase/supabase-js'

const GEMINI_KEY = process.env.GEMINI_API_KEY
const SB_URL = process.env.VITE_SUPABASE_URL || 'https://urftiszbkmvocxwutmdx.supabase.co'
const SB_ANON = process.env.VITE_SUPABASE_ANON_KEY
const GEN_MODEL = 'gemini-3.1-flash-lite-image'
const DAILY_CAP = 30 // 하루 생성 상한(장). 58원/장 → 최악 1,740원/일. 연타·오작동 비용 폭주 방어
const kstToday = () => new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 10)

const STAGE_SIZE: Record<string, string> = {
  early: 'completely smooth and thin — this stage eats silky purees only',
  mid: 'very finely minced, soft',
  late: 'small tender pieces a baby can gum',
  complete: 'small bite-sized pieces for a toddler',
  toddler: 'small safe pieces for a toddler',
}
const CAT_FORM: Record<string, string> = {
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

const genPrompt = (r: { title: string; cat?: string; month_stage: string; ings: string[]; steps: string[] }) => {
  const hasRice = r.ings.some((i) => /쌀|밥|누룽지/.test(i))
  return `Professional overhead food photography for a Korean baby-food recipe app.
Dish: "${r.title}" — ${CAT_FORM[r.cat ?? ''] ?? 'follow the cooking steps for its exact form'}.
Made ONLY with these ingredients: ${r.ings.join(', ')}.${hasRice ? '' : ' There is NO rice and NO porridge base in this dish — do not add any.'}
Cooking steps that define the final appearance:
${r.steps.map((s, i) => `${i + 1}. ${s}`).join('\n')}
Texture/size guide for this age stage: ${STAGE_SIZE[r.month_stage] ?? STAGE_SIZE.complete}.
Served in a small mint-pastel ceramic baby bowl sitting on a warm cream linen cloth, a tiny beige silicone baby spoon beside the bowl.
Soft natural window light from the left, gentle shadows, minimalist clean styling, realistic, appetizing, high resolution.
Strict top-down 90 degree camera angle, square composition, the bowl centered.
No text, no watermark, no hands, no people, no metal chopsticks, no adult tableware.`
}

export default async function handler(req: any, res: any) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' })
  // 런타임 env는 Vercel 대시보드에서만 온다(.env.production은 빌드 전용) — 미설정 시 어느 키인지 명시
  if (!GEMINI_KEY) return res.status(500).json({ error: 'GEMINI_API_KEY 미설정 — Vercel 프로젝트 환경변수에 추가해 주세요' })
  if (!SB_ANON) return res.status(500).json({ error: 'VITE_SUPABASE_ANON_KEY 미설정 — Vercel 프로젝트 환경변수에 추가해 주세요' })
  const jwt = (req.headers.authorization ?? '').replace(/^Bearer /, '')
  if (!jwt) return res.status(401).json({ error: '로그인이 필요해요' })
  const slug = req.body?.slug
  if (!slug || typeof slug !== 'string') return res.status(400).json({ error: 'slug 필요' })

  // 어드민 JWT 클라이언트 — 권한은 RLS가 검증(비어드민이면 update 0행). is_admin()은 실행권한 잠금이라 profiles로 확인
  const sb = createClient(SB_URL, SB_ANON, { global: { headers: { Authorization: `Bearer ${jwt}` } } })
  const { data: auth } = await sb.auth.getUser(jwt)
  if (!auth?.user) return res.status(401).json({ error: '세션이 만료됐어요' })
  const { data: prof } = await sb.from('profiles').select('role').eq('id', auth.user.id).maybeSingle()
  if (prof?.role !== 'admin') return res.status(403).json({ error: '어드민 전용 기능이에요' })

  // 일일 상한 — api_usage_log(0021, KST 일자 집계) 재사용. kind CHECK가 3종 고정이라 버튼 전용 종류를
  // 새로 못 만든다 → 카운터는 gen-thumbs.cjs 배치와 공유된다(= 하루 이미지 생성 총량 상한). 메시지로 고지.
  // 조회 실패 시엔 통과시킨다 — 상한 확인 실패가 기능 자체를 막을 이유는 없다.
  const { data: used } = await sb.from('api_usage_log')
    .select('calls').eq('day', kstToday()).eq('kind', 'image-gen')
  const todayCalls = (used ?? []).reduce((s: number, row: any) => s + (row.calls ?? 0), 0)
  if (todayCalls >= DAILY_CAP) {
    return res.status(429).json({
      error: `오늘 이미지 생성이 상한(${DAILY_CAP}장)에 닿았어요. 스크립트로 뽑은 배치분도 함께 셉니다 — 급하면 Antigravity 루트를 쓰거나 내일 다시 시도해 주세요.`,
    })
  }

  const { data: r, error: re } = await sb.from('recipes')
    .select('id, slug, title, category, month_stage, recipe_ingredients(name), recipe_steps(body, step_no)')
    .eq('slug', slug).maybeSingle()
  if (re || !r) return res.status(404).json({ error: '레시피를 찾을 수 없어요' })
  const ings = (r.recipe_ingredients ?? []).map((i: any) => i.name)
  const steps = (r.recipe_steps ?? []).sort((a: any, b: any) => a.step_no - b.step_no).map((s: any) => s.body)
  if (!ings.length || !steps.length) return res.status(400).json({ error: '재료·조리 순서를 먼저 저장해 주세요 (썸네일은 스텝을 읽고 그려요)' })

  // Gemini 생성
  const gr = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${GEN_MODEL}:generateContent?key=${GEMINI_KEY}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ parts: [{ text: genPrompt({ title: r.title, cat: r.category, month_stage: r.month_stage, ings, steps }) }] }],
      generationConfig: { imageConfig: { aspectRatio: '1:1' } },
    }),
  })
  if (!gr.ok) return res.status(502).json({ error: `이미지 생성 실패(${gr.status})` })
  const j = await gr.json()
  const part = j.candidates?.[0]?.content?.parts?.find((p: any) => p.inlineData)
  if (!part) return res.status(502).json({ error: '이미지가 생성되지 않았어요. 다시 시도해 주세요.' })
  const buf = Buffer.from(part.inlineData.data, 'base64')

  // storage 업로드(유니크 경로 — upsert RLS 회피 패턴) + 썸네일 연결
  const path = `thumbs/${r.slug}-${Date.now()}.png`
  const { error: ue } = await sb.storage.from('images').upload(path, buf, { contentType: 'image/png' })
  if (ue) return res.status(500).json({ error: `업로드 실패: ${ue.message}` })
  const url = sb.storage.from('images').getPublicUrl(path).data.publicUrl
  const { error: de } = await sb.from('recipes').update({ thumbnail_url: url }).eq('id', r.id)
  if (de) return res.status(500).json({ error: `저장 실패: ${de.message}` })
  await sb.rpc('admin_log_api_usage', { p_kind: 'image-gen', p_model: GEN_MODEL, p_calls: 1, p_cost: 58 }).then(() => {}, () => {}) // 사용량 로그 [0021]

  return res.status(200).json({ url })
}
