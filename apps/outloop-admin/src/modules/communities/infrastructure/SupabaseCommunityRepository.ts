import type { SupabaseClient } from '@supabase/supabase-js'
import type {
  ICommunityRepository, ICommunityMemberRepository, Community, CommunityStatus,
  CommunityMember, CommunityMemberRole,
} from '@outloop/domain'

type Row = Record<string, unknown>

function toCommunity(row: Row): Community {
  const creator = row.creator as Row | null
  const members = row.community_members as { count: number }[] | undefined
  return {
    id: row.id as string,
    name: row.name as string,
    description: (row.description as string) ?? null,
    categoryKey: (row.category_key as string) ?? null,
    emoji: (row.emoji as string) ?? '✨',
    status: row.status as CommunityStatus,
    rejectionReason: (row.rejection_reason as string) ?? null,
    capacity: (row.capacity as number) ?? null,
    city: (row.city as string) ?? null,
    creatorId: row.creator_id as string,
    creatorName: creator?.display_name as string ?? null,
    memberCount: members?.[0]?.count ?? 0,
    approvedBy: (row.approved_by as string) ?? null,
    approvedAt: (row.approved_at as string) ?? null,
    createdAt: row.created_at as string,
    updatedAt: (row.updated_at as string) ?? null,
  }
}

const SELECT = `*, creator:profiles!communities_creator_id_fkey(display_name), community_members(count)`

export class SupabaseCommunityRepository implements ICommunityRepository {
  constructor(private readonly supabase: SupabaseClient) {}

  async findAll(filters?: { status?: CommunityStatus }): Promise<Community[]> {
    let query = this.supabase.from('communities').select(SELECT)
    if (filters?.status) query = query.eq('status', filters.status)
    const { data, error } = await query.order('created_at', { ascending: false })
    if (error) throw new Error(error.message)
    return (data ?? []).map(toCommunity)
  }

  async findById(id: string): Promise<Community | null> {
    const { data, error } = await this.supabase.from('communities').select(SELECT).eq('id', id).maybeSingle()
    if (error) throw new Error(error.message)
    return data ? toCommunity(data) : null
  }

  async create(input: {
    name: string
    description?: string | null
    categoryKey?: string | null
    emoji?: string
    capacity?: number | null
    city?: string | null
    creatorId: string
  }): Promise<void> {
    const { error } = await this.supabase.from('communities').insert({
      name: input.name,
      description: input.description ?? null,
      category_key: input.categoryKey ?? null,
      emoji: input.emoji ?? '✨',
      capacity: input.capacity ?? null,
      city: input.city ?? null,
      creator_id: input.creatorId,
      status: 'pending',
    })
    if (error) throw new Error(error.message)
  }

  async update(id: string, updates: Partial<{
    name: string
    description: string | null
    categoryKey: string | null
    emoji: string
    capacity: number | null
  }>): Promise<void> {
    const mapped: Row = { updated_at: new Date().toISOString() }
    if (updates.name !== undefined) mapped.name = updates.name
    if (updates.description !== undefined) mapped.description = updates.description
    if (updates.categoryKey !== undefined) mapped.category_key = updates.categoryKey
    if (updates.emoji !== undefined) mapped.emoji = updates.emoji
    if (updates.capacity !== undefined) mapped.capacity = updates.capacity

    const { error } = await this.supabase.from('communities').update(mapped).eq('id', id)
    if (error) throw new Error(error.message)
  }

  async approve(id: string, approvedBy: string): Promise<void> {
    const { error } = await this.supabase
      .from('communities')
      .update({ status: 'approved', approved_by: approvedBy, rejection_reason: null })
      .eq('id', id)
    if (error) throw new Error(error.message)
  }

  async reject(id: string, approvedBy: string, reason?: string | null): Promise<void> {
    const { error } = await this.supabase
      .from('communities')
      .update({ status: 'rejected', approved_by: approvedBy, rejection_reason: reason ?? null })
      .eq('id', id)
    if (error) throw new Error(error.message)
  }

  async delete(id: string): Promise<void> {
    const { error } = await this.supabase.from('communities').delete().eq('id', id)
    if (error) throw new Error(error.message)
  }
}

function toMember(row: Row): CommunityMember {
  const profile = row.profile as Row | null
  return {
    communityId: row.community_id as string,
    userId: row.user_id as string,
    userName: (profile?.display_name as string) ?? null,
    userAvatarUrl: (profile?.avatar_url as string) ?? null,
    role: row.role as CommunityMemberRole,
    joinedAt: row.joined_at as string,
  }
}

export class SupabaseCommunityMemberRepository implements ICommunityMemberRepository {
  constructor(private readonly supabase: SupabaseClient) {}

  async findByCommunity(communityId: string): Promise<CommunityMember[]> {
    const { data, error } = await this.supabase
      .from('community_members')
      .select('*, profile:profiles(display_name, avatar_url)')
      .eq('community_id', communityId)
      .order('joined_at', { ascending: true })
    if (error) throw new Error(error.message)
    return (data ?? []).map(toMember)
  }

  async add(communityId: string, userId: string, role: CommunityMemberRole = 'member'): Promise<void> {
    const { error } = await this.supabase
      .from('community_members')
      .upsert({ community_id: communityId, user_id: userId, role }, { onConflict: 'community_id,user_id' })
    if (error) throw new Error(error.message)
  }

  async remove(communityId: string, userId: string): Promise<void> {
    const { error } = await this.supabase
      .from('community_members')
      .delete()
      .eq('community_id', communityId)
      .eq('user_id', userId)
    if (error) throw new Error(error.message)
  }
}
