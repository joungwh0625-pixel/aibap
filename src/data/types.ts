// 아이밥 R1 도메인 타입 — DB 스키마(0001_r1_core.sql)와 정합
export type MonthStage = 'early' | 'mid' | 'late' | 'complete' | 'toddler'

// [R3b S4] 알러지 성분 = DB(allergens 테이블, 22종+어드민 확장) — 유니온 → string 완화.
// 런타임 안전장치(#7): add_child_allergen RPC 존재검증·선택 UI는 DB 로드 키만·미해석 라벨은 allergenLabelOf 폴백.
export type Allergen = string

export interface Ingredient {
  name: string
  amount?: string
  coupangUrl?: string
}
export interface Step {
  stepNo: number
  body: string
  imageUrl?: string
}
export interface Review {
  rating: number
  body: string
}
export interface Recipe {
  id: string
  slug: string
  title: string
  thumbnailUrl?: string
  heroUrl?: string
  monthStage: MonthStage
  category?: string
  servings?: string
  cookMinutes?: number
  difficulty?: number
  summary?: string
  nutrition?: Record<string, string>
  allergenFlags: Allergen[]
  isPublished: boolean
  viewCount: number
  ingredients: Ingredient[]
  steps: Step[]
  reviews: Review[]
}

/** 로컬(비로그인) 또는 DB의 활성 아이 [D9] */
export interface Child {
  name?: string
  birthDate: string // ISO yyyy-mm-dd
  allergies: Allergen[]
}
