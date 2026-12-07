import { useNavigate, useParams } from 'react-router-dom'
import { ChevronLeft } from 'lucide-react'
import { useIsDesktop } from '../lib/useIsDesktop'
import { useMeta } from '../lib/meta'

const DOCS: Record<string, { title: string; body: [string, string][] }> = {
  terms: {
    title: '이용약관',
    body: [
      ['제1조 (목적)', '이 약관은 아이밥(이하 "서비스")의 이용 조건 및 절차, 이용자와 운영자의 권리·의무를 규정합니다.'],
      ['제2조 (서비스 내용)', '서비스는 영유아식 레시피 정보, 식단표, 알러지 도입 로드맵 등 육아 식이 정보를 제공합니다. 서비스가 제공하는 정보는 일반적인 참고용이며 의학적 진단·처방이 아닙니다. 아이의 건강 이상 시 반드시 전문의와 상담하세요.'],
      ['제3조 (회원가입·계정)', '만 14세 이상만 가입할 수 있습니다. 회원은 정확한 정보를 제공해야 하며, 계정 관리 책임은 회원에게 있습니다.'],
      ['제4조 (제휴 링크)', '서비스 내 일부 구매 링크는 쿠팡 파트너스 활동의 일환으로, 운영자가 일정액의 수수료를 제공받을 수 있습니다.'],
      ['제5조 (서비스 변경·중단)', '운영자는 서비스 내용을 변경하거나 중단할 수 있으며, 중요한 변경은 사전 공지합니다.'],
      ['제6조 (면책)', '천재지변, 이용자 귀책사유로 인한 손해에 대해 운영자는 책임을 지지 않습니다. 레시피·식이 정보의 활용 결과에 대한 최종 판단과 책임은 보호자에게 있습니다.'],
      ['부칙', '이 약관은 2026년 7월 16일부터 적용됩니다.'],
    ],
  },
  privacy: {
    title: '개인정보처리방침',
    body: [
      ['1. 수집 항목', '· 회원: 이메일, 닉네임, 비밀번호(암호화)\n· 아이 정보: 애칭, 생년월일, 알러지 정보(★민감정보 — 별도 동의 후 수집)\n· 자동 수집: 서비스 방문 기록(일 단위), 기기 식별용 임의 ID'],
      ['2. 수집 목적', '· 회원 식별 및 서비스 제공\n· 아이 월령·알러지 기반 맞춤 레시피 추천 및 위험 성분 경고(서비스 핵심 기능)\n· 서비스 이용 통계(방문 지표)'],
      ['3. 보유 기간', '회원 탈퇴 시 지체 없이 파기합니다. 법령상 보존 의무가 있는 경우 해당 기간 동안 보관합니다.'],
      ['4. 제3자 제공', '이용자의 개인정보를 제3자에게 제공하지 않습니다.'],
      ['5. 처리 위탁', '· Supabase Inc.(데이터 보관·인증)\n· Vercel Inc.(서비스 호스팅)\n국외 이전이 수반되며, 위탁사는 개인정보 보호 관련 인증을 보유한 사업자입니다.'],
      ['6. 민감정보(아이 알러지)의 처리', '아이의 알러지 정보는 건강 관련 민감정보로, 가입 시 별도 동의를 받아 수집하며 맞춤 추천·위험 경고 목적 외에 사용하지 않습니다. 동의를 철회하면 알러지 정보를 삭제할 수 있습니다(MY > 아이 정보 관리).'],
      ['7. 이용자의 권리', '이용자는 언제든지 개인정보 열람·정정·삭제·처리정지를 요구할 수 있습니다. (MY 또는 고객센터 문의)'],
      ['8. 개인정보 보호책임자', '운영자 (고객센터 문의로 연락)'],
      ['시행일', '이 방침은 2026년 7월 16일부터 적용됩니다.'],
    ],
  },
}

export default function Policy() {
  const { doc = 'terms' } = useParams()
  const nav = useNavigate()
  const isDesktop = useIsDesktop()
  const d = DOCS[doc] ?? DOCS.terms
  useMeta({ title: `${d.title} | 아이밥`, path: `/policy/${DOCS[doc] ? doc : 'terms'}` })
  return (
    <div style={isDesktop ? { maxWidth: 640, margin: '0 auto', paddingTop: 12 } : undefined}>
      <div className="headerbar">
        <button className="h-back" onClick={() => (history.length > 1 ? nav(-1) : nav('/'))} aria-label="뒤로"><ChevronLeft size={24} /></button>
        <h1 className="h-title">{d.title}</h1>
      </div>
      <div style={{ padding: '8px var(--pad) 40px' }}>
        {d.body.map(([h, b]) => (
          <section key={h} style={{ marginTop: 20 }}>
            <h2 style={{ fontSize: 14.5, fontWeight: 800, margin: '0 0 6px' }}>{h}</h2>
            <p style={{ fontSize: 13.5, color: 'var(--text-muted)', lineHeight: 1.7, margin: 0, whiteSpace: 'pre-line' }}>{b}</p>
          </section>
        ))}
      </div>
    </div>
  )
}
