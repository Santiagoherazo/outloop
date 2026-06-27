'use client'

import { useEffect, useRef } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { createClient } from '@/lib/supabase/client'
import { FriendLocation } from '@/types'

// ─── Leer ubicaciones de amigos (realtime) ────────────────────────
export function useFriendLocations(myUserId?: string) {
  const supabase = createClient()
  const qc = useQueryClient()
  const queryKey = ['friend-locations', myUserId]

  const { data: locations = [] } = useQuery({
    queryKey,
    enabled: !!myUserId,
    staleTime: 10_000,
    queryFn: async (): Promise<FriendLocation[]> => {
      const { data, error } = await supabase
        .from('friend_locations')
        .select(`
          user_id, lat, lng, sharing_with, updated_at,
          profile:profiles!friend_locations_user_id_fkey(id, display_name, avatar_url, is_local)
        `)
        .contains('sharing_with', [myUserId!])

      if (error) throw error
      return (data ?? []) as unknown as FriendLocation[]
    },
  })

  // Realtime
  useEffect(() => {
    if (!myUserId) return
    const channel = supabase
      .channel(`friend-locations:${myUserId}`)
      .on('postgres_changes', {
        event: '*',
        schema: 'public',
        table: 'friend_locations',
      }, () => qc.invalidateQueries({ queryKey }))
      .subscribe()
    return () => { supabase.removeChannel(channel) }
  }, [myUserId]) // eslint-disable-line react-hooks/exhaustive-deps

  return locations
}

// ─── Publicar / actualizar mi ubicación ──────────────────────────
export function useShareLocation() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({
      lat, lng, friendIds,
    }: { lat: number; lng: number; friendIds: string[] }) => {
      const supabase = createClient()
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) throw new Error('No autenticado')

      const { error } = await supabase.from('friend_locations').upsert({
        user_id: user.id,
        lat,
        lng,
        sharing_with: friendIds,
        updated_at: new Date().toISOString(),
      }, { onConflict: 'user_id' })

      if (error) throw new Error(error.message)
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['friend-locations'] }),
  })
}

// ─── Dejar de compartir ubicación ────────────────────────────────
export function useStopSharingLocation() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async () => {
      const supabase = createClient()
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) throw new Error('No autenticado')
      await supabase.from('friend_locations')
        .upsert({ user_id: user.id, lat: 0, lng: 0, sharing_with: [] }, { onConflict: 'user_id' })
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['friend-locations'] }),
  })
}

// ─── Auto-compartir ubicación mientras está activo ─────────────────
export function useAutoShareLocation(myUserId?: string, friendIds?: string[]) {
  const shareLocation = useShareLocation()
  const watchRef = useRef<number | null>(null)

  useEffect(() => {
    if (!myUserId || !friendIds?.length) return
    if (!navigator.geolocation) return

    watchRef.current = navigator.geolocation.watchPosition(
      (pos) => {
        shareLocation.mutate({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          friendIds: friendIds!,
        })
      },
      (err) => console.warn('Location share error:', err),
      { enableHighAccuracy: true, maximumAge: 15_000 }
    )

    return () => {
      if (watchRef.current !== null) {
        navigator.geolocation.clearWatch(watchRef.current)
      }
    }
  }, [myUserId, JSON.stringify(friendIds)]) // eslint-disable-line react-hooks/exhaustive-deps
}
