import { useEffect, useState } from 'react'
import { supabase } from './supabase'

// 카테고리 로더 [R3 D17] — anon은 RLS로 활성만, admin은 전체(비활성 포함) 반환됨.
export interface Cat { id: string; parentId: string | null; name: string; emoji?: string; iconUrl?: string; sort: number; isActive: boolean }

let cache: Cat[] | null = null
let inflight: Promise<Cat[]> | null = null

export async function getCategories(force = false): Promise<Cat[]> {
  if (cache && !force) return cache
  if (inflight && !force) return inflight
  inflight = (async (): Promise<Cat[]> => {
    const { data, error } = await supabase.from('categories').select('id,parent_id,name,emoji,icon_url,sort,is_active').order('sort')
    inflight = null
    if (error) { console.error('[categories]', error.message); return cache ?? [] }
    const next = (data ?? []).map((r) => ({ id: r.id as string, parentId: (r.parent_id as string) ?? null, name: r.name as string, emoji: (r.emoji as string) ?? undefined, iconUrl: (r.icon_url as string) ?? undefined, sort: r.sort as number, isActive: r.is_active as boolean }))
    cache = next
    return next
  })()
  return inflight
}
export function invalidateCategories() { cache = null }

export const rootsOf = (cats: Cat[]) => cats.filter((c) => !c.parentId)
export const subsOf = (cats: Cat[], parentId: string) => cats.filter((c) => c.parentId === parentId)

export function useCategories(): Cat[] | null {
  const [cats, setCats] = useState<Cat[] | null>(cache)
  useEffect(() => { let alive = true; getCategories().then((c) => alive && setCats(c)); return () => { alive = false } }, [])
  return cats
}
