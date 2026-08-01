'use client'

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { createClient } from '@/lib/supabase/client'

export interface Community {
  id: string
  name: string
  description: string | null
  category_key: string | null
  emoji: string
  status: 'pending' | 'approved' | 'rejected'
  rejection_reason: string | null
  capacity: number | null
  city: string | null
  creator_id: string
  created_at: string
  member_count: number
  is_member?: boolean
}

type Row = Record<string, unknown>

function mapRow(row: Row, userId?: string): Community {
  const members = (row.community_members ?? []) as { user_id: string }[]
  return {
    id: row.id as string,
    name: row.name as string,
    description: (row.description as string) ?? null,
    category_key: (row.category_key as string) ?? null,
    emoji: row.emoji as string,
    status: row.status as Community['status'],
    rejection_reason: (row.rejection_reason as string) ?? null,
    capacity: (row.capacity as number) ?? null,
    city: (row.city as string) ?? null,
    creator_id: row.creator_id as string,
    created_at: row.created_at as string,
    member_count: members.length,
    is_member: userId ? members.some((m) => m.user_id === userId) : false,
  }
}

const SELECT = '*, community_members(user_id)'

/** Comunidades aprobadas y activas — lo que ve cualquiera al descubrir hobbies. */
export function useCommunities(userId?: string, city?: string) {
  return useQuery({
    queryKey: ['communities', 'approved', city],
    queryFn: async () => {
      const supabase = createClient()
      let query = supabase.from('communities').select(SELECT).eq('status', 'approved')
      if (city) query = query.eq('city', city)
      const { data, error } = await query.order('created_at', { ascending: false })
      if (error) throw error
      return (data ?? []).map((r) => mapRow(r, userId))
    },
    staleTime: 30_000,
  })
}

/** Mis comunidades: donde soy miembro, más mis propuestas pendientes/rechazadas. */
export function useMyCommunities(userId?: string) {
  return useQuery({
    queryKey: ['communities', 'mine', userId],
    queryFn: async () => {
      const supabase = createClient()
      const { data, error } = await supabase
        .from('communities')
        .select(SELECT)
        .or(`creator_id.eq.${userId},community_members.user_id.eq.${userId}`)
        .order('created_at', { ascending: false })
      if (error) throw error
      return (data ?? []).map((r) => mapRow(r, userId))
    },
    enabled: !!userId,
    staleTime: 15_000,
  })
}

export function useProposeCommunity() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (input: {
      name: string
      description?: string
      categoryKey?: string | null
      emoji?: string
      capacity?: number | null
      city?: string | null
      creatorId: string
    }) => {
      const supabase = createClient()
      const { error } = await supabase.from('communities').insert({
        name: input.name,
        description: input.description ?? null,
        category_key: input.categoryKey ?? null,
        emoji: input.emoji ?? '✨',
        capacity: input.capacity ?? null,
        city: input.city ?? null,
        creator_id: input.creatorId,
        status: 'pending',
      })
      if (error) throw error
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['communities'] }),
  })
}

export function useJoinCommunity() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ communityId, userId }: { communityId: string; userId: string }) => {
      const supabase = createClient()
      const { error } = await supabase.from('community_members').insert({ community_id: communityId, user_id: userId })
      if (error) throw error
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['communities'] }),
  })
}

export function useLeaveCommunity() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ communityId, userId }: { communityId: string; userId: string }) => {
      const supabase = createClient()
      const { error } = await supabase
        .from('community_members')
        .delete()
        .eq('community_id', communityId)
        .eq('user_id', userId)
      if (error) throw error
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['communities'] }),
  })
}
