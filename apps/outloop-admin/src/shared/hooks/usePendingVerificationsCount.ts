'use client'

import { useEffect } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { createClient } from '@/shared/supabase/client'

/** Mismo patrón que usePendingReportsCount — badge del sidebar. */
export function usePendingVerificationsCount() {
  const qc = useQueryClient()
  const queryKey = ['admin', 'verifications', 'pending-count']

  const { data: count = 0 } = useQuery({
    queryKey,
    queryFn: async () => {
      const supabase = createClient()
      const { count, error } = await supabase
        .from('identity_verifications')
        .select('id', { count: 'exact', head: true })
        .eq('status', 'pending')
      if (error) throw new Error(error.message)
      return count ?? 0
    },
    staleTime: 30_000,
  })

  useEffect(() => {
    const supabase = createClient()
    const channel = supabase
      .channel('admin-verifications-pending-count')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'identity_verifications' }, () => {
        qc.invalidateQueries({ queryKey })
      })
      .subscribe()

    return () => { supabase.removeChannel(channel) }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  return count
}
