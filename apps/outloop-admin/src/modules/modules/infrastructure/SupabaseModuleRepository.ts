import type { SupabaseClient } from '@supabase/supabase-js'
import type { IModuleRepository, AppModule } from '@outloop/domain'

function toAppModule(row: Record<string, unknown>): AppModule {
  return {
    key: row.key as string,
    name: row.name as string,
    description: (row.description as string) ?? null,
    enabled: (row.enabled as boolean) ?? false,
    userConfigurable: (row.user_configurable as boolean) ?? false,
    disabledReason: (row.disabled_reason as string) ?? null,
    config: (row.config as Record<string, unknown>) ?? {},
    updatedAt: (row.updated_at as string) ?? null,
  }
}

export class SupabaseModuleRepository implements IModuleRepository {
  constructor(private readonly supabase: SupabaseClient) {}

  async findAll(): Promise<AppModule[]> {
    const { data, error } = await this.supabase
      .from('modules')
      .select('*')
      .order('enabled', { ascending: false })
      .order('key', { ascending: true })
    if (error) throw new Error(error.message)
    return (data ?? []).map(toAppModule)
  }

  async updateModule(
    key: string,
    updates: Partial<{ enabled: boolean; disabledReason: string | null; config: Record<string, unknown> }>
  ): Promise<void> {
    const mapped: Record<string, unknown> = { updated_at: new Date().toISOString() }
    if (updates.enabled !== undefined) mapped.enabled = updates.enabled
    if (updates.disabledReason !== undefined) mapped.disabled_reason = updates.disabledReason
    // Al reactivar un módulo, la razón vieja ya no aplica — que la
    // próxima vez que se apague, el admin escriba una razón fresca en
    // vez de arrastrar el aviso anterior sin querer.
    if (updates.enabled === true && updates.disabledReason === undefined) mapped.disabled_reason = null
    if (updates.config !== undefined) mapped.config = updates.config

    const { error } = await this.supabase.from('modules').update(mapped).eq('key', key)
    if (error) throw new Error(error.message)
  }

  async findEnabledForUser(userId: string): Promise<Array<AppModule & { enabledForUser: boolean }>> {
    const [{ data: modules, error: modulesError }, { data: settings, error: settingsError }] = await Promise.all([
      this.supabase.from('modules').select('*'),
      this.supabase.from('user_module_settings').select('*').eq('user_id', userId),
    ])
    if (modulesError) throw new Error(modulesError.message)
    if (settingsError) throw new Error(settingsError.message)

    const settingsByKey = new Map((settings ?? []).map(s => [s.module_key as string, s]))

    return (modules ?? []).map(row => {
      const mod = toAppModule(row)
      const userPref = settingsByKey.get(mod.key)
      const enabledForUser = !mod.enabled
        ? false
        : !mod.userConfigurable
          ? true
          : (userPref?.enabled as boolean | undefined) ?? true
      return { ...mod, enabledForUser }
    })
  }

  async updateUserSetting(
    userId: string,
    moduleKey: string,
    updates: Partial<{ enabled: boolean; settings: Record<string, unknown> }>
  ): Promise<void> {
    const { error } = await this.supabase.from('user_module_settings').upsert(
      {
        user_id: userId,
        module_key: moduleKey,
        ...(updates.enabled !== undefined ? { enabled: updates.enabled } : {}),
        ...(updates.settings !== undefined ? { settings: updates.settings } : {}),
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'user_id,module_key' }
    )
    if (error) throw new Error(error.message)
  }
}
