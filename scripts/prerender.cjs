// 프리렌더 + sitemap/robots 생성 [R5a #3, docs/tools-seo-g0.md]
// build 후 dist를 로컬 서빙 → 헤드리스 크롬으로 명시 라우트 스냅샷 → 정적 HTML 동결.
// 규율: RPC 쓰기 차단[#2★] · clean context(개인화 부재 단언)[#11] · 셀렉터 대기+Skeleton 잔존 실패[#7]
//       명시 라우트 목록(크롤 발견 금지)[#6] · 모바일 뷰포트 고정[#4·#5]
// 드라이버 = puppeteer-core 단일: linux(Vercel)=@sparticuz/chromium, win32/mac=시스템 Chrome.
// (playwright+sparticuz 조합은 Vercel 빌드에서 미지원/실패 — 7/18 1차 배포 실패로 교체)
const fs = require('fs')
const path = require('path')
const http = require('http')
const puppeteer = require('puppeteer-core')

const DIST = path.join(__dirname, '..', 'dist')
const ORIGIN = 'https://www.aibap.kr'
const PORT = 4173

function env(key) {
  if (process.env[key]) return process.env[key]
  // Vercel은 대시보드 env 없이 레포의 .env.production으로 빌드 — 폴백 필수 [7/19 실패 로그로 확정]
  for (const name of ['.env.local', '.env.production']) {
    const f = path.join(__dirname, '..', name)
    if (!fs.existsSync(f)) continue
    const m = fs.readFileSync(f, 'utf8').match(new RegExp(`^${key}=(.+)$`, 'm'))
    if (m) return m[1].trim()
  }
  throw new Error(`env ${key} 없음`)
}

const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json', '.webp': 'image/webp', '.woff2': 'font/woff2', '.txt': 'text/plain', '.xml': 'application/xml', '.ico': 'image/x-icon' }
function serveDist() {
  return new Promise((resolve) => {
    const srv = http.createServer((req, res) => {
      const url = decodeURIComponent(req.url.split('?')[0])
      let file = path.join(DIST, url)
      // SPA fallback은 클린 셸(spa.html) — index.html은 홈 스냅샷으로 덮여 stale DOM 부팅 위험 [G1 P2]
      if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) {
        const spa = path.join(DIST, 'spa.html')
        file = fs.existsSync(spa) ? spa : path.join(DIST, 'index.html')
      }
      res.setHeader('Content-Type', MIME[path.extname(file)] ?? 'application/octet-stream')
      fs.createReadStream(file).pipe(res)
    })
    srv.listen(PORT, () => resolve(srv))
  })
}

async function fetchPublished() {
  const url = env('VITE_SUPABASE_URL'), anon = env('VITE_SUPABASE_ANON_KEY')
  const r = await fetch(`${url}/rest/v1/recipes?select=slug,updated_at&is_published=eq.true&order=created_at.desc`, {
    headers: { apikey: anon, Authorization: `Bearer ${anon}` },
  })
  if (!r.ok) throw new Error(`recipes fetch ${r.status}`)
  return r.json()
}

async function launch() {
  if (process.platform === 'linux') {
    const mod = require('@sparticuz/chromium')
    const sparticuz = mod.default ?? mod // CJS interop: executablePath·args는 default에 [7/19 3차 실패 로그로 확정]
    return puppeteer.launch({ executablePath: await sparticuz.executablePath(), args: sparticuz.args, headless: 'shell' })
  }
  const local = process.platform === 'win32'
    ? 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'
    : '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
  return puppeteer.launch({ executablePath: local, headless: true })
}

;(async () => {
  const recipes = await fetchPublished()
  if (recipes.length < 50) throw new Error(`공개 레시피 ${recipes.length}건 — 비정상(RLS/키 확인). 조용한 소실 방지 캐너리 [최종QC P2]`)
  // 명시 라우트 목록 [#6] — 홈·도구 4·레시피 공개분. 크롤 발견 금지.
  const routes = [
    { p: '/', text: '이번 주 추천' },
    { p: '/tools/baby-food-stage', sel: 'h1' },
    { p: '/tools/allergy-roadmap', sel: 'h1' },
    { p: '/tools/topping-guide', sel: 'h1' },
    { p: '/tools/growth-percentile', sel: 'h1' },
    { p: '/explore', sel: '.filterbar' },  // 탐색 모바일엔 h1 없음 — 필터바로 렌더 확인
    { p: '/notices', sel: 'h1' },
    { p: '/support', sel: 'h1' },
    { p: '/policy/terms', sel: 'h1' },
    { p: '/policy/privacy', sel: 'h1' },
    ...recipes.map((r) => ({ p: `/recipe/${r.slug}`, sel: 'h1', lastmod: r.updated_at })),
  ]

  // 원본 셸 보존 → SPA fallback은 spa.html (vercel.json rewrites 대상)
  fs.copyFileSync(path.join(DIST, 'index.html'), path.join(DIST, 'spa.html'))

  const srv = await serveDist()
  const browser = await launch()
  const page = await browser.newPage()
  await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 3 }) // 모바일 고정 [#5]
  // RPC 쓰기 차단 [#2★] — incrementView·record_visit이 빌드마다 지표 오염 방지
  await page.setRequestInterception(true)
  page.on('request', (req) => {
    if (req.method() === 'POST' && req.url().includes('/rest/v1/rpc/')) req.respond({ status: 204, body: '' })
    else if (req.url().includes('googletagmanager.com') || req.url().includes('google-analytics.com')) req.abort() // GA 빌드 오염 차단 [GH 7/19]
    else req.continue()
  })
  const pageErrors = []
  page.on('pageerror', (e) => pageErrors.push(e.message))

  let done = 0
  for (const r of routes) {
    await page.goto(`http://localhost:${PORT}${r.p}`, { waitUntil: 'networkidle0', timeout: 30000 })
    if (r.sel) await page.waitForSelector(r.sel, { timeout: 15000 })
    if (r.text) await page.waitForFunction((t) => document.body.innerText.includes(t), { timeout: 15000 }, r.text)
    await page.waitForFunction(() => !document.querySelector('.skel'), { timeout: 15000 }) // Skeleton 잔존 실패 [#7]
    await new Promise((res) => setTimeout(res, 250))
    const body = await page.evaluate(() => document.body.innerText)
    if (/로그아웃|내 아이 관리/.test(body)) throw new Error(`개인화 텍스트 검출: ${r.p}`) // clean context 단언 [#11]
    if (r.p.startsWith('/recipe/') && !(await page.$('#ld-recipe'))) throw new Error(`JSON-LD 누락: ${r.p}`)
    let html = await page.content() // doctype 포함 반환
    html = html.replace(/http:\/\/localhost:\d+/g, ORIGIN) // 절대 URL 잔재 정리
    const out = r.p === '/' ? path.join(DIST, 'index.html') : path.join(DIST, r.p.slice(1), 'index.html')
    fs.mkdirSync(path.dirname(out), { recursive: true })
    fs.writeFileSync(out, html)
    done++
    if (done % 20 === 0 || done === routes.length) console.log(`[prerender] ${done}/${routes.length}`)
  }
  await browser.close()
  srv.close()
  if (pageErrors.length) { console.error('[prerender] page errors:', pageErrors.slice(0, 5)); process.exit(1) }

  // sitemap.xml + robots.txt [#6]
  const today = new Date().toISOString().slice(0, 10)
  const urls = routes.map((r) => `  <url><loc>${ORIGIN}${r.p}</loc><lastmod>${(r.lastmod ?? today).slice(0, 10)}</lastmod></url>`).join('\n')
  fs.writeFileSync(path.join(DIST, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`)
  fs.writeFileSync(path.join(DIST, 'robots.txt'), `User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /my\nDisallow: /diary\nDisallow: /meal-plan\nDisallow: /shopping\nDisallow: /scraps\nDisallow: /login\nDisallow: /onboarding\nDisallow: /search\nDisallow: /spa.html\n\nSitemap: ${ORIGIN}/sitemap.xml\n`)
  console.log(`[prerender] 완료 — ${routes.length} 라우트 + sitemap(${routes.length}) + robots`)
  process.exit(0)
})().catch((e) => { console.error('[prerender] 실패:', e.message); process.exit(1) })
