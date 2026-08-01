import type { SupabaseClient } from '@supabase/supabase-js'
import type { AppIconVariant, IAppIconVariantRepository } from '@outloop/domain'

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

export class SupabaseAppIconRepository implements IAppIconVariantRepository {
  constructor(private readonly supabase: SupabaseClient) {}

  async findAll(): Promise<AppIconVariant[]> {
    const { data, error } = await this.supabase
      .from('app_icon_variants')
      .select('*')
      .order('sort_order', { ascending: true })
    if (error) throw new Error(error.message)
    return (data ?? []).map(toVariant)
  }

  async create(input: Parameters<IAppIconVariantRepository['create']>[0]): Promise<void> {
    const { data: userData } = await this.supabase.auth.getUser()
    const { error } = await this.supabase.from('app_icon_variants').insert({
      key: input.key,
      name: input.name,
      description: input.description ?? null,
      foreground_url: input.foregroundUrl ?? null,
      background_color: input.backgroundColor ?? '#FFFFFF',
      bundled: false,
      status: 'pending',
      active: false,
      sort_order: input.sortOrder ?? 0,
      created_by: userData?.user?.id ?? null,
    })
    if (error) throw new Error(error.message)
  }

  async update(key: string, updates: Parameters<IAppIconVariantRepository['update']>[1]): Promise<void> {
    const mapped: Record<string, unknown> = { updated_at: new Date().toISOString() }
    if (updates.name !== undefined) mapped.name = updates.name
    if (updates.description !== undefined) mapped.description = updates.description
    if (updates.foregroundUrl !== undefined) mapped.foreground_url = updates.foregroundUrl
    if (updates.backgroundColor !== undefined) mapped.background_color = updates.backgroundColor
    if (updates.autoStartAt !== undefined) mapped.auto_start_at = updates.autoStartAt
    if (updates.autoEndAt !== undefined) mapped.auto_end_at = updates.autoEndAt
    if (updates.sortOrder !== undefined) mapped.sort_order = updates.sortOrder

    const { error } = await this.supabase.from('app_icon_variants').update(mapped).eq('key', key)
    if (error) throw new Error(error.message)
  }

  /**
   * Activa `key` y desactiva el resto en la misma transacción lógica
   * (dos updates — el índice único parcial en `active` en la base de
   * datos evita que queden dos activas si algo falla a mitad de
   * camino). El caso de uso `ActivateIconVariant` ya valida que sea
   * bundled antes de llegar acá.
   */
  async setActive(key: string): Promise<void> {
    const { error: deactivateErr } = await this.supabase
      .from('app_icon_variants')
      .update({ active: false, updated_at: new Date().toISOString() })
      .eq('active', true)
      .neq('key', key)
    if (deactivateErr) throw new Error(deactivateErr.message)

    const { error: activateErr } = await this.supabase
      .from('app_icon_variants')
      .update({ active: true, updated_at: new Date().toISOString() })
      .eq('key', key)
    if (activateErr) throw new Error(activateErr.message)
  }

  async markBundled(key: string): Promise<void> {
    const { error } = await this.supabase
      .from('app_icon_variants')
      .update({ bundled: true, status: 'bundled', updated_at: new Date().toISOString() })
      .eq('key', key)
    if (error) throw new Error(error.message)
  }

  async delete(key: string): Promise<void> {
    const { error } = await this.supabase.from('app_icon_variants').delete().eq('key', key)
    if (error) throw new Error(error.message)
  }

  /**
   * Sube el arte (foreground PNG con fondo transparente, mismo formato
   * que el logo del launcher) al bucket público `app-icons`. Solo
   * queda disponible como preview y como insumo para que un dev lo
   * empaquete en el próximo build — no aplica nada por sí sola.
   */
  async uploadArt(file: File | Blob, filename: string): Promise<string> {
    const path = `${Date.now()}-${filename}`
    const { error: uploadErr } = await this.supabase.storage
      .from('app-icons')
      .upload(path, file, { upsert: true, cacheControl: '3600', contentType: 'image/png' })
    if (uploadErr) throw new Error(uploadErr.message)
    const { data } = this.supabase.storage.from('app-icons').getPublicUrl(path)
    return data.publicUrl
  }
}
