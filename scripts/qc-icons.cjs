// 카테고리 아이콘 적대 QC [7/18 위스키: 썸네일처럼 QC 게이트] — 합격본(밥.png) 참조 + 가독성 루브릭
// 사용: node scripts/qc-icons.cjs [--apply] [--accept 밥,진밥]
//   --apply: 통과분을 storage 업로드 + categories.icon_url 자동 연결
//   --accept: QC 반려를 사람 판정으로 수용할 파일명(쉼표 구분) — 썸네일의 사람검토 기각과 동일 원리
const fs = require('fs')
const path = require('path')
const { createClient } = require('@supabase/supabase-js')

const KEY = process.env.GEMINI_API_KEY
if (!KEY) { console.error('GEMINI_API_KEY 없음'); process.exit(1) }
const QC_MODEL = 'gemini-flash-latest'
const INBOX = path.join(__dirname, '..', 'qa', 'icon-inbox')
const REF = '밥.png' // 합격본 — 스타일 기준
const env = fs.readFileSync(path.join(__dirname, '..', '.env.local'), 'utf8')
const SB_URL = env.match(/VITE_SUPABASE_URL=(.+)/)[1].trim()
const ANON = env.match(/VITE_SUPABASE_ANON_KEY=(.+)/)[1].trim()
const ADMIN = { email: process.env.SEED_ADMIN ?? 'admin@aibap.test', password: process.env.SEED_PW ?? require('../qa/creds.cjs').pw }
const norm = (s) => s.replace(/[·\s]/g, '') // 파일명 '미음죽' ↔ 카테고리 '미음·죽' 매칭

async function qc(refBuf, buf, isRef) {
  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${QC_MODEL}:generateContent?key=${KEY}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ contents: [{ parts: [
      { inlineData: { mimeType: 'image/png', data: refBuf.toString('base64') } },
      ...(isRef ? [] : [{ inlineData: { mimeType: 'image/png', data: buf.toString('base64') } }]),
      { text: `너는 유아 앱의 아이콘 QA 검수자다. ${isRef ? '이 아이콘 1장을' : '첫 번째 이미지는 합격 기준(레퍼런스), 두 번째가 심사 대상이다. 심사 대상을'} 아래 기준으로 판정하라.

기준(전부 충족해야 합격):
1) ${isRef ? '' : '스타일 세트감: 레퍼런스와 선 굵기·채도·질감이 같은 세트로 보이는가. '}윤곽선이 두껍고 진한가 — 가는 선이면 불합격
2) 가독성: 작게(48px) 축소해도 무엇인지 즉시 알아볼 만큼 구성이 단순하고 큼직한가 — 자잘한 디테일 위주면 불합격
3) 오브젝트가 프레임의 약 75% 이상을 채우는가 — 작고 여백이 많으면 불합격
4) 배경이 아주 연한 단색인가 — 체커보드/격자/그라데이션/사진 배경이면 불합격
5) 텍스트·워터마크·손·사람 없음

JSON만 출력: {"ok": true|false, "issues": ["짧은 한국어 문제점"...]}` },
    ] }] }),
  })
  if (!res.ok) throw new Error(`API ${res.status}`)
  const j = await res.json()
  const txt = j.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('') ?? ''
  const m = txt.match(/\{[\s\S]*\}/)
  try { return JSON.parse(m[0]) } catch { return { ok: false, issues: ['QC 응답 파싱 실패'] } }
}

;(async () => {
  const apply = process.argv.includes('--apply')
  const acceptIdx = process.argv.indexOf('--accept')
  const accepted = acceptIdx > -1 ? (process.argv[acceptIdx + 1] ?? '').split(',').map((s) => s.trim().replace(/\.png$/i, '')) : []
  const files = fs.readdirSync(INBOX).filter((f) => /\.png$/i.test(f))
  if (!files.includes(REF)) { console.error(`합격본 ${REF} 이 inbox에 없음 — 스타일 기준이 필요`); process.exit(1) }
  const refBuf = fs.readFileSync(path.join(INBOX, REF))

  const sb = createClient(SB_URL, ANON)
  const { error: le } = await sb.auth.signInWithPassword(ADMIN)
  if (le) { console.error('로그인 실패:', le.message); process.exit(1) }
  const { data: cats } = await sb.from('categories').select('id,name,parent_id').is('parent_id', null)

  let pass = 0, fail = 0, qcCalls = 0
  for (const f of files) {
    const buf = fs.readFileSync(path.join(INBOX, f))
    let v
    if (accepted.includes(f.replace(/\.png$/i, ''))) v = { ok: true, issues: [], human: true }
    else {
      try { v = await qc(refBuf, buf, f === REF); qcCalls++ }
      catch (e) { console.log(`ERR  ${f}: ${e.message}`); fail++; continue }
    }
    if (!v.ok) { console.log(`FAIL ${f}: ${(v.issues ?? []).join(' / ')}`); fail++; continue }
    if (v.human) console.log(`PASS ${f} (사람 판정 수용)`)
    pass++
    if (apply) {
      const name = f.replace(/\.png$/i, '')
      const cat = (cats ?? []).find((c) => norm(c.name) === norm(name))
      if (!cat) { console.log(`PASS ${f} — 매칭되는 1차 카테고리 없음(수동 업로드 필요)`); continue }
      const key = `categories/${cat.id}/${Date.now().toString(36)}.png`
      const { error: upErr } = await sb.storage.from('images').upload(key, buf, { contentType: 'image/png' })
      if (upErr) { console.log(`PASS ${f} — 업로드 실패: ${upErr.message}`); continue }
      const url = `${SB_URL}/storage/v1/object/public/images/${key}`
      const { error: dbErr } = await sb.from('categories').update({ icon_url: url }).eq('id', cat.id)
      console.log(dbErr ? `PASS ${f} — DB 실패: ${dbErr.message}` : `PASS ${f} → '${cat.name}' 적용`)
    } else console.log(`PASS ${f}`)
  }
  // 사용량 기록 [0021]
  if (qcCalls) await sb.rpc('admin_log_api_usage', { p_kind: 'image-qc', p_model: QC_MODEL, p_calls: qcCalls, p_cost: qcCalls * 1.5 })
  console.log(`\nQC: ${pass}통과 · ${fail}반려${apply ? ' (통과분 적용됨)' : ' — 적용은 --apply'}`)
  process.exit(fail ? 1 : 0)
})()
