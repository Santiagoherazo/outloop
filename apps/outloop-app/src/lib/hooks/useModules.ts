'use client'

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { createClient } from '@/lib/supabase/client'
import { SupabaseModuleRepository } from '@/modules/modules/infrastructure/SupabaseModuleRepository'
import { useCurrentUser } from './useAuth'

/**
 * Da acceso al estado resuelto de cada módulo (global + preferencia del
 * usuario) para decidir qué mostrar en la UI. Ejemplo:
 *
 *   const { isEnabled } = useModules()
 *   if (!isEnabled('stories')) return null
 */
export function useModules() {
  const { userId } = useCurrentUser()
  const qc = useQueryClient()

  const { data: modules, isLoading } = useQuery({
    queryKey: ['modules', userId],
    queryFn: async () => {
      const supabase = createClient()
      const repo = new SupabaseModuleRepository(supabase)
      return repo.findEnabledForUser(userId as string)
    },
    enabled: !!userId,
    staleTime: 60_000,
  })

  const setPreference = useMutation({
    mutationFn: async ({ key, enabled }: { key: string; enabled: boolean }) => {
      const supabase = createClient()
      const repo = new SupabaseModuleRepository(supabase)
      await repo.updateUserSetting(userId as string, key, { enabled })
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['modules', userId] }),
  })

  const isEnabled = (key: string): boolean => {
    // Mientras carga, o si no hay dato, asumimos apagado por seguridad
    // (mejor no mostrar algo que luego desaparece, que mostrar de más).
    const mod = modules?.find(m => m.key === key)
    return mod?.enabledForUser ?? false
  }

  const getModule = (key: string) => modules?.find(m => m.key === key)

  return { modules, isLoading, isEnabled, getModule, setPreference }
}
