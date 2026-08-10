'use client'

import { useEffect } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { createClient } from '@/shared/supabase/client'

/**
 * Cuántos eventos de salud entraron en la última hora — para el badge
 * del sidebar junto a "Monitoreo". Mismo patrón que
 * usePendingReportsCount: solo pide el número (head:true), y se
 * mantiene al día por Realtime en vez de encuestar.
 */
export function useRecentHealthAlertsCount() {
  const qc = useQueryClient()
  const queryKey = ['admin', 'health-events', 'recent-count']

  const { data: count = 0 } = useQuery({
    queryKey,
    queryFn: async () => {
      const supabase = createClient()
      const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000).toISOString()
      const { count, error } = await supabase
        .from('module_health_events')
        .select('id', { count: 'exact', head: true })
        .gte('created_at', oneHourAgo)
      if (error) throw new Error(error.message)
      return count ?? 0
    },
    staleTime: 30_000,
  })

  useEffect(() => {
    const supabase = createClient()
    const channel = supabase
      .channel('admin-health-alerts-count')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'module_health_events' }, () => {
        qc.invalidateQueries({ queryKey })
      })
      .subscribe()
    return () => { supabase.removeChannel(channel) }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  return count
}
