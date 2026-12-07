import type { MonthStage, Allergen } from './types'

/** 월령 단계 — decisions.md D12 (Asia/Seoul, 고정 경계) */
export const STAGES: { key: MonthStage; label: string; months: string }[] = [
  { key: 'early', label: '초기', months: '4~6개월' },
  { key: 'mid', label: '중기', months: '7~9개월' },
  { key: 'late', label: '후기', months: '10~12개월' },
  { key: 'complete', label: '완료기', months: '13~18개월' },
  { key: 'toddler', label: '유아식', months: '19개월+' },
]
export const stageLabel = (s: MonthStage) => STAGES.find((x) => x.key === s)?.label ?? s

/** 공통 알러지 코드 — decisions.md Q3/C5 */
export const ALLERGENS: { key: Allergen; label: string }[] = [
  { key: 'milk', label: '우유' },
  { key: 'egg', label: '계란' },
  { key: 'wheat', label: '밀' },
  { key: 'nut', label: '견과' },
  { key: 'crustacean', label: '갑각류' },
  { key: 'soy', label: '대두' },
  { key: 'peanut', label: '땅콩' },
  { key: 'fish', label: '생선' },
]
export const allergenLabel = (a: Allergen) => ALLERGENS.find((x) => x.key === a)?.label ?? a

/** 홈 카테고리 원형 — 탐색 category 프리셋으로 전이 [G0-P4] */
export const CATEGORIES: { key: string; label: string; emoji: string }[] = [
  { key: '미음', label: '미음', emoji: '🍚' },
  { key: '큐브', label: '큐브', emoji: '🧊' }, // 토핑이유식 [7/18]
  { key: '죽·진밥', label: '죽·진밥', emoji: '🥣' },
  { key: '밥', label: '밥', emoji: '🍚' },
  { key: '국·탕', label: '국·탕', emoji: '🍲' }, // C안 재편 [7/18]
  { key: '반찬', label: '반찬', emoji: '🥕' },
  { key: '간식', label: '간식', emoji: '🍠' },
  { key: '특식', label: '특식', emoji: '🐟' },
]

/** 쿠팡 파트너스 제휴 고지 — 법적 필수 [G0-P2/D10] */
export const AFFILIATE_DISCLOSURE =
  '이 포스팅은 쿠팡 파트너스 활동의 일환으로, 이에 따라 일정액의 수수료를 제공받습니다.'

/** 알러지 로드맵 의학 고지 — 안전 필수 [R2-D16, 위스키 확정 대기] */
export const ROADMAP_DISCLAIMER =
  '본 로드맵은 일반적 이유식 진행 참고용이며 의학적 진단·처방이 아닙니다. 이상 반응(발진·구토·호흡곤란 등)이 있으면 즉시 섭취를 중단하고 소아과 전문의와 상담하세요. 알레르기 과거력이 있으면 도입 전 전문의와 상의하세요.'
