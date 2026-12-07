import { Link } from 'react-router-dom'
import { SearchX } from 'lucide-react'
import { useMeta } from '../lib/meta'

/** 404 [R5a #6] — 기존 `*`→홈 리다이렉트는 삭제·오탈자 URL을 전부 soft-404로 만듦 → 명시 404 + noindex */
export default function NotFound() {
  useMeta({ title: '페이지를 찾을 수 없어요 — 아이밥', noindex: true })
  return (
    <div className="empty" style={{ paddingTop: 100, paddingBottom: 60 }}>
      <span className="em-ic"><SearchX size={40} /></span>
      <span className="em-title">페이지를 찾을 수 없어요</span>
      <span className="em-sub">주소가 바뀌었거나 삭제된 페이지예요.</span>
      <Link to="/" className="btn" style={{ width: 'auto', padding: '0 22px', height: 42, marginTop: 14, textDecoration: 'none', display: 'inline-flex', alignItems: 'center' }}>홈으로 가기</Link>
    </div>
  )
}
