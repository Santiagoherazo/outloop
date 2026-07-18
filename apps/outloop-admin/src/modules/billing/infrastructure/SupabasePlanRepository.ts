import type { SupabaseClient } from '@supabase/supabase-js'
import type { IPlanRepository, Plan } from '@outloop/domain'

function toPlan(row: Record<string, unknown>): Plan {
  return {
    key: row.key as string,
    audience: row.audience as Plan['audience'],
    name: row.name as string,
    description: (row.description as string) ?? null,
    priceCents: (row.price_cents as number) ?? 0,
    currency: (row.currency as string) ?? 'COP',
    billingPeriod: row.billing_period as Plan['billingPeriod'],
    tier: (row.tier as string) ?? null,
    commissionPct: row.commission_pct !== null && row.commission_pct !== undefined ? Number(row.commission_pct) : null,
    features: Array.isArray(row.features) ? (row.features as string[]) : [],
    active: (row.active as boolean) ?? false,
    sortOrder: (row.sort_order as number) ?? 0,
    createdAt: (row.created_at as string) ?? '',
    updatedAt: (row.updated_at as string) ?? null,
  }
}

export class SupabasePlanRepository implements IPlanRepository {
  constructor(private readonly supabase: SupabaseClient) {}

  async findAll(): Promise<Plan[]> {
    const { data, error } = await this.supabase
      .from('plans')
      .select('*')
      .order('audience', { ascending: true })
      .order('sort_order', { ascending: true })
    if (error) throw new Error(error.message)
    return (data ?? []).map(toPlan)
  }

  async findByKey(key: string): Promise<Plan | null> {
    const { data, error } = await this.supabase.from('plans').select('*').eq('key', key).maybeSingle()
    if (error) throw new Error(error.message)
    return data ? toPlan(data) : null
  }

  async create(plan: Parameters<IPlanRepository['create']>[0]): Promise<void> {
    const { error } = await this.supabase.from('plans').insert({
      key: plan.key,
      audience: plan.audience,
      name: plan.name,
      description: plan.description ?? null,
      price_cents: plan.priceCents,
      currency: plan.currency ?? 'COP',
      billing_period: plan.billingPeriod,
      tier: plan.tier ?? null,
      commission_pct: plan.commissionPct ?? null,
      features: plan.features ?? [],
      active: plan.active ?? true,
      sort_order: plan.sortOrder ?? 0,
    })
    if (error) throw new Error(error.message)
  }

  async update(key: string, updates: Parameters<IPlanRepository['update']>[1]): Promise<void> {
    const mapped: Record<string, unknown> = { updated_at: new Date().toISOString() }
    if (updates.name !== undefined) mapped.name = updates.name
    if (updates.description !== undefined) mapped.description = updates.description
    if (updates.priceCents !== undefined) mapped.price_cents = updates.priceCents
    if (updates.currency !== undefined) mapped.currency = updates.currency
    if (updates.billingPeriod !== undefined) mapped.billing_period = updates.billingPeriod
    if (updates.tier !== undefined) mapped.tier = updates.tier
    if (updates.commissionPct !== undefined) mapped.commission_pct = updates.commissionPct
    if (updates.features !== undefined) mapped.features = updates.features
    if (updates.active !== undefined) mapped.active = updates.active
    if (updates.sortOrder !== undefined) mapped.sort_order = updates.sortOrder

    const { error } = await this.supabase.from('plans').update(mapped).eq('key', key)
    if (error) throw new Error(error.message)
  }

  async delete(key: string): Promise<void> {
    const { error } = await this.supabase.from('plans').delete().eq('key', key)
    if (error) throw new Error(error.message)
  }
}
