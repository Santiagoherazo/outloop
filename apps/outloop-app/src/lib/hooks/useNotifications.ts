'use client'

import { useEffect } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { createClient } from '@/lib/supabase/client'
import { SupabaseNotificationRepository } from '@/modules/notifications/infrastructure/SupabaseNotificationRepository'
import {
  ListMyNotifications,
  MarkNotificationRead,
  MarkAllNotificationsRead,
  MarkNotificationsReadByData,
} from '@/modules/notifications/application'
import { useCurrentUser } from './useAuth'
import { useLocalNotifications } from './useLocalNotifications'
import { usePushRegistration } from './usePushRegistration'
import { useDmDeliveryTracker } from './useDirectMessages'
import { useModulesRealtimeSync } from './useModules'

/**
 * Lista + no-leídas del usuario logueado. Se refresca sola por
 * Realtime (INSERT en `notifications` o cambios en `notification_reads`
 * del propio usuario) además del staleTime normal — así el badge no
 * depende de que el usuario reabra la pantalla.
 */
export function useNotifications() {
  const { userId } = useCurrentUser()
  const { notify } = useLocalNotifications()
  usePushRegistration(userId)
  useDmDeliveryTracker(userId)
  useModulesRealtimeSync(userId)
  const qc = useQueryClient()
  const queryKey = ['notifications', userId]

  const { data: notifications = [], isLoading } = useQuery({
    queryKey,
    queryFn: async () => {
      const supabase = createClient()
      const repo = new SupabaseNotificationRepository(supabase)
      return new ListMyNotifications(repo).execute(userId as string)
    },
    enabled: !!userId,
    staleTime: 30_000,
  })

  const unreadCount = notifications.filter((n) => !n.read).length

  const markRead = useMutation({
    mutationFn: async (notificationId: string) => {
      const supabase = createClient()
      const repo = new SupabaseNotificationRepository(supabase)
      await new MarkNotificationRead(repo).execute(notificationId, userId as string)
    },
    onSuccess: () => qc.invalidateQueries({ queryKey }),
  })

  const markAllRead = useMutation({
    mutationFn: async () => {
      const supabase = createClient()
      const repo = new SupabaseNotificationRepository(supabase)
      await new MarkAllNotificationsRead(repo).execute(userId as string)
    },
    onSuccess: () => qc.invalidateQueries({ queryKey }),
  })

  // Para sincronizar la campana con la acción real que resuelve una
  // notificación (abrir el chat, aceptar/rechazar solicitud, responder
  // invitación) — ver useDirectMessages/useFriends. `mutate` en vez de
  // `mutateAsync` en la mayoría de los usos porque es un side-effect
  // de "mejor esfuerzo": si falla, la notificación sigue apareciendo
  // sin leer, que es un problema menor comparado con bloquear la
  // acción principal (mandar el mensaje, aceptar la solicitud) por un
  // error acá.
  const markReadByData = useMutation({
    mutationFn: async ({ matchKey, matchValue }: { matchKey: string; matchValue: string }) => {
      const supabase = createClient()
      const repo = new SupabaseNotificationRepository(supabase)
      await new MarkNotificationsReadByData(repo).execute(userId as string, matchKey, matchValue)
    },
    onSuccess: () => qc.invalidateQueries({ queryKey }),
  })

  useEffect(() => {
    if (!userId) return
    const supabase = createClient()

    const channel = supabase
      .channel(`notifications:${userId}`)
      .on(
        'postgres_changes',
        // Antes esto escuchaba TODOS los inserts de `notifications`
        // sin filtro — cada notificación de CUALQUIER usuario
        // invalidaba la query de todo el mundo conectado (funcionaba
        // porque la query en sí sí filtra por destinatario, pero
        // desperdiciaba una recarga por cada notificación ajena). El
        // filtro server-side de acá evita ese ruido, y de paso deja
        // el payload.new con los datos correctos para la
        // notificación local del punto siguiente.
        { event: 'INSERT', schema: 'public', table: 'notifications', filter: `target_user_id=eq.${userId}` },
        (payload) => {
          qc.invalidateQueries({ queryKey })
          const row = payload.new as { title?: string; body?: string }
          if (row?.title) notify(row.title, row.body ?? '')
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'notification_reads', filter: `user_id=eq.${userId}` },
        () => qc.invalidateQueries({ queryKey })
      )
      .subscribe()

    return () => { supabase.removeChannel(channel) }
  }, [userId]) // eslint-disable-line react-hooks/exhaustive-deps

  return { notifications, unreadCount, isLoading, markRead, markAllRead, markReadByData }
}
