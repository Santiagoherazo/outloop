'use client'

import { useEffect, useState, useCallback, useRef } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { createClient } from '@/lib/supabase/client'
import { DirectMessage, Profile } from '@/types'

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
          expires_at, seen_at, created_at,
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
          expires_at, seen_at, created_at,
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
          .then(() => qc.invalidateQueries({ queryKey: ['conversations', myUserId] }))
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

export function useUploadDmMedia() {
  const [progress, setProgress] = useState(0)
  const [uploading, setUploading] = useState(false)

  const upload = useCallback(async (file: File, senderId: string): Promise<{ url: string; type: 'image' | 'video' | 'audio' }> => {
    if (!ALLOWED_DM_TYPES.includes(file.type)) {
      throw new Error('Formato no soportado.')
    }
    if (file.size > MAX_DM_MEDIA_BYTES) {
      throw new Error(`El archivo es muy pesado (máx. ${Math.round(MAX_DM_MEDIA_BYTES / 1024 / 1024)}MB).`)
    }

    const supabase = createClient()
    setUploading(true)
    setProgress(0)

    const ext = file.name.split('.').pop() ?? 'bin'
    const path = `dm/${senderId}/${Date.now()}-${Math.random().toString(36).slice(2)}.${ext}`
    const type = file.type.startsWith('video') ? 'video'
      : file.type.startsWith('audio') ? 'audio'
      : 'image'

    const { error } = await supabase.storage
      .from('dm-media')
      .upload(path, file, { cacheControl: '3600', upsert: false })

    if (error) {
      setUploading(false)
      throw new Error(error.message)
    }

    const { data } = supabase.storage.from('dm-media').getPublicUrl(path)
    setUploading(false)
    setProgress(100)

    return { url: data.publicUrl, type }
  }, [])

  return { upload, uploading, progress }
}
