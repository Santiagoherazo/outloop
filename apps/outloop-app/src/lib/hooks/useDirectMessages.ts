'use client'

import { useEffect, useState, useCallback, useRef } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { createClient } from '@/lib/supabase/client'
import { DirectMessage, Profile } from '@/types'
import { SupabaseNotificationRepository } from '@/modules/notifications/infrastructure/SupabaseNotificationRepository'
import { MarkNotificationsReadByData } from '@/modules/notifications/application'

/**
 * Marca `delivered_at` en los mensajes dirigidos a este usuario — es
 * lo que le falta al esquema para poder distinguir "enviado" de
 * "entregado" (antes solo existía `seen_at`, que solo se setea al
 * abrir ESE chat puntual; un mensaje podía estar entregado hace rato
 * y seguir mostrando un solo check porque el receptor no había
 * entrado a esa conversación en particular).
 *
 * Se monta UNA vez, a nivel global (ver useNotifications, que ya es
 * el punto de montaje único vía NotificationBell en el layout) — así
 * cubre CUALQUIER chat, no solo el que esté abierto en este momento:
 *
 * 1. Al montar: "pone al día" los mensajes que llegaron mientras el
 *    usuario no tenía la app abierta (por eso no los agarró el
 *    Realtime de abajo, que solo ve eventos mientras está conectado).
 * 2. Realtime: marca delivered_at apenas entra un mensaje nuevo,
 *    mientras la app sigue viva (foreground o background reciente,
 *    misma limitación que useLocalNotifications — no cubre la app
 *    completamente cerrada).
 */
export function useDmDeliveryTracker(userId?: string | null) {
  useEffect(() => {
    if (!userId) return
    const supabase = createClient()

    supabase
      .from('direct_messages')
      .update({ delivered_at: new Date().toISOString() })
      .eq('receiver_id', userId)
      .is('delivered_at', null)
      .then(({ error }) => {
        if (error) console.error('No se pudo marcar mensajes como entregados (catch-up):', error.message)
      })

    const channel = supabase
      .channel(`dm-delivery:${userId}`)
      .on('postgres_changes', {
        event: 'INSERT',
        schema: 'public',
        table: 'direct_messages',
        filter: `receiver_id=eq.${userId}`,
      }, (payload) => {
        const row = payload.new as { id: string }
        supabase
          .from('direct_messages')
          .update({ delivered_at: new Date().toISOString() })
          .eq('id', row.id)
          .is('delivered_at', null)
          .then(({ error }) => {
            if (error) console.error('No se pudo marcar mensaje como entregado:', error.message)
          })
      })
      .subscribe()

    return () => { supabase.removeChannel(channel) }
  }, [userId])
}

export function useConversations(userId?: string) {
  return useQuery({
    queryKey: ['conversations', userId],
    enabled: !!userId,
    staleTime: 15_000,
    queryFn: async (): Promise<{ friend: Profile; last_message: DirectMessage; unread: number }[]> => {
      const supabase = createClient()

      const { data, error } = await supabase
        .from('direct_messages')
        .select(`
          id, sender_id, receiver_id, content, media_type, media_url,
          expires_at, delivered_at, seen_at, created_at,
          sender:profiles!direct_messages_sender_id_fkey(id, display_name, avatar_url, is_local),
          receiver:profiles!direct_messages_receiver_id_fkey(id, display_name, avatar_url, is_local)
        `)
        .or(`sender_id.eq.${userId},receiver_id.eq.${userId}`)
        .order('created_at', { ascending: false })
        .limit(200)

      if (error) throw error

      const convMap = new Map<string, { friend: Profile; last_message: DirectMessage; unread: number }>()

      for (const msg of (data ?? []) as unknown as DirectMessage[]) {
        const isOwn = msg.sender_id === userId
        const friend = isOwn ? msg.receiver : msg.sender
        if (!friend) continue  // defensivo: descarta mensajes sin perfil adjunto

        if (!convMap.has(friend.id)) {
          convMap.set(friend.id, {
            friend,
            last_message: msg,
            unread: (!isOwn && !msg.seen_at) ? 1 : 0,
          })
        } else {
          const conv = convMap.get(friend.id)
          if (conv && !isOwn && !msg.seen_at) conv.unread++
        }
      }

      return Array.from(convMap.values()).sort(
        (a, b) => new Date(b.last_message.created_at).getTime() - new Date(a.last_message.created_at).getTime()
      )
    },
  })
}

export function useDirectMessages(myUserId?: string, friendId?: string) {
  const supabase = createClient()
  const qc = useQueryClient()
  const queryKey = ['dm', myUserId, friendId]

  const { data: messages = [], isLoading } = useQuery({
    queryKey,
    enabled: !!myUserId && !!friendId,
    staleTime: 5_000,
    queryFn: async (): Promise<DirectMessage[]> => {
      const { data, error } = await supabase
        .from('direct_messages')
        .select(`
          id, sender_id, receiver_id, content, media_url, media_type,
          expires_at, delivered_at, seen_at, created_at,
          sender:profiles!direct_messages_sender_id_fkey(id, display_name, avatar_url, is_local)
        `)
        .or(
          `and(sender_id.eq.${myUserId},receiver_id.eq.${friendId}),and(sender_id.eq.${friendId},receiver_id.eq.${myUserId})`
        )
        .order('created_at', { ascending: true })
        .limit(100)

      if (error) throw error

      const typed = (data ?? []) as unknown as DirectMessage[]

      const unread = typed
        .filter((m) => m.receiver_id === myUserId && !m.seen_at)
        .map((m) => m.id)

      if (unread.length > 0) {
        supabase
          .from('direct_messages')
          .update({ seen_at: new Date().toISOString() })
          .in('id', unread)
          .then(() => {
            qc.invalidateQueries({ queryKey: ['conversations', myUserId] })
            // Antes esto se quedaba desconectado de la campana: el
            // chat se marcaba visto, pero la notificación de "Fulano
            // te escribió" seguía apareciendo sin leer ahí. `friendId`
            // matchea contra el `sender_id` que guarda el trigger
            // notify_new_direct_message (ver setup.sql/reset.sql).
            if (friendId) {
              const repo = new SupabaseNotificationRepository(supabase)
              new MarkNotificationsReadByData(repo)
                .execute(myUserId as string, 'sender_id', friendId)
                .then(() => qc.invalidateQueries({ queryKey: ['notifications', myUserId] }))
                .catch((err) => console.error('No se pudo sincronizar la campana con el chat:', err))
            }
          })
      }

      return typed
    },
  })

  useEffect(() => {
    if (!myUserId || !friendId) return

    const channel = supabase
      .channel(`dm:${[myUserId, friendId].sort().join('-')}`)
      .on('postgres_changes', {
        event: '*',
        schema: 'public',
        table: 'direct_messages',
        filter: `receiver_id=eq.${myUserId}`,
      }, () => {
        qc.invalidateQueries({ queryKey })
        qc.invalidateQueries({ queryKey: ['conversations', myUserId] })
      })
      .subscribe()

    return () => { supabase.removeChannel(channel) }
  }, [myUserId, friendId]) // eslint-disable-line react-hooks/exhaustive-deps

  return { messages, isLoading }
}

export function useSendDirectMessage() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({
      receiverId,
      content,
      mediaUrl,
      mediaType,
      ephemeral,        // true = expira en 24h (snap)
    }: {
      receiverId: string
      content?: string
      mediaUrl?: string
      mediaType?: 'image' | 'video' | 'audio'
      ephemeral?: boolean
    }) => {
      const supabase = createClient()
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) throw new Error('No autenticado')

      const { error } = await supabase.from('direct_messages').insert({
        sender_id: user.id,
        receiver_id: receiverId,
        content: content ?? null,
        media_url: mediaUrl ?? null,
        media_type: mediaType ?? null,
        expires_at: ephemeral
          ? new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString()
          : null,
      })
      if (error) throw new Error(error.message)
    },
    onSuccess: (_, { receiverId }) => {
      qc.invalidateQueries({ queryKey: ['dm'] })
      qc.invalidateQueries({ queryKey: ['conversations'] })
    },
  })
}

const MAX_DM_MEDIA_BYTES = 15 * 1024 * 1024 // 15MB
const ALLOWED_DM_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'video/mp4', 'video/quicktime', 'audio/webm', 'audio/mp4', 'audio/mpeg']

// Whitelist de extensiones — antes se tomaba lo que viniera después del
// último punto en file.name sin validar (`file.name.split('.').pop()`).
// No era explotable como path traversal real (el prefijo `dm/{uid}/` ya
// lo fija el propio auth.uid(), la policy de storage no deja escribir
// fuera de ahí), pero es higiene de input floja — ver checklist de
// lanzamiento, sección 10.
const EXT_BY_MIME: Record<string, string> = {
  'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp',
  'video/mp4': 'mp4', 'video/quicktime': 'mov',
  'audio/webm': 'webm', 'audio/mp4': 'm4a', 'audio/mpeg': 'mp3',
}

export function useUploadDmMedia() {
  const [progress, setProgress] = useState(0)
  const [uploading, setUploading] = useState(false)

  // Devuelve el PATH dentro del bucket, no una URL pública — el bucket
  // `dm-media` es privado (ver supabase/migrations/setup.sql, checklist
  // de lanzamiento sección 0). Leer el archivo después requiere pedir
  // una signed URL de corta duración vía useSignedDmMediaUrl(path), no
  // armar un link público fijo.
  const upload = useCallback(async (file: File, senderId: string): Promise<{ path: string; type: 'image' | 'video' | 'audio' }> => {
    if (!ALLOWED_DM_TYPES.includes(file.type)) {
      throw new Error('Formato no soportado.')
    }
    if (file.size > MAX_DM_MEDIA_BYTES) {
      throw new Error(`El archivo es muy pesado (máx. ${Math.round(MAX_DM_MEDIA_BYTES / 1024 / 1024)}MB).`)
    }

    const supabase = createClient()
    setUploading(true)
    setProgress(0)

    const ext = EXT_BY_MIME[file.type] ?? 'bin'
    const path = `dm/${senderId}/${Date.now()}-${Math.random().toString(36).slice(2)}.${ext}`
    const type = file.type.startsWith('video') ? 'video'
      : file.type.startsWith('audio') ? 'audio'
      : 'image'

    const { error } = await supabase.storage
      .from('dm-media')
      .upload(path, file, { cacheControl: '3600', upsert: false, contentType: file.type })

    setUploading(false)
    if (error) {
      throw new Error(error.message)
    }
    setProgress(100)

    return { path, type }
  }, [])

  return { upload, uploading, progress }
}

const SIGNED_URL_TTL_SECONDS = 60 * 60 // 1h — de sobra para ver el chat de una sentada; se re-pide sola si expira mientras tanto.

/**
 * Resuelve el path guardado en `direct_messages.media_url` a una signed
 * URL de corta duración. El bucket `dm-media` es privado — no existe
 * más una URL fija que sirva para siempre, así que esto se pide cada
 * vez que se renderiza el mensaje (con cache de react-query para no
 * repetir la llamada en cada re-render).
 */
export function useSignedDmMediaUrl(path: string | null | undefined) {
  return useQuery({
    queryKey: ['dm-media-signed-url', path],
    enabled: !!path,
    staleTime: (SIGNED_URL_TTL_SECONDS - 300) * 1000, // se refresca antes de que la firma expire
    queryFn: async (): Promise<string | null> => {
      if (!path) return null
      // Mensajes viejos, de antes de este cambio, todavía pueden tener
      // guardada la URL pública completa en vez del path — si ya
      // empieza con http, se usa tal cual (va a fallar igual si el
      // bucket ya se puso privado, pero no rompe el tipo del dato).
      if (path.startsWith('http')) return path

      const supabase = createClient()
      const { data, error } = await supabase.storage
        .from('dm-media')
        .createSignedUrl(path, SIGNED_URL_TTL_SECONDS)

      if (error) {
        console.error('No se pudo generar signed URL para dm-media:', error.message)
        return null
      }
      return data.signedUrl
    },
  })
}
