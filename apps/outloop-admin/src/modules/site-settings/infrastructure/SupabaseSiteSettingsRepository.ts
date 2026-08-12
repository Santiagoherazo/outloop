import type { SupabaseClient } from '@supabase/supabase-js'
import type { ISiteSettingsRepository, SiteSettings } from '@outloop/domain'

const ROW_ID = 1

const DEFAULTS: SiteSettings = {
  siteName: 'Outloop',
  tagline: null,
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
    tagline: (row.tagline as string) ?? null,
    logoUrl: (row.logo_url as string) ?? null,
    faviconUrl: (row.favicon_url as string) ?? null,
    primaryColor: (row.primary_color as string) ?? null,
    supportEmail: (row.support_email as string) ?? null,
    contactPhone: (row.contact_phone as string) ?? null,
    updatedAt: (row.updated_at as string) ?? null,
  }
}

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

  async update(updates: Partial<Omit<SiteSettings, 'updatedAt'>>): Promise<void> {
    const { data: userData } = await this.supabase.auth.getUser()

    const mapped: Record<string, unknown> = {
      id: ROW_ID,
      updated_at: new Date().toISOString(),
      updated_by: userData?.user?.id ?? null,
    }
    if (updates.siteName !== undefined) mapped.site_name = updates.siteName
    if (updates.tagline !== undefined) mapped.tagline = updates.tagline
    if (updates.logoUrl !== undefined) mapped.logo_url = updates.logoUrl
    if (updates.faviconUrl !== undefined) mapped.favicon_url = updates.faviconUrl
    if (updates.primaryColor !== undefined) mapped.primary_color = updates.primaryColor
    if (updates.supportEmail !== undefined) mapped.support_email = updates.supportEmail
    if (updates.contactPhone !== undefined) mapped.contact_phone = updates.contactPhone

    const { error } = await this.supabase.from('site_settings').upsert(mapped, { onConflict: 'id' })
    if (error) throw new Error(error.message)
  }

  /**
   * Sube un archivo (logo o favicon) al bucket público `branding` y
   * devuelve la URL pública. El nombre del archivo es fijo por tipo
   * (no por usuario, a diferencia de avatars) porque solo hay UNA
   * marca para todo el sitio — cada subida nueva reemplaza la anterior.
   */
  async uploadAsset(kind: 'logo' | 'favicon', file: File): Promise<string> {
    const ext = file.name.split('.').pop() ?? 'png'
    const path = `${kind}.${ext}`
    const { error: uploadErr } = await this.supabase.storage
      .from('branding')
      .upload(path, file, { upsert: true, cacheControl: '3600' })
    if (uploadErr) throw new Error(uploadErr.message)
    const { data } = this.supabase.storage.from('branding').getPublicUrl(path)
    return `${data.publicUrl}?t=${Date.now()}`
  }
}
