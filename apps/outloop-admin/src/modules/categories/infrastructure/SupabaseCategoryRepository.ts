import type { SupabaseClient } from '@supabase/supabase-js'
import type { ICategoryRepository, Category, CategoryScope } from '@outloop/domain'

function toCategory(row: Record<string, unknown>): Category {
  return {
    key: row.key as string,
    scope: row.scope as CategoryScope,
    label: row.label as string,
    emoji: row.emoji as string,
    color: row.color as string,
    sortOrder: (row.sort_order as number) ?? 0,
    active: (row.active as boolean) ?? false,
    createdAt: row.created_at as string,
    updatedAt: (row.updated_at as string) ?? null,
  }
}

export class SupabaseCategoryRepository implements ICategoryRepository {
  constructor(private readonly supabase: SupabaseClient) {}

  async findAll(scope?: CategoryScope): Promise<Category[]> {
    let query = this.supabase.from('categories').select('*')
    if (scope) query = query.eq('scope', scope)
    const { data, error } = await query.order('sort_order', { ascending: true }).order('label', { ascending: true })
    if (error) throw new Error(error.message)
    return (data ?? []).map(toCategory)
  }

  async create(input: {
    key: string
    scope: CategoryScope
    label: string
    emoji: string
    color: string
    sortOrder?: number
  }): Promise<void> {
    const { error } = await this.supabase.from('categories').insert({
      key: input.key,
      scope: input.scope,
      label: input.label,
      emoji: input.emoji,
      color: input.color,
      sort_order: input.sortOrder ?? 0,
    })
    if (error) throw new Error(error.message)
  }

  async update(
    key: string,
    scope: CategoryScope,
    updates: Partial<{ label: string; emoji: string; color: string; sortOrder: number; active: boolean }>
  ): Promise<void> {
    const mapped: Record<string, unknown> = { updated_at: new Date().toISOString() }
    if (updates.label !== undefined) mapped.label = updates.label
    if (updates.emoji !== undefined) mapped.emoji = updates.emoji
    if (updates.color !== undefined) mapped.color = updates.color
    if (updates.sortOrder !== undefined) mapped.sort_order = updates.sortOrder
    if (updates.active !== undefined) mapped.active = updates.active

    const { error } = await this.supabase
      .from('categories')
      .update(mapped)
      .eq('key', key)
      .eq('scope', scope)
    if (error) throw new Error(error.message)
  }

  async deactivate(key: string, scope: CategoryScope): Promise<void> {
    await this.update(key, scope, { active: false })
  }

  async activate(key: string, scope: CategoryScope): Promise<void> {
    await this.update(key, scope, { active: true })
  }
}
