import type { SupabaseClient } from '@supabase/supabase-js'
import type { AdCampaign, IAdCampaignRepository } from '@outloop/domain'

function toCampaign(row: Record<string, unknown>): AdCampaign {
  const venue = row.venues as { name?: string } | null
  return {
    id: row.id as string,
    venueId: row.venue_id as string,
    subscriptionId: (row.subscription_id as string) ?? null,
    headline: row.headline as string,
    subheadline: (row.subheadline as string) ?? null,
    imageUrl: (row.image_url as string) ?? null,
    city: row.city as string,
    linkType: (row.link_type as AdCampaign['linkType']) ?? 'venue',
    linkPinId: (row.link_pin_id as string) ?? null,
    linkExperienceId: (row.link_experience_id as string) ?? null,
    startsAt: row.starts_at as string,
    endsAt: row.ends_at as string,
    active: (row.active as boolean) ?? false,
    impressions: (row.impressions as number) ?? 0,
    createdAt: (row.created_at as string) ?? '',
    updatedAt: (row.updated_at as string) ?? null,
    venueName: venue?.name ?? null,
  }
}

export class SupabaseAdCampaignRepository implements IAdCampaignRepository {
  constructor(private readonly supabase: SupabaseClient) {}

  async findAll(): Promise<AdCampaign[]> {
    const { data, error } = await this.supabase
      .from('ad_campaigns')
      .select('*, venues(name)')
      .order('created_at', { ascending: false })
    if (error) throw new Error(error.message)
    return (data ?? []).map(toCampaign)
  }

  async create(input: Parameters<IAdCampaignRepository['create']>[0]): Promise<void> {
    const { data: userData } = await this.supabase.auth.getUser()
    const { error } = await this.supabase.from('ad_campaigns').insert({
      venue_id: input.venueId,
      headline: input.headline,
      subheadline: input.subheadline ?? null,
      image_url: input.imageUrl ?? null,
      city: input.city,
      link_type: input.linkType,
      link_pin_id: input.linkPinId ?? null,
      link_experience_id: input.linkExperienceId ?? null,
      starts_at: input.startsAt,
      ends_at: input.endsAt,
      active: true,
      created_by: userData?.user?.id ?? null,
    })
    if (error) throw new Error(error.message)
  }

  async update(id: string, updates: Parameters<IAdCampaignRepository['update']>[1]): Promise<void> {
    const mapped: Record<string, unknown> = { updated_at: new Date().toISOString() }
    if (updates.venueId !== undefined) mapped.venue_id = updates.venueId
    if (updates.headline !== undefined) mapped.headline = updates.headline
    if (updates.subheadline !== undefined) mapped.subheadline = updates.subheadline
    if (updates.imageUrl !== undefined) mapped.image_url = updates.imageUrl
    if (updates.city !== undefined) mapped.city = updates.city
    if (updates.linkType !== undefined) mapped.link_type = updates.linkType
    if (updates.linkPinId !== undefined) mapped.link_pin_id = updates.linkPinId
    if (updates.linkExperienceId !== undefined) mapped.link_experience_id = updates.linkExperienceId
    if (updates.startsAt !== undefined) mapped.starts_at = updates.startsAt
    if (updates.endsAt !== undefined) mapped.ends_at = updates.endsAt
    if (updates.active !== undefined) mapped.active = updates.active

    const { error } = await this.supabase.from('ad_campaigns').update(mapped).eq('id', id)
    if (error) throw new Error(error.message)
  }

  async delete(id: string): Promise<void> {
    const { error } = await this.supabase.from('ad_campaigns').delete().eq('id', id)
    if (error) throw new Error(error.message)
  }

  /** Sube la imagen de la tarjeta al bucket público `ad-campaigns`. */
  async uploadImage(file: File | Blob, filename: string): Promise<string> {
    const path = `${Date.now()}-${filename}`
    const { error: uploadErr } = await this.supabase.storage
      .from('ad-campaigns')
      .upload(path, file, { upsert: true, cacheControl: '3600' })
    if (uploadErr) throw new Error(uploadErr.message)
    const { data } = this.supabase.storage.from('ad-campaigns').getPublicUrl(path)
    return data.publicUrl
  }
}
