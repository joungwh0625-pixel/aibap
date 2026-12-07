// 콘텐츠 백업 — 운영 콘텐츠 테이블 + 스토리지 미디어를 backups/로 덤프
// (무료티어 자동백업 부재 대응 + 프로젝트 이관용. 유저 데이터는 제외 — 콘텐츠만)
// 사용: node scripts/backup-content.cjs
const fs = require('fs')
const path = require('path')
const { createClient } = require('@supabase/supabase-js')

const env = fs.readFileSync(path.join(__dirname, '..', '.env.local'), 'utf8')
const URL = (env.match(/VITE_SUPABASE_URL=(.+)/) || [])[1]?.trim()
const ANON = (env.match(/VITE_SUPABASE_ANON_KEY=(.+)/) || [])[1]?.trim()
const ADMIN_EMAIL = process.env.SEED_ADMIN ?? 'admin@aibap.test'
const ADMIN_PW = process.env.SEED_PW ?? require('../qa/creds.cjs').pw

// 콘텐츠 테이블(유저 데이터 없는 것만 — profiles/children/scraps/diary류 제외)
const TABLES = ['categories', 'recipes', 'recipe_ingredients', 'recipe_steps', 'banners', 'events', 'notices', 'faqs', 'allergens', 'nutrition_foods']

;(async () => {
  const sb = createClient(URL, ANON)
  const { error: loginErr } = await sb.auth.signInWithPassword({ email: ADMIN_EMAIL, password: ADMIN_PW })
  if (loginErr) { console.error('로그인 실패:', loginErr.message); process.exit(1) }

  const outDir = path.join(__dirname, '..', 'backups')
  fs.mkdirSync(outDir, { recursive: true })

  const dump = { exported_at: new Date().toISOString(), source: URL, tables: {} }
  for (const t of TABLES) {
    const { data, error } = await sb.from(t).select('*')
    if (error) { console.log(`  [스킵] ${t}: ${error.message}`); continue }
    dump.tables[t] = data
    console.log(`  ${t}: ${data.length}행`)
  }
  fs.writeFileSync(path.join(outDir, 'content.json'), JSON.stringify(dump, null, 1), 'utf8')

  // 스토리지 미디어 — 덤프 전체에서 이 프로젝트 public URL 수집 → 다운로드(경로 보존)
  const host = URL.replace(/^https?:\/\//, '')
  const re = new RegExp(`https://${host.replace(/\./g, '\\.')}/storage/v1/object/public/([^\\s"']+)`, 'g')
  const paths = [...new Set([...JSON.stringify(dump).matchAll(re)].map((m) => m[1]))]
  let dl = 0
  for (const p of paths) {
    const dest = path.join(outDir, 'media', decodeURIComponent(p))
    fs.mkdirSync(path.dirname(dest), { recursive: true })
    const res = await fetch(`${URL}/storage/v1/object/public/${p}`)
    if (!res.ok) { console.log(`  [미디어 실패] ${p}: ${res.status}`); continue }
    fs.writeFileSync(dest, Buffer.from(await res.arrayBuffer()))
    dl++
  }
  console.log(`\n백업 완료 → backups/content.json (${Object.keys(dump.tables).length}테이블) · 미디어 ${dl}/${paths.length}건`)
  process.exit(0)
})()
