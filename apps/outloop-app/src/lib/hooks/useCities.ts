'use client'

import { useQuery } from '@tanstack/react-query'
import { createClient } from '@/lib/supabase/client'
import { City } from '@/types'

/**
 * Ciudades activas, usadas para detectar en cuál está el usuario según su
 * GPS (ver `nearestCity` en lib/utils) y para filtrar pins/venues por
 * ciudad. Cambia rara vez — cache larga.
 */
export function useCities() {
  return useQuery({
    queryKey: ['cities'],
    queryFn: async (): Promise<City[]> => {
      const supabase = createClient()
      const { data, error } = await supabase
        .from('cities')
        .select('key, name, center_lat, center_lng, radius_km, active')
        .eq('active', true)
        .order('name', { ascending: true })

      if (error) throw error
      return (data ?? []) as City[]
    },
    staleTime: 30 * 60_000,
    gcTime: 60 * 60_000,
    refetchOnWindowFocus: false,
  })
}
