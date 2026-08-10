'use client'

import { useQuery } from '@tanstack/react-query'
import { createClient } from '@/shared/supabase/client'
import { SupabasePolicyRepository } from '@/modules/policies/infrastructure/SupabasePolicyRepository'

/**
 * Trae el contenido de una política legal administrada desde el
 * panel admin (/policies) — mismo hook que outloop-app.
 */
export function usePolicy(slug: string) {
  const { data: policy, isLoading, isError } = useQuery({
    queryKey: ['policy', slug],
    queryFn: async () => {
      const supabase = createClient()
      const repo = new SupabasePolicyRepository(supabase)
      return repo.findBySlug(slug)
    },
    staleTime: 60_000,
  })

  return { policy, isLoading, isError }
}
