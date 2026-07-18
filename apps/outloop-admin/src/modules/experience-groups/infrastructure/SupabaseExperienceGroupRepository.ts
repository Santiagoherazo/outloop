import type { SupabaseClient } from '@supabase/supabase-js'
import type { IExperienceGroupRepository, IGroupMembershipRepository, ExperienceGroup, GroupMembership } from '@outloop/domain'

function toGroup(row: Record<string, unknown>, memberCount = 0): ExperienceGroup {
  const venue = row.venues as { name?: string } | null
  return {
    id: row.id as string,
    title: row.title as string,
    description: (row.description as string) ?? null,
    venueId: (row.venue_id as string) ?? null,
    venueName: venue?.name ?? null,
    cadence: row.cadence as ExperienceGroup['cadence'],
    weekday: (row.weekday as number) ?? null,
    meetingTime: (row.meeting_time as string) ?? null,
    capacity: (row.capacity as number) ?? 0,
    priceCents: (row.price_cents as number) ?? 0,
    currency: (row.currency as string) ?? 'COP',
    memberCount,
    active: (row.active as boolean) ?? false,
    createdAt: (row.created_at as string) ?? '',
    updatedAt: (row.updated_at as string) ?? null,
  }
}

export class SupabaseExperienceGroupRepository implements IExperienceGroupRepository {
  constructor(private readonly supabase: SupabaseClient) {}

  private async memberCounts(): Promise<Record<string, number>> {
    const { data } = await this.supabase
      .from('group_memberships')
      .select('group_id')
      .eq('status', 'active')
    const counts: Record<string, number> = {}
    for (const row of data ?? []) {
      counts[row.group_id] = (counts[row.group_id] ?? 0) + 1
    }
    return counts
  }

  async findAll(): Promise<ExperienceGroup[]> {
    const [{ data, error }, counts] = await Promise.all([
      this.supabase.from('experience_groups').select('*, venues:venue_id(name)').order('created_at', { ascending: false }),
      this.memberCounts(),
    ])
    if (error) throw new Error(error.message)
    return (data ?? []).map((row) => toGroup(row, counts[row.id as string] ?? 0))
  }

  async findById(id: string): Promise<ExperienceGroup | null> {
    const { data, error } = await this.supabase.from('experience_groups').select('*, venues:venue_id(name)').eq('id', id).maybeSingle()
    if (error) throw new Error(error.message)
    if (!data) return null
    const counts = await this.memberCounts()
    return toGroup(data, counts[id] ?? 0)
  }

  async create(input: Parameters<IExperienceGroupRepository['create']>[0]): Promise<void> {
    const { error } = await this.supabase.from('experience_groups').insert({
      title: input.title,
      description: input.description ?? null,
      venue_id: input.venueId ?? null,
      cadence: input.cadence,
      weekday: input.weekday ?? null,
      meeting_time: input.meetingTime ?? null,
      capacity: input.capacity,
      price_cents: input.priceCents,
      currency: input.currency ?? 'COP',
      active: input.active ?? true,
    })
    if (error) throw new Error(error.message)
  }

  async update(id: string, updates: Parameters<IExperienceGroupRepository['update']>[1]): Promise<void> {
    const mapped: Record<string, unknown> = { updated_at: new Date().toISOString() }
    if (updates.title !== undefined) mapped.title = updates.title
    if (updates.description !== undefined) mapped.description = updates.description
    if (updates.venueId !== undefined) mapped.venue_id = updates.venueId
    if (updates.cadence !== undefined) mapped.cadence = updates.cadence
    if (updates.weekday !== undefined) mapped.weekday = updates.weekday
    if (updates.meetingTime !== undefined) mapped.meeting_time = updates.meetingTime
    if (updates.capacity !== undefined) mapped.capacity = updates.capacity
    if (updates.priceCents !== undefined) mapped.price_cents = updates.priceCents
    if (updates.currency !== undefined) mapped.currency = updates.currency
    if (updates.active !== undefined) mapped.active = updates.active

    const { error } = await this.supabase.from('experience_groups').update(mapped).eq('id', id)
    if (error) throw new Error(error.message)
  }

  async delete(id: string): Promise<void> {
    const { error } = await this.supabase.from('experience_groups').delete().eq('id', id)
    if (error) throw new Error(error.message)
  }
}

function toMembership(row: Record<string, unknown>): GroupMembership {
  const group = row.experience_groups as { title?: string } | null
  const profile = row.profiles as { display_name?: string } | null
  return {
    id: row.id as string,
    groupId: row.group_id as string,
    groupTitle: group?.title ?? null,
    userId: row.user_id as string,
    userName: profile?.display_name ?? null,
    status: row.status as GroupMembership['status'],
    joinedAt: (row.joined_at as string) ?? '',
    canceledAt: (row.canceled_at as string) ?? null,
    notes: (row.notes as string) ?? null,
    createdAt: (row.created_at as string) ?? '',
  }
}

export class SupabaseGroupMembershipRepository implements IGroupMembershipRepository {
  constructor(private readonly supabase: SupabaseClient) {}

  private baseSelect() {
    return this.supabase.from('group_memberships').select('*, experience_groups:group_id(title), profiles:user_id(display_name)')
  }

  async findAll(): Promise<GroupMembership[]> {
    const { data, error } = await this.baseSelect().order('created_at', { ascending: false })
    if (error) throw new Error(error.message)
    return (data ?? []).map((row) => toMembership(row as Record<string, unknown>))
  }

  async findByGroup(groupId: string): Promise<GroupMembership[]> {
    const { data, error } = await this.baseSelect().eq('group_id', groupId).order('created_at', { ascending: false })
    if (error) throw new Error(error.message)
    return (data ?? []).map((row) => toMembership(row as Record<string, unknown>))
  }

  async create(input: Parameters<IGroupMembershipRepository['create']>[0]): Promise<void> {
    const { error } = await this.supabase.from('group_memberships').insert({
      group_id: input.groupId,
      user_id: input.userId,
      notes: input.notes ?? null,
      created_by: input.createdBy ?? null,
    })
    if (error) throw new Error(error.message)
  }

  async cancel(id: string): Promise<void> {
    const { error } = await this.supabase
      .from('group_memberships')
      .update({ status: 'canceled', canceled_at: new Date().toISOString() })
      .eq('id', id)
    if (error) throw new Error(error.message)
  }
}
