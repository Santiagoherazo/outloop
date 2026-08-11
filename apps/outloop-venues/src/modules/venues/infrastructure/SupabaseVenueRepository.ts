
import type { SupabaseClient } from '@supabase/supabase-js'
import type { IVenueRepository, PaginatedResult } from '@outloop/domain'
import { Venue, Coordinates } from '@outloop/domain'

function toVenue(row: Record<string, unknown>): Venue {
  return Venue.create({
    id: row.id as string,
    name: row.name as string,
    category: row.category as string,
    coordinates: Coordinates.create(row.lat as number, row.lng as number),
    city: (row.city as string) ?? 'medellin',
    address: (row.address as string) ?? null,
    neighborhood: (row.neighborhood as string) ?? null,
    email: (row.email as string) ?? null,
    phone: (row.phone as string) ?? null,
    discountPct: (row.discount_pct as number) ?? 0,
    partnerTier: (row.partner_tier as 'basic' | 'premium') ?? 'basic',
    active: (row.active as boolean) ?? false,
    photoUrls: (row.photo_urls as string[]) ?? [],
    hours: (row.hours as string) ?? null,
    description: (row.description as string) ?? null,
    createdAt: new Date(row.created_at as string),
  })
}

export class SupabaseVenueRepository implements IVenueRepository {
  constructor(private readonly supabase: SupabaseClient) {}

  async findById(id: string): Promise<Venue | null> {
    const { data } = await this.supabase
      .from('venues').select('*').eq('id', id).single()
    return data ? toVenue(data) : null
  }

  async findActive(opts?: { lat?: number; lng?: number; radiusKm?: number; category?: string }): Promise<Venue[]> {
    let query = this.supabase.from('venues').select('*').eq('active', true)
    if (opts?.category) query = query.eq('category', opts.category)
    const { data } = await query.order('partner_tier', { ascending: false })
    return (data ?? []).map(toVenue)
  }

  async create(input: Parameters<IVenueRepository['create']>[0]): Promise<Venue> {
    const coords = input.coordinates.toPlain()
    const { data, error } = await this.supabase
      .from('venues')
      .insert({
        name: input.name,
        category: input.category,
        lat: coords.lat,
        lng: coords.lng,
        city: input.city,
        address: input.address,
        neighborhood: input.neighborhood,
        email: input.email,
        phone: input.phone,
        discount_pct: input.discountPct,
        partner_tier: input.partnerTier,
        active: input.active,
        photo_urls: input.photoUrls,
        hours: input.hours,
        description: input.description,
      })
      .select()
      .single()

    if (error || !data) throw new Error(error?.message ?? 'Create failed')
    return toVenue(data)
  }

  async update(id: string, updates: Parameters<IVenueRepository['update']>[1]): Promise<Venue> {
    const mapped: Record<string, unknown> = {}
    if (updates.name !== undefined) mapped.name = updates.name
    if (updates.category !== undefined) mapped.category = updates.category
    if (updates.address !== undefined) mapped.address = updates.address
    if (updates.neighborhood !== undefined) mapped.neighborhood = updates.neighborhood
    if (updates.email !== undefined) mapped.email = updates.email
    if (updates.phone !== undefined) mapped.phone = updates.phone
    if (updates.city !== undefined) mapped.city = updates.city
    if (updates.discountPct !== undefined) mapped.discount_pct = updates.discountPct
    if (updates.partnerTier !== undefined) mapped.partner_tier = updates.partnerTier
    if (updates.active !== undefined) mapped.active = updates.active
    if (updates.photoUrls !== undefined) mapped.photo_urls = updates.photoUrls
    if (updates.hours !== undefined) mapped.hours = updates.hours
    if (updates.description !== undefined) mapped.description = updates.description

    const { data, error } = await this.supabase
      .from('venues').update(mapped).eq('id', id).select().single()
    if (error || !data) throw new Error(error?.message ?? 'Update failed')
    return toVenue(data)
  }

  async delete(id: string): Promise<void> {
    const { error } = await this.supabase.from('venues').delete().eq('id', id)
    if (error) throw new Error(error.message)
  }

  async list(opts?: Parameters<IVenueRepository['list']>[0]): Promise<PaginatedResult<Venue>> {
    const page = opts?.page ?? 1
    const limit = opts?.limit ?? 25
    const from = (page - 1) * limit

    let query = this.supabase.from('venues').select('*', { count: 'exact' })
    if (opts?.active !== undefined) query = query.eq('active', opts.active)
    if (opts?.category) query = query.eq('category', opts.category)
    if (opts?.partnerTier) query = query.eq('partner_tier', opts.partnerTier)
    if (opts?.city) query = query.eq('city', opts.city)

    const { data, count, error } = await query
      .order('created_at', { ascending: false })
      .range(from, from + limit - 1)

    if (error) throw new Error(error.message)
    return {
      data: (data ?? []).map(toVenue),
      total: count ?? 0,
      page,
      limit,
      hasMore: (count ?? 0) > from + limit,
    }
  }
}
