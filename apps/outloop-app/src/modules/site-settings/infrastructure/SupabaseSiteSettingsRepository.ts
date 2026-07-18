import type { SupabaseClient } from '@supabase/supabase-js'
import type { ISiteSettingsRepository, SiteSettings } from '@outloop/domain'

const ROW_ID = 1

const DEFAULTS: SiteSettings = {
  siteName: 'Outloop',
  tagline: 'Conecta con personas que vibran igual',
  logoUrl: null,
  faviconUrl: null,
  primaryColor: null,
  supportEmail: null,
  contactPhone: null,
  updatedAt: null,
}

function toSiteSettings(row: Record<string, unknown>): SiteSettings {
  return {
    siteName: (row.site_name as string) ?? DEFAULTS.siteName,
    tagline: (row.tagline as string) ?? DEFAULTS.tagline,
    logoUrl: (row.logo_url as string) ?? null,
    faviconUrl: (row.favicon_url as string) ?? null,
    primaryColor: (row.primary_color as string) ?? null,
    supportEmail: (row.support_email as string) ?? null,
    contactPhone: (row.contact_phone as string) ?? null,
    updatedAt: (row.updated_at as string) ?? null,
  }
}

/**
 * Lado de solo-lectura de `site_settings` — la app nunca escribe acá
 * (eso vive en el panel admin, ver apps/outloop-admin). Si la fila aún
 * no existe (deploy nuevo antes de correr la migración), cae en los
 * mismos valores que antes estaban hardcodeados en el código.
 */
export class SupabaseSiteSettingsRepository implements ISiteSettingsRepository {
  constructor(private readonly supabase: SupabaseClient) {}

  async get(): Promise<SiteSettings> {
    const { data, error } = await this.supabase
      .from('site_settings')
      .select('*')
      .eq('id', ROW_ID)
      .maybeSingle()
    if (error) throw new Error(error.message)
    return data ? toSiteSettings(data) : DEFAULTS
  }

  async update(): Promise<void> {
    throw new Error('SupabaseSiteSettingsRepository (outloop-app) is read-only — updates happen in outloop-admin')
  }
}
