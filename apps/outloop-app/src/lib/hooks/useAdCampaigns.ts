'use client'

import { useQuery } from '@tanstack/react-query'
import { createClient } from '@/lib/supabase/client'
import { AdCampaign } from '@/types'

/**
 * Trae las tarjetas patrocinadas vigentes para una ciudad. Exclusivo
 * para aliados ya verificados (`ad_campaigns.venue_id` siempre
 * apunta a un venue real) — ver
 * supabase/migrations/2026-advertising-and-vip.sql y
 * MODELO_DE_NEGOCIO.md. El RLS ya filtra por ventana vigente
 * (`active = true and now() between starts_at and ends_at`), así que
 * acá no hay que repetir ese filtro de fechas.
 *
 * Los usuarios VIP (`profile.pro_until` activo) no deben ver estas
 * tarjetas — ese chequeo vive en quien consume el hook (BottomSheet),
 * no acá, para que el hook siga siendo cacheable por ciudad sin
 * importar quién lo está pidiendo.
 */
export function useAdCampaigns(city?: string) {
  return useQuery({
    queryKey: ['ad-campaigns', city],
    enabled: !!city,
    queryFn: async (): Promise<AdCampaign[]> => {
      const supabase = createClient()
      const { data, error } = await supabase
        .from('ad_campaigns')
        .select(`
          id, venue_id, headline, subheadline, image_url, city,
          link_type, link_pin_id, link_experience_id, starts_at, ends_at,
          venue:venues(id, name, category)
        `)
        .eq('city', city)
        .order('created_at', { ascending: false })

      if (error) throw error
      return (data ?? []) as unknown as AdCampaign[]
    },
    staleTime: 3 * 60_000,
    gcTime: 10 * 60_000,
    refetchOnWindowFocus: false,
  })
}

/**
 * Intercala campañas patrocinadas entre los pins orgánicos del feed,
 * cada `rotationEvery` tarjetas — nunca reemplaza contenido orgánico,
 * solo se inserta entre medio. Si `skip` es true (usuario VIP, o el
 * módulo `advertising` está apagado) devuelve la lista de pins tal
 * cual, sin publicidad.
 */
export function interleaveSponsored<T>(
  pins: T[],
  campaigns: AdCampaign[],
  rotationEvery: number,
  skip: boolean
): Array<{ kind: 'pin'; data: T } | { kind: 'ad'; data: AdCampaign }> {
  if (skip || campaigns.length === 0 || rotationEvery <= 0) {
    return pins.map((p) => ({ kind: 'pin' as const, data: p }))
  }

  const result: Array<{ kind: 'pin'; data: T } | { kind: 'ad'; data: AdCampaign }> = []
  let adIndex = 0

  pins.forEach((pin, i) => {
    result.push({ kind: 'pin', data: pin })
    const isRotationSlot = (i + 1) % rotationEvery === 0
    if (isRotationSlot && adIndex < campaigns.length) {
      result.push({ kind: 'ad', data: campaigns[adIndex % campaigns.length] })
      adIndex++
    }
  })

  return result
}
