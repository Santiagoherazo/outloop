'use client'

import { useEffect } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { createClient } from '@/shared/supabase/client'

/**
 * Cuántos reportes están 'pending' ahora mismo — para el badge del
 * sidebar. Antes no había ninguna señal ambiental de que hubiera algo
 * por revisar; había que entrar a /reports "por si acaso".
 *
 * head:true + count:'exact' pide solo el número, no las filas — no
 * tiene sentido bajar 200 reportes acá solo para mostrar un badge.
 */
export function usePendingReportsCount() {
  const qc = useQueryClient()
  const queryKey = ['admin', 'reports', 'pending-count']

  const { data: count = 0 } = useQuery({
    queryKey,
    queryFn: async () => {
      const supabase = createClient()
      const { count, error } = await supabase
        .from('reports')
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
      .channel('admin-reports-pending-count')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'reports' }, () => {
        qc.invalidateQueries({ queryKey })
      })
      .subscribe()

    return () => { supabase.removeChannel(channel) }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  return count
}
