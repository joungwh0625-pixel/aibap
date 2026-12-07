import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  // 아이밥 메인 개발 포트 고정 — npm run dev = 항상 5180
  server: { port: 5180, strictPort: true },
})
