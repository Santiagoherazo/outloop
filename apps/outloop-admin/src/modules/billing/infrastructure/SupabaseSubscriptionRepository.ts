import type { SupabaseClient } from '@supabase/supabase-js'
import type { ISubscriptionRepository, Subscription, PlanAudience } from '@outloop/domain'

function toSubscription(row: Record<string, unknown>): Subscription {
  const subscriberType = row.subscriber_type as PlanAudience
  return {
    id: row.id as string,
    subscriberType,
    subscriberId: (subscriberType === 'user' ? row.user_id : row.venue_id) as string,
    subscriberName: (row.subscriber_name as string) ?? null,
    planKey: row.plan_key as string,
    planName: (row.plan_name as string) ?? null,
    status: row.status as Subscription['status'],
    startsAt: (row.starts_at as string) ?? '',
    currentPeriodEnd: (row.current_period_end as string) ?? null,
    canceledAt: (row.canceled_at as string) ?? null,
    paymentMethod: (row.payment_method as string) ?? 'manual',
    externalReference: (row.external_reference as string) ?? null,
    notes: (row.notes as string) ?? null,
    createdAt: (row.created_at as string) ?? '',
    updatedAt: (row.updated_at as string) ?? null,
  }
}

export class SupabaseSubscriptionRepository implements ISubscriptionRepository {
  constructor(private readonly supabase: SupabaseClient) {}

  private baseSelect() {
    // Trae el nombre del suscriptor (perfil o venue) y del plan para no
    // tener que hacer N+1 consultas al pintar la tabla en el admin.
    return this.supabase
      .from('subscriptions')
      .select('*, profiles:user_id(display_name), venues:venue_id(name), plans:plan_key(name)')
  }

  private mapJoined(row: Record<string, unknown>): Subscription {
    const profile = row.profiles as { display_name?: string } | null
    const venue = row.venues as { name?: string } | null
    const plan = row.plans as { name?: string } | null
    return toSubscription({
      ...row,
      subscriber_name: profile?.display_name ?? venue?.name ?? null,
      plan_name: plan?.name ?? null,
    })
  }

  async findAll(): Promise<Subscription[]> {
    const { data, error } = await this.baseSelect().order('created_at', { ascending: false })
    if (error) throw new Error(error.message)
    return (data ?? []).map(row => this.mapJoined(row as Record<string, unknown>))
  }

  async findById(id: string): Promise<Subscription | null> {
    const { data, error } = await this.baseSelect().eq('id', id).maybeSingle()
    if (error) throw new Error(error.message)
    return data ? this.mapJoined(data as Record<string, unknown>) : null
  }

  async findBySubscriber(subscriberType: PlanAudience, subscriberId: string): Promise<Subscription | null> {
    const column = subscriberType === 'user' ? 'user_id' : 'venue_id'
    const { data, error } = await this.baseSelect().eq(column, subscriberId).maybeSingle()
    if (error) throw new Error(error.message)
    return data ? this.mapJoined(data as Record<string, unknown>) : null
  }

  async create(input: Parameters<ISubscriptionRepository['create']>[0]): Promise<void> {
    const { error } = await this.supabase.from('subscriptions').insert({
      subscriber_type: input.subscriberType,
      user_id: input.subscriberType === 'user' ? input.subscriberId : null,
      venue_id: input.subscriberType === 'venue' ? input.subscriberId : null,
      plan_key: input.planKey,
      status: input.status ?? 'active',
      current_period_end: input.currentPeriodEnd ?? null,
      payment_method: input.paymentMethod ?? 'manual',
      external_reference: input.externalReference ?? null,
      notes: input.notes ?? null,
    })
    if (error) throw new Error(error.message)
  }

  async update(id: string, updates: Parameters<ISubscriptionRepository['update']>[1]): Promise<void> {
    const mapped: Record<string, unknown> = { updated_at: new Date().toISOString() }
    if (updates.planKey !== undefined) mapped.plan_key = updates.planKey
    if (updates.status !== undefined) mapped.status = updates.status
    if (updates.currentPeriodEnd !== undefined) mapped.current_period_end = updates.currentPeriodEnd
    if (updates.paymentMethod !== undefined) mapped.payment_method = updates.paymentMethod
    if (updates.externalReference !== undefined) mapped.external_reference = updates.externalReference
    if (updates.notes !== undefined) mapped.notes = updates.notes

    const { error } = await this.supabase.from('subscriptions').update(mapped).eq('id', id)
    if (error) throw new Error(error.message)
  }

  async cancel(id: string): Promise<void> {
    const { error } = await this.supabase
      .from('subscriptions')
      .update({ status: 'canceled', canceled_at: new Date().toISOString(), updated_at: new Date().toISOString() })
      .eq('id', id)
    if (error) throw new Error(error.message)
  }
}
