import type { SupabaseClient } from '@supabase/supabase-js'
import type { IAppReleaseRepository, AppRelease } from '@outloop/domain'

function toRelease(row: Record<string, unknown>): AppRelease {
  return {
    id: row.id as string,
    platform: row.platform as AppRelease['platform'],
    version: row.version as string,
    buildNumber: (row.build_number as number) ?? 1,
    minSupportedVersion: (row.min_supported_version as string) ?? null,
    mandatory: (row.mandatory as boolean) ?? false,
    downloadUrl: (row.download_url as string) ?? null,
    sizeBytes: (row.size_bytes as number) ?? 0,
    releaseNotes: (row.release_notes as string) ?? null,
    offpeakStartHour: (row.offpeak_start_hour as number) ?? 2,
    offpeakEndHour: (row.offpeak_end_hour as number) ?? 5,
    active: (row.active as boolean) ?? false,
    publishedAt: (row.published_at as string) ?? null,
    createdAt: (row.created_at as string) ?? '',
    updatedAt: (row.updated_at as string) ?? null,
  }
}

export class SupabaseAppReleaseRepository implements IAppReleaseRepository {
  constructor(private readonly supabase: SupabaseClient) {}

  async findAll(): Promise<AppRelease[]> {
    const { data, error } = await this.supabase
      .from('app_releases')
      .select('*')
      .order('platform', { ascending: true })
      .order('published_at', { ascending: false })
    if (error) throw new Error(error.message)
    return (data ?? []).map(toRelease)
  }

  async findLatestActive(platform: AppRelease['platform']): Promise<AppRelease | null> {
    const { data, error } = await this.supabase
      .from('app_releases')
      .select('*')
      .eq('platform', platform)
      .eq('active', true)
      .order('published_at', { ascending: false })
      .limit(1)
      .maybeSingle()
    if (error) throw new Error(error.message)
    return data ? toRelease(data) : null
  }

  async create(release: Parameters<IAppReleaseRepository['create']>[0]): Promise<void> {
    const { error } = await this.supabase.from('app_releases').insert({
      platform: release.platform,
      version: release.version,
      build_number: release.buildNumber ?? 1,
      min_supported_version: release.minSupportedVersion ?? null,
      mandatory: release.mandatory ?? false,
      download_url: release.downloadUrl ?? null,
      size_bytes: release.sizeBytes ?? 0,
      release_notes: release.releaseNotes ?? null,
      offpeak_start_hour: release.offpeakStartHour ?? 2,
      offpeak_end_hour: release.offpeakEndHour ?? 5,
      active: release.active ?? true,
      published_at: new Date().toISOString(),
    })
    if (error) throw new Error(error.message)
  }

  async update(id: string, updates: Parameters<IAppReleaseRepository['update']>[1]): Promise<void> {
    const mapped: Record<string, unknown> = { updated_at: new Date().toISOString() }
    if (updates.mandatory !== undefined) mapped.mandatory = updates.mandatory
    if (updates.downloadUrl !== undefined) mapped.download_url = updates.downloadUrl
    if (updates.sizeBytes !== undefined) mapped.size_bytes = updates.sizeBytes
    if (updates.releaseNotes !== undefined) mapped.release_notes = updates.releaseNotes
    if (updates.offpeakStartHour !== undefined) mapped.offpeak_start_hour = updates.offpeakStartHour
    if (updates.offpeakEndHour !== undefined) mapped.offpeak_end_hour = updates.offpeakEndHour
    if (updates.active !== undefined) mapped.active = updates.active
    if (updates.minSupportedVersion !== undefined) mapped.min_supported_version = updates.minSupportedVersion

    const { error } = await this.supabase.from('app_releases').update(mapped).eq('id', id)
    if (error) throw new Error(error.message)
  }

  async delete(id: string): Promise<void> {
    const { error } = await this.supabase.from('app_releases').delete().eq('id', id)
    if (error) throw new Error(error.message)
  }
}
