import type { SupabaseClient } from '@supabase/supabase-js'
import type { IDashboardRepository } from '../application/ports'
import type { MyVenue, VenueMember, VenuePromotion, VenueCampaign, VenueStats } from '../domain'

function toMember(row: Record<string, unknown>): VenueMember {
  return {
    id: row.id as string,
    venueId: row.venue_id as string,
    userId: (row.user_id as string) ?? null,
    email: row.email as string,
    role: row.role as 'owner' | 'staff',
    invitedAt: row.invited_at as string,
    acceptedAt: (row.accepted_at as string) ?? null,
  }
}

function toPromotion(row: Record<string, unknown>): VenuePromotion {
  return {
    id: row.id as string,
    venueId: row.venue_id as string,
    title: row.title as string,
    description: (row.description as string) ?? null,
    discountPct: (row.discount_pct as number) ?? null,
    active: row.active as boolean,
    startsAt: row.starts_at as string,
    endsAt: (row.ends_at as string) ?? null,
    createdAt: row.created_at as string,
  }
}

function toCampaign(row: Record<string, unknown>): VenueCampaign {
  return {
    id: row.id as string,
    venueId: row.venue_id as string,
    headline: row.headline as string,
    subheadline: (row.subheadline as string) ?? null,
    imageUrl: (row.image_url as string) ?? null,
    city: row.city as string,
    startsAt: row.starts_at as string,
    endsAt: row.ends_at as string,
    active: row.active as boolean,
    impressions: (row.impressions as number) ?? 0,
    createdAt: row.created_at as string,
  }
}

export class SupabaseDashboardRepository implements IDashboardRepository {
  constructor(private readonly supabase: SupabaseClient) {}

  async getMyVenue(userId: string): Promise<MyVenue | null> {
    const { data: membership } = await this.supabase
      .from('venue_members')
      .select('venue_id, role')
      .eq('user_id', userId)
      .not('accepted_at', 'is', null)
      .limit(1)
      .maybeSingle()
    if (!membership) return null

    const { data: venue, error } = await this.supabase
      .from('venues').select('*').eq('id', membership.venue_id).single()
    if (error || !venue) return null

    const { data: sub } = await this.supabase
      .from('subscriptions')
      .select('id')
      .eq('venue_id', venue.id)
      .eq('subscriber_type', 'venue')
      .in('status', ['active', 'trialing'])
      .limit(1)
      .maybeSingle()

    return {
      id: venue.id,
      name: venue.name,
      category: venue.category,
      address: venue.address,
      neighborhood: venue.neighborhood,
      email: venue.email,
      phone: venue.phone,
      discountPct: venue.discount_pct ?? 0,
      active: venue.active,
      photoUrls: venue.photo_urls ?? [],
      hours: venue.hours,
      description: venue.description,
      myRole: membership.role,
      hasActiveSubscription: !!sub,
    }
  }

  async updateVenueProfile(venueId: string, updates: Parameters<IDashboardRepository['updateVenueProfile']>[1]): Promise<void> {
    const mapped: Record<string, unknown> = {}
    if (updates.name !== undefined) mapped.name = updates.name
    if (updates.category !== undefined) mapped.category = updates.category
    if (updates.address !== undefined) mapped.address = updates.address
    if (updates.neighborhood !== undefined) mapped.neighborhood = updates.neighborhood
    if (updates.email !== undefined) mapped.email = updates.email
    if (updates.phone !== undefined) mapped.phone = updates.phone
    if (updates.discountPct !== undefined) mapped.discount_pct = updates.discountPct
    if (updates.hours !== undefined) mapped.hours = updates.hours
    if (updates.description !== undefined) mapped.description = updates.description
    if (updates.photoUrls !== undefined) mapped.photo_urls = updates.photoUrls

    const { error } = await this.supabase.from('venues').update(mapped).eq('id', venueId)
    if (error) throw new Error(error.message)
  }

  async claimAsOwner(venueId: string, userId: string, email: string): Promise<void> {
    const { error } = await this.supabase
      .from('venue_members')
      .insert({ venue_id: venueId, user_id: userId, email, role: 'owner', accepted_at: new Date().toISOString() })
    if (error) throw new Error(error.message)
  }

  async listMembers(venueId: string): Promise<VenueMember[]> {
    const { data } = await this.supabase
      .from('venue_members').select('*').eq('venue_id', venueId).order('invited_at', { ascending: true })
    return (data ?? []).map(toMember)
  }

  async inviteMember(venueId: string, email: string, role: 'owner' | 'staff', invitedBy: string): Promise<void> {
    const { error } = await this.supabase
      .from('venue_members')
      .insert({ venue_id: venueId, email, role, invited_by: invitedBy })
    if (error) {
      if (error.code === '23505') throw new Error('Esa persona ya está invitada a este negocio.')
      throw new Error(error.message)
    }
  }

  async removeMember(memberId: string): Promise<void> {
    const { error } = await this.supabase.from('venue_members').delete().eq('id', memberId)
    if (error) throw new Error(error.message)
  }

  async listPromotions(venueId: string): Promise<VenuePromotion[]> {
    const { data } = await this.supabase
      .from('venue_promotions').select('*').eq('venue_id', venueId).order('created_at', { ascending: false })
    return (data ?? []).map(toPromotion)
  }

  async createPromotion(venueId: string, input: Parameters<IDashboardRepository['createPromotion']>[1]): Promise<void> {
    const { error } = await this.supabase.from('venue_promotions').insert({
      venue_id: venueId,
      title: input.title,
      description: input.description,
      discount_pct: input.discountPct,
      starts_at: input.startsAt,
      ends_at: input.endsAt,
      created_by: input.createdBy,
    })
    if (error) throw new Error(error.message)
  }

  async updatePromotion(id: string, updates: Parameters<IDashboardRepository['updatePromotion']>[1]): Promise<void> {
    const mapped: Record<string, unknown> = {}
    if (updates.title !== undefined) mapped.title = updates.title
    if (updates.description !== undefined) mapped.description = updates.description
    if (updates.discountPct !== undefined) mapped.discount_pct = updates.discountPct
    if (updates.active !== undefined) mapped.active = updates.active
    if (updates.endsAt !== undefined) mapped.ends_at = updates.endsAt
    const { error } = await this.supabase.from('venue_promotions').update(mapped).eq('id', id)
    if (error) throw new Error(error.message)
  }

  async deletePromotion(id: string): Promise<void> {
    const { error } = await this.supabase.from('venue_promotions').delete().eq('id', id)
    if (error) throw new Error(error.message)
  }

  async listCampaigns(venueId: string): Promise<VenueCampaign[]> {
    const { data } = await this.supabase
      .from('ad_campaigns').select('*').eq('venue_id', venueId).order('created_at', { ascending: false })
    return (data ?? []).map(toCampaign)
  }

  async createCampaign(venueId: string, input: Parameters<IDashboardRepository['createCampaign']>[1]): Promise<void> {
    const { error } = await this.supabase.from('ad_campaigns').insert({
      venue_id: venueId,
      headline: input.headline,
      subheadline: input.subheadline,
      image_url: input.imageUrl,
      city: input.city,
      link_type: 'venue',
      starts_at: input.startsAt,
      ends_at: input.endsAt,
    })
    if (error) throw new Error(error.message)
  }

  async updateCampaign(id: string, updates: Parameters<IDashboardRepository['updateCampaign']>[1]): Promise<void> {
    const mapped: Record<string, unknown> = { updated_at: new Date().toISOString() }
    if (updates.active !== undefined) mapped.active = updates.active
    if (updates.headline !== undefined) mapped.headline = updates.headline
    if (updates.subheadline !== undefined) mapped.subheadline = updates.subheadline
    if (updates.endsAt !== undefined) mapped.ends_at = updates.endsAt
    const { error } = await this.supabase.from('ad_campaigns').update(mapped).eq('id', id)
    if (error) throw new Error(error.message)
  }

  async deleteCampaign(id: string): Promise<void> {
    const { error } = await this.supabase.from('ad_campaigns').delete().eq('id', id)
    if (error) throw new Error(error.message)
  }

  async getStats(venueId: string): Promise<VenueStats> {
    const since30 = new Date(Date.now() - 30 * 86400_000).toISOString()
    const since7 = new Date(Date.now() - 7 * 86400_000).toISOString()

    const [{ count: views7d }, { count: views30d }, { count: directionsClicks30d }, { count: callClicks30d }, { data: recentViews }, { data: campaigns }] = await Promise.all([
      this.supabase.from('venue_events').select('id', { count: 'exact', head: true }).eq('venue_id', venueId).eq('event_type', 'view').gte('created_at', since7),
      this.supabase.from('venue_events').select('id', { count: 'exact', head: true }).eq('venue_id', venueId).eq('event_type', 'view').gte('created_at', since30),
      this.supabase.from('venue_events').select('id', { count: 'exact', head: true }).eq('venue_id', venueId).eq('event_type', 'click_directions').gte('created_at', since30),
      this.supabase.from('venue_events').select('id', { count: 'exact', head: true }).eq('venue_id', venueId).eq('event_type', 'click_call').gte('created_at', since30),
      this.supabase.from('venue_events').select('created_at').eq('venue_id', venueId).eq('event_type', 'view').gte('created_at', since30),
      this.supabase.from('ad_campaigns').select('impressions').eq('venue_id', venueId).gte('created_at', since30),
    ])

    // Agrupa las vistas de los últimos 30 días por fecha (día local del
    // servidor) para el gráfico — más simple que armarlo con SQL crudo
    // desde el cliente y suficiente para el volumen que maneja un venue.
    const byDay = new Map<string, number>()
    for (const row of recentViews ?? []) {
      const day = (row.created_at as string).slice(0, 10)
      byDay.set(day, (byDay.get(day) ?? 0) + 1)
    }
    const viewsByDay = Array.from(byDay.entries())
      .map(([date, count]) => ({ date, count }))
      .sort((a, b) => a.date.localeCompare(b.date))

    const adImpressions30d = (campaigns ?? []).reduce((sum, c) => sum + ((c.impressions as number) ?? 0), 0)

    return {
      views7d: views7d ?? 0,
      views30d: views30d ?? 0,
      directionsClicks30d: directionsClicks30d ?? 0,
      callClicks30d: callClicks30d ?? 0,
      adImpressions30d,
      viewsByDay,
    }
  }
}
