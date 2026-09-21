'use client'

import { useEffect } from 'react'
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
 *
 * Se llama desde MUCHOS componentes (BottomNav, perfil, pin, soporte,
 * ModulePreferences...) — por eso la suscripción Realtime que lo
 * mantiene al día vive aparte, en useModulesRealtimeSync, montada una
 * sola vez a nivel global (ver useNotifications). Si viviera acá
 * adentro, cada componente que llama useModules() abriría su propio
 * canal Realtime duplicado al mismo topic.
 */
export function useModules() {
  const { userId } = useCurrentUser()
  const qc = useQueryClient()

  const { data: modules, isLoading } = useQuery({
    queryKey: ['modules', userId],
    queryFn: async () => {
      const supabase = createClient()
      const repo = new SupabaseModuleRepository(supabase)
      return repo.findEnabledForUser(userId ?? null)
    },
    // Antes tenía `enabled: !!userId` — sin sesión, la query ni corría,
    // así que isEnabled('login')/isEnabled('register') SIEMPRE daban
    // false para cualquiera que todavía no inició sesión (justo la
    // gente que necesita ver esas dos pantallas). Ahora corre siempre;
    // findEnabledForUser ya sabe resolver el estado global sin userId.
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

/**
 * Mantiene fresco el estado de módulos para TODOS los que llaman
 * useModules() en este cliente, sin que cada uno abra su propio canal.
 * Montar UNA vez de forma global (ver useNotifications).
 */
export function useModulesRealtimeSync(userId?: string | null) {
  const qc = useQueryClient()

  useEffect(() => {
    if (!userId) return
    const supabase = createClient()
    const queryKey = ['modules', userId]
    const channel = supabase
      .channel(`modules-live:${userId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'modules' }, () => {
        qc.invalidateQueries({ queryKey })
      })
      .on('postgres_changes', {
        event: '*', schema: 'public', table: 'user_module_settings',
        filter: `user_id=eq.${userId}`,
      }, () => {
        qc.invalidateQueries({ queryKey })
      })
      .subscribe()

    return () => { supabase.removeChannel(channel) }
  }, [userId, qc])
}
