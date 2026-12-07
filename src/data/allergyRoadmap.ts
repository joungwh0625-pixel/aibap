import type { Allergen, MonthStage } from './types'

// 알러지 도입 로드맵 커리큘럼 — 위스키 도메인 정본(docs/allergy-roadmap.md) 인코딩 [R2-D11]
// 배열 순서 = 도입 순서. 같은 group 내 order대로, group 순서대로.
// allergen: 8대 플래그로 매핑되는 재료만(판정=이상 시 children.allergies에 추가 → 자동 제외).
export interface RoadmapFood {
  key: string            // 안정 식별자(child_food_status.food_key)
  stage: Exclude<MonthStage, 'complete' | 'toddler'> // 완료기·유아식은 강제 테스트 없음
  group: string          // 재료군 라벨
  order: number          // stage 내 전체 순번(도입 순서)
  name: string
  baseHint: string       // 어떤 베이스에 섞어 테스트하나
  note?: string          // 특수 조리/주의(완숙 극소량 등)
  caution?: string       // ⚠️ 안전 경고(돌 전 금지 등)
  allergen?: Allergen    // 8대 알러지 매핑(있을 때만)
}

const early: Omit<RoadmapFood, 'stage' | 'order'>[] = [
  { key: 'rice',      group: '곡류',     name: '쌀',       baseHint: '쌀미음으로 시작' },
  { key: 'sweetrice', group: '곡류',     name: '찹쌀',     baseHint: '쌀미음에 섞어' },
  { key: 'oat',       group: '곡류',     name: '오트밀(귀리)', baseHint: '곱게 갈아 미음에' },
  { key: 'barley',    group: '곡류',     name: '보리',     baseHint: '푹 끓여 미음에' },
  { key: 'beef',      group: '고기',     name: '소고기',   baseHint: '삶아 곱게 갈아 미음에', note: '6개월 철분 필수' },
  { key: 'chicken',   group: '고기',     name: '닭고기',   baseHint: '안심 삶아 곱게 갈아' },
  { key: 'zucchini',  group: '이파리 채소', name: '애호박', baseHint: '데쳐 곱게 갈아 미음에' },
  { key: 'broccoli',  group: '이파리 채소', name: '브로콜리', baseHint: '꽃송이만 데쳐 갈아' },
  { key: 'bokchoy',   group: '이파리 채소', name: '청경채', baseHint: '잎만 데쳐 갈아' },
  { key: 'vitamin',   group: '이파리 채소', name: '비타민(다채)', baseHint: '잎만 데쳐 갈아' },
  { key: 'cabbage',   group: '이파리 채소', name: '양배추', baseHint: '데쳐 곱게 갈아' },
  { key: 'kabocha',   group: '노란 채소', name: '단호박',  baseHint: '쪄서 으깨 미음에' },
  { key: 'carrot',    group: '노란 채소', name: '당근',    baseHint: '푹 익혀 갈아' },
  { key: 'sweetpotato', group: '노란 채소', name: '고구마', baseHint: '쪄서 으깨' },
  { key: 'potato',    group: '노란 채소', name: '감자',    baseHint: '쪄서 으깨' },
  { key: 'apple',     group: '과일',     name: '사과',     baseHint: '익혀 갈아(채소 충분히 먹인 후)' },
  { key: 'pear',      group: '과일',     name: '배',       baseHint: '익혀 갈아' },
  { key: 'banana',    group: '과일',     name: '바나나',   baseHint: '으깨어 소량' },
]

const mid: Omit<RoadmapFood, 'stage' | 'order'>[] = [
  { key: 'egg-yolk',  group: '계란',   name: '노른자',   baseHint: '완숙 노른자 극소량을 미음에', note: '완숙·극소량부터', allergen: 'egg' },
  { key: 'egg-white', group: '계란',   name: '흰자',     baseHint: '노른자 이상 없을 때 완숙 흰자', note: '노른자 통과 후', allergen: 'egg' },
  { key: 'wheat',     group: '밀가루', name: '밀가루',   baseHint: '중력분을 물에 풀어 미음에 섞어', allergen: 'wheat' },
  { key: 'tofu',      group: '두부·콩', name: '두부',    baseHint: '시판 두부 데쳐 으깨어', allergen: 'soy' },
  { key: 'whitefish', group: '생선',   name: '흰살생선', baseHint: '대구·가자미·조기 삶아 발라', allergen: 'fish' },
  { key: 'redfish',   group: '생선',   name: '붉은살생선', baseHint: '흰살 이상 없을 때 연어', note: '흰살 통과 후', allergen: 'fish' },
  { key: 'peanut',    group: '견과',   name: '땅콩버터', baseHint: '100% 무첨가 땅콩버터 아주 소량을 쌀미음에', allergen: 'peanut' },
]

const late: Omit<RoadmapFood, 'stage' | 'order'>[] = [
  { key: 'cheese',    group: '유제품', name: '아기용 치즈', baseHint: '아기용 저염 치즈 소량', caution: '돌 전 생우유 금지', allergen: 'milk' },
  { key: 'yogurt',    group: '유제품', name: '플레인 요거트', baseHint: '무가당 플레인 요거트', caution: '돌 전 생우유 금지', allergen: 'milk' },
  { key: 'shrimp',    group: '해산물', name: '새우',     baseHint: '충분히 익혀 곱게 다져', note: '알레르기 확률 높음', allergen: 'shrimp' },
  { key: 'crab',      group: '해산물', name: '게',       baseHint: '살만 익혀 소량', note: '알레르기 확률 높음', allergen: 'crab' },
  { key: 'squid',     group: '해산물', name: '오징어',   baseHint: '푹 익혀 곱게 다져', note: '질기지 않게', allergen: 'squid' },
  { key: 'shellfish', group: '해산물', name: '조개류',   baseHint: '충분히 익혀 다져', allergen: 'shellfish' },
  { key: 'tomato',    group: '고위험 과일', name: '토마토', baseHint: '껍질·씨 제거 후', caution: '돌 이후로 미뤄도 무방', allergen: 'tomato' },
  { key: 'strawberry', group: '고위험 과일', name: '딸기', baseHint: '으깨어 소량', caution: '돌 이후로 미뤄도 무방' },
  { key: 'kiwi',      group: '고위험 과일', name: '키위',   baseHint: '으깨어 소량', caution: '돌 이후로 미뤄도 무방' },
  { key: 'peach',     group: '고위험 과일', name: '복숭아', baseHint: '익혀 갈아', caution: '돌 이후로 미뤄도 무방', allergen: 'peach' },
  { key: 'pork',      group: '기타 고기', name: '돼지고기', baseHint: '살코기 삶아 다져', allergen: 'pork' },
  { key: 'beef-chunk', group: '기타 고기', name: '소고기 다짐육', baseHint: '입자 크기 키워 진밥에', note: '식감 단계 올리기' },
]

function withStage(stage: RoadmapFood['stage'], arr: Omit<RoadmapFood, 'stage' | 'order'>[]): RoadmapFood[] {
  return arr.map((f, i) => ({ ...f, stage, order: i }))
}

export const ROADMAP: RoadmapFood[] = [
  ...withStage('early', early),
  ...withStage('mid', mid),
  ...withStage('late', late),
]

export const roadmapByStage = (stage: RoadmapFood['stage']) => ROADMAP.filter((f) => f.stage === stage)
export const roadmapFood = (key: string) => ROADMAP.find((f) => f.key === key)

/** stage 로드맵을 group별로 순서 유지하며 묶기 */
export function roadmapGroups(stage: RoadmapFood['stage']): { group: string; foods: RoadmapFood[] }[] {
  const out: { group: string; foods: RoadmapFood[] }[] = []
  for (const f of roadmapByStage(stage)) {
    let g = out.find((x) => x.group === f.group)
    if (!g) { g = { group: f.group, foods: [] }; out.push(g) }
    g.foods.push(f)
  }
  return out
}
