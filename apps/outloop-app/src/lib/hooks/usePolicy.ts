'use client'

import { useQuery } from '@tanstack/react-query'
import { createClient } from '@/lib/supabase/client'
import { SupabasePolicyRepository } from '@/modules/policies/infrastructure/SupabasePolicyRepository'

/**
 * Trae el contenido de una política legal (ej. 'privacy') administrada
 * desde el panel admin (/policies). Antes este texto vivía hardcodeado
 * en la página — ahora se puede editar sin deploy.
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
