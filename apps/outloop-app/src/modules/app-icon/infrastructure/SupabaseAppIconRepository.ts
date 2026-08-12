import type { SupabaseClient } from '@supabase/supabase-js'
import type { AppIconVariant } from '@outloop/domain'

function toVariant(row: Record<string, unknown>): AppIconVariant {
  return {
    key: row.key as string,
    name: row.name as string,
    description: (row.description as string) ?? null,
    foregroundUrl: (row.foreground_url as string) ?? null,
    backgroundColor: (row.background_color as string) ?? '#FFFFFF',
    bundled: (row.bundled as boolean) ?? false,
    status: (row.status as AppIconVariant['status']) ?? 'pending',
    active: (row.active as boolean) ?? false,
    autoStartAt: (row.auto_start_at as string) ?? null,
    autoEndAt: (row.auto_end_at as string) ?? null,
    sortOrder: (row.sort_order as number) ?? 0,
    createdAt: (row.created_at as string) ?? '',
    updatedAt: (row.updated_at as string) ?? null,
  }
}

/**
 * Lado de solo-lectura de `app_icon_variants` — la app nunca escribe
 * acá (eso vive en el panel admin, ver apps/outloop-admin). Mismo
 * principio que SupabaseSiteSettingsRepository / SupabaseUpdateSource.
 */
export class SupabaseAppIconRepository {
  constructor(private readonly supabase: SupabaseClient) {}

  async findAll(): Promise<AppIconVariant[]> {
    const { data, error } = await this.supabase
      .from('app_icon_variants')
      .select('*')
      .order('sort_order', { ascending: true })
    if (error) throw new Error(error.message)
    return (data ?? []).map(toVariant)
  }
}
