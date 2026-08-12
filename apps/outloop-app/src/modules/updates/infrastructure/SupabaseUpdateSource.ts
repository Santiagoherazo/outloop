import type { SupabaseClient } from '@supabase/supabase-js'
import type { AppRelease, ReleasePlatform } from '@outloop/domain'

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

/**
 * Fuente de datos para la pantalla de auto-actualización: el release más
 * reciente activo para la plataforma, y la config del módulo "app_updates"
 * (para poder apagar el chequeo desde /modules sin tocar código, y ajustar
 * `light_update_max_mb` en caliente).
 */
export class SupabaseUpdateSource {
  constructor(private readonly supabase: SupabaseClient) {}

  async getModuleConfig(): Promise<{ enabled: boolean; lightUpdateMaxMb: number }> {
    const { data, error } = await this.supabase
      .from('modules')
      .select('enabled, config')
      .eq('key', 'app_updates')
      .maybeSingle()
    if (error || !data) return { enabled: true, lightUpdateMaxMb: 15 }
    const config = (data.config as Record<string, unknown>) ?? {}
    return {
      enabled: (data.enabled as boolean) ?? true,
      lightUpdateMaxMb: typeof config.light_update_max_mb === 'number' ? config.light_update_max_mb : 15,
    }
  }

  async getLatestRelease(platform: ReleasePlatform): Promise<AppRelease | null> {
    const { data, error } = await this.supabase
      .from('app_releases')
      .select('*')
      .eq('platform', platform)
      .eq('active', true)
      .order('published_at', { ascending: false })
      .limit(1)
      .maybeSingle()
    if (error || !data) return null
    return toRelease(data)
  }
}
