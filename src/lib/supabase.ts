import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

if (!url || !anonKey) {
  // 스캐폴딩 단계: 실제 프로젝트 연결 전에도 앱이 뜨도록 경고만.
  console.warn('[aibap] VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY 미설정 — .env.local 을 채워주세요.')
}

export const supabase = createClient(url ?? 'http://localhost', anonKey ?? 'public-anon-key')
