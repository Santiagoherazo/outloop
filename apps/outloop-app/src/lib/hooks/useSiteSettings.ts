'use client'

import { useQuery } from '@tanstack/react-query'
import { createClient } from '@/lib/supabase/client'
import { SupabaseSiteSettingsRepository } from '@/modules/site-settings/infrastructure/SupabaseSiteSettingsRepository'

/**
 * Trae la configuración básica del sitio (nombre, logo, tagline)
 * administrada desde el panel admin (/settings). Antes estos valores
 * vivían hardcodeados en cada pantalla ("Outloop", el emoji 📍 como
 * logo) — ahora se pueden cambiar sin deploy.
 */
export function useSiteSettings() {
  const { data: settings, isLoading } = useQuery({
    queryKey: ['site-settings'],
    queryFn: async () => {
      const supabase = createClient()
      const repo = new SupabaseSiteSettingsRepository(supabase)
      return repo.get()
    },
    staleTime: 5 * 60_000,
  })

  return { settings, isLoading }
}
