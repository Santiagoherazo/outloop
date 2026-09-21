'use client'

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { createClient } from '@/lib/supabase/client'
import { SupabaseIdentityVerificationRepository } from '@/modules/identity-verification/infrastructure/SupabaseIdentityVerificationRepository'

export function useMyVerification(userId: string | null | undefined) {
  const { data: verification, isLoading, isError, refetch } = useQuery({
    queryKey: ['my-verification', userId],
    queryFn: () => {
      const repo = new SupabaseIdentityVerificationRepository(createClient())
      return repo.findMine(userId as string)
    },
    enabled: !!userId,
  })

  return { verification, isLoading, isError, refetch }
}

export function useSubmitVerification(userId: string | null | undefined) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (file: File) => {
      const repo = new SupabaseIdentityVerificationRepository(createClient())
      return repo.submit(userId as string, file)
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['my-verification', userId] }),
  })
}
