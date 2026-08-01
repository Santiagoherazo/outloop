'use client'

import { useQuery } from '@tanstack/react-query'
import { createClient } from '@/lib/supabase/client'
import { Venue } from '@/types'

/**
 * Trae los venues (negocios aliados) activos para mostrarlos como
 * marcadores fijos en el mapa. A diferencia de los pins, los venues
 * no expiran — los administra el panel outloop-venues/outloop-admin.
 */
export function useVenues(city?: string) {
  return useQuery({
    queryKey: ['venues', city],
    queryFn: async (): Promise<Venue[]> => {
      const supabase = createClient()
      let query = supabase
        .from('venues')
        .select('id, name, category, lat, lng, city, address, neighborhood, discount_pct, partner_tier, active, photo_urls, hours, description, created_at')
        .eq('active', true)
        .order('partner_tier', { ascending: false })
        .limit(200)

      if (city) query = query.eq('city', city)

      const { data, error } = await query
      if (error) throw error
      return (data ?? []) as Venue[]
    },
    staleTime: 5 * 60_000,
    gcTime: 15 * 60_000,
    refetchOnWindowFocus: false,
  })
}
