'use client'

import { useQuery } from '@tanstack/react-query'
import { createClient } from '@/lib/supabase/client'

export type CategoryScope = 'pin' | 'venue'

export interface CategoryMeta {
  key: string
  label: string
  emoji: string
  color: string
}

// Fallback usado cuando una categoría no tiene fila en la BD (dato viejo,
// o el admin la desactivó pero un pin/venue histórico todavía la usa),
// para que la UI nunca truene por una key inesperada.
export const CATEGORY_FALLBACK: CategoryMeta = { key: '', label: 'Otro', emoji: '🏷️', color: '#3C3489' }

/**
 * Categorías dinámicas de pins o venues (editables desde /categories en
 * el panel admin — antes eran un enum fijo en el código). Cambian rara
 * vez — cache larga, igual que `useCities`.
 */
export function useCategories(scope: CategoryScope) {
  const query = useQuery({
    queryKey: ['categories', scope],
    queryFn: async (): Promise<CategoryMeta[]> => {
      const supabase = createClient()
      const { data, error } = await supabase
        .from('categories')
        .select('key, label, emoji, color')
        .eq('scope', scope)
        .eq('active', true)
        .order('sort_order', { ascending: true })

      if (error) throw error
      return (data ?? []) as CategoryMeta[]
    },
    staleTime: 30 * 60_000,
    gcTime: 60 * 60_000,
    refetchOnWindowFocus: false,
  })

  const getMeta = (key: string): CategoryMeta => {
    const found = query.data?.find((c) => c.key === key)
    return found ?? { ...CATEGORY_FALLBACK, key }
  }

  return { ...query, categories: query.data ?? [], getMeta }
}
