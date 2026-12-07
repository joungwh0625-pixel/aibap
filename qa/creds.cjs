// 어드민 자격증명 로더 — .env.local(깃 제외)에서 읽음. 레포에 프로덕션 비번 하드코딩 금지 [7/18 비번 교체]
const fs = require('fs')
const path = require('path')
const env = fs.readFileSync(path.join(__dirname, '..', '.env.local'), 'utf8')
const pick = (k, fb) => process.env[k] ?? (env.match(new RegExp(`${k}=(.+)`)) || [])[1]?.trim() ?? fb
module.exports = {
  email: pick('ADMIN_EMAIL', 'admin@aibap.test'),
  pw: pick('ADMIN_PW', ''),
}
if (!module.exports.pw) { console.error('.env.local에 ADMIN_PW가 없습니다'); process.exit(1) }
