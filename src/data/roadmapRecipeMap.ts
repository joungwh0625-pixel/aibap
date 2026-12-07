// 로드맵 food_key → 레시피 slug 매핑 [토핑 생성기 v2 — 큐브 체계 전환, 7/19 위스키: 테스트는 토핑 형태로]
// 곡류 4종 = 죽 베이스(그날의 베이스 자체가 NEW), 나머지 14종 = 토핑 큐브.
// slug 변경 시 lint-recipes가 존재 검증 [G0 #12]. 구 단품 미음 레시피는 콘텐츠로 유지(매핑만 큐브로).
export const GRAIN_KEYS = ['rice', 'sweetrice', 'oat', 'barley'] as const
export const ROADMAP_RECIPE: Record<string, string> = {
  rice: 'rice-porridge-base',
  sweetrice: 'sweet-rice-porridge-base',
  oat: 'oatmeal-porridge-base',
  barley: 'barley-porridge-base',
  beef: 'beef-cube',
  chicken: 'chicken-cube',
  zucchini: 'zucchini-cube',
  broccoli: 'broccoli-cube',
  bokchoy: 'bokchoy-cube',
  vitamin: 'vitamin-cube',
  cabbage: 'cabbage-cube',
  kabocha: 'sweet-pumpkin-cube',
  carrot: 'carrot-cube',
  sweetpotato: 'sweet-potato-cube',
  potato: 'potato-cube',
  apple: 'apple-cube',
  pear: 'pear-cube',
  banana: 'banana-cube',
}
