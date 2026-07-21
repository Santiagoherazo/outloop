'use client'

import { useEffect } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { createClient } from '@/lib/supabase/client'
import { SupabaseNotificationRepository } from '@/modules/notifications/infrastructure/SupabaseNotificationRepository'
import {
  ListMyNotifications,
  MarkNotificationRead,
  MarkAllNotificationsRead,
} from '@/modules/notifications/application'
import { useCurrentUser } from './useAuth'

/**
 * Lista + no-leídas del usuario logueado. Se refresca sola por
 * Realtime (INSERT en `notifications` o cambios en `notification_reads`
 * del propio usuario) además del staleTime normal — así el badge no
 * depende de que el usuario reabra la pantalla.
 */
export function useNotifications() {
  const { userId } = useCurrentUser()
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

  useEffect(() => {
    if (!userId) return
    const supabase = createClient()

    const channel = supabase
      .channel(`notifications:${userId}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'notifications' }, () => {
        qc.invalidateQueries({ queryKey })
      })
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'notification_reads', filter: `user_id=eq.${userId}` },
        () => qc.invalidateQueries({ queryKey })
      )
      .subscribe()

    return () => { supabase.removeChannel(channel) }
  }, [userId]) // eslint-disable-line react-hooks/exhaustive-deps

  return { notifications, unreadCount, isLoading, markRead, markAllRead }
}
