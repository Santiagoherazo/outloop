import type { SupabaseClient } from '@supabase/supabase-js'
import type { IExperienceRepository, IExperienceBookingRepository, Experience, ExperienceBooking } from '@outloop/domain'

function toExperience(row: Record<string, unknown>, bookedCount = 0): Experience {
  const venue = row.venues as { name?: string } | null
  return {
    id: row.id as string,
    title: row.title as string,
    description: (row.description as string) ?? null,
    venueId: (row.venue_id as string) ?? null,
    venueName: venue?.name ?? null,
    format: row.format as Experience['format'],
    priceIndividualCents: (row.price_individual_cents as number) ?? 0,
    priceGroupCents: (row.price_group_cents as number) ?? null,
    groupMinSize: (row.group_min_size as number) ?? 2,
    capacity: (row.capacity as number) ?? 0,
    bookedCount,
    startsAt: (row.starts_at as string) ?? '',
    endsAt: (row.ends_at as string) ?? null,
    active: (row.active as boolean) ?? false,
    createdAt: (row.created_at as string) ?? '',
    updatedAt: (row.updated_at as string) ?? null,
  }
}

export class SupabaseExperienceRepository implements IExperienceRepository {
  constructor(private readonly supabase: SupabaseClient) {}

  private async bookedCounts(): Promise<Record<string, number>> {
    const { data } = await this.supabase
      .from('experience_bookings')
      .select('experience_id, party_size')
      .in('status', ['pending', 'confirmed'])
    const counts: Record<string, number> = {}
    for (const row of data ?? []) {
      counts[row.experience_id] = (counts[row.experience_id] ?? 0) + (row.party_size ?? 1)
    }
    return counts
  }

  async findAll(): Promise<Experience[]> {
    const [{ data, error }, counts] = await Promise.all([
      this.supabase.from('experiences').select('*, venues:venue_id(name)').order('starts_at', { ascending: true }),
      this.bookedCounts(),
    ])
    if (error) throw new Error(error.message)
    return (data ?? []).map((row) => toExperience(row, counts[row.id as string] ?? 0))
  }

  async findById(id: string): Promise<Experience | null> {
    const { data, error } = await this.supabase.from('experiences').select('*, venues:venue_id(name)').eq('id', id).maybeSingle()
    if (error) throw new Error(error.message)
    if (!data) return null
    const counts = await this.bookedCounts()
    return toExperience(data, counts[id] ?? 0)
  }

  async create(input: Parameters<IExperienceRepository['create']>[0]): Promise<void> {
    const { error } = await this.supabase.from('experiences').insert({
      title: input.title,
      description: input.description ?? null,
      venue_id: input.venueId ?? null,
      format: input.format,
      price_individual_cents: input.priceIndividualCents,
      price_group_cents: input.priceGroupCents ?? null,
      group_min_size: input.groupMinSize ?? 2,
      capacity: input.capacity,
      starts_at: input.startsAt,
      ends_at: input.endsAt ?? null,
      active: input.active ?? true,
    })
    if (error) throw new Error(error.message)
  }

  async update(id: string, updates: Parameters<IExperienceRepository['update']>[1]): Promise<void> {
    const mapped: Record<string, unknown> = { updated_at: new Date().toISOString() }
    if (updates.title !== undefined) mapped.title = updates.title
    if (updates.description !== undefined) mapped.description = updates.description
    if (updates.venueId !== undefined) mapped.venue_id = updates.venueId
    if (updates.format !== undefined) mapped.format = updates.format
    if (updates.priceIndividualCents !== undefined) mapped.price_individual_cents = updates.priceIndividualCents
    if (updates.priceGroupCents !== undefined) mapped.price_group_cents = updates.priceGroupCents
    if (updates.groupMinSize !== undefined) mapped.group_min_size = updates.groupMinSize
    if (updates.capacity !== undefined) mapped.capacity = updates.capacity
    if (updates.startsAt !== undefined) mapped.starts_at = updates.startsAt
    if (updates.endsAt !== undefined) mapped.ends_at = updates.endsAt
    if (updates.active !== undefined) mapped.active = updates.active

    const { error } = await this.supabase.from('experiences').update(mapped).eq('id', id)
    if (error) throw new Error(error.message)
  }

  async delete(id: string): Promise<void> {
    const { error } = await this.supabase.from('experiences').delete().eq('id', id)
    if (error) throw new Error(error.message)
  }
}

function toBooking(row: Record<string, unknown>): ExperienceBooking {
  const experience = row.experiences as { title?: string } | null
  const profile = row.profiles as { display_name?: string } | null
  return {
    id: row.id as string,
    experienceId: row.experience_id as string,
    experienceTitle: experience?.title ?? null,
    bookingType: row.booking_type as ExperienceBooking['bookingType'],
    userId: row.user_id as string,
    userName: profile?.display_name ?? null,
    partySize: (row.party_size as number) ?? 1,
    amountCents: (row.amount_cents as number) ?? 0,
    status: row.status as ExperienceBooking['status'],
    paymentMethod: (row.payment_method as string) ?? 'manual',
    notes: (row.notes as string) ?? null,
    createdAt: (row.created_at as string) ?? '',
  }
}

export class SupabaseExperienceBookingRepository implements IExperienceBookingRepository {
  constructor(private readonly supabase: SupabaseClient) {}

  private baseSelect() {
    return this.supabase.from('experience_bookings').select('*, experiences:experience_id(title), profiles:user_id(display_name)')
  }

  async findAll(): Promise<ExperienceBooking[]> {
    const { data, error } = await this.baseSelect().order('created_at', { ascending: false })
    if (error) throw new Error(error.message)
    return (data ?? []).map((row) => toBooking(row as Record<string, unknown>))
  }

  async findByExperience(experienceId: string): Promise<ExperienceBooking[]> {
    const { data, error } = await this.baseSelect().eq('experience_id', experienceId).order('created_at', { ascending: false })
    if (error) throw new Error(error.message)
    return (data ?? []).map((row) => toBooking(row as Record<string, unknown>))
  }

  async create(input: Parameters<IExperienceBookingRepository['create']>[0]): Promise<void> {
    const { error } = await this.supabase.from('experience_bookings').insert({
      experience_id: input.experienceId,
      booking_type: input.bookingType,
      user_id: input.userId,
      party_size: input.partySize ?? 1,
      amount_cents: input.amountCents,
      status: input.status ?? 'confirmed',
      payment_method: input.paymentMethod ?? 'manual',
      notes: input.notes ?? null,
    })
    if (error) throw new Error(error.message)
  }

  async updateStatus(id: string, status: ExperienceBooking['status']): Promise<void> {
    const { error } = await this.supabase.from('experience_bookings').update({ status }).eq('id', id)
    if (error) throw new Error(error.message)
  }
}
