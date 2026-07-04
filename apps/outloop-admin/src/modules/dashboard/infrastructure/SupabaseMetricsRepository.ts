// ─────────────────────────────────────────────────────────────────
// Admin / Dashboard — Infrastructure Layer
// Supabase adapter implementing IMetricsRepository port
// ─────────────────────────────────────────────────────────────────

import type { SupabaseClient } from '@supabase/supabase-js'
import type { IMetricsRepository } from '@outloop/domain'

export class SupabaseMetricsRepository implements IMetricsRepository {
  constructor(private readonly supabase: SupabaseClient) {}

  async getDashboardStats() {
    const today = new Date()
    today.setHours(0, 0, 0, 0)
    const todayISO = today.toISOString()

    const weekAgo = new Date()
    weekAgo.setDate(weekAgo.getDate() - 7)

    const [
      { count: totalUsers },
      { count: activeUsersToday },
      { count: activePins },
      { count: pinsCreatedToday },
      { count: messagesTotal },
      { count: messagesToday },
      { count: newUsersThisWeek },
      { data: categoryRows },
    ] = await Promise.all([
      this.supabase.from('profiles').select('*', { count: 'exact', head: true }),
      this.supabase.from('profiles').select('*', { count: 'exact', head: true })
        .gte('created_at', todayISO),
      this.supabase.from('pins').select('*', { count: 'exact', head: true })
        .in('status', ['active', 'full']),
      this.supabase.from('pins').select('*', { count: 'exact', head: true })
        .gte('created_at', todayISO),
      this.supabase.from('pin_messages').select('*', { count: 'exact', head: true }),
      this.supabase.from('pin_messages').select('*', { count: 'exact', head: true })
        .gte('created_at', todayISO),
      this.supabase.from('profiles').select('*', { count: 'exact', head: true })
        .gte('created_at', weekAgo.toISOString()),
      this.supabase.from('pins').select('category').in('status', ['active', 'full']),
    ])

    const categoryCounts = new Map<string, number>()
    for (const row of categoryRows ?? []) {
      categoryCounts.set(row.category, (categoryCounts.get(row.category) ?? 0) + 1)
    }
    const topCategories = Array.from(categoryCounts.entries())
      .map(([category, count]) => ({ category, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 5)

    return {
      totalUsers: totalUsers ?? 0,
      activeUsersToday: activeUsersToday ?? 0,
      activePins: activePins ?? 0,
      pinsCreatedToday: pinsCreatedToday ?? 0,
      messagesTotal: messagesTotal ?? 0,
      messagesToday: messagesToday ?? 0,
      newUsersThisWeek: newUsersThisWeek ?? 0,
      topCategories,
    }
  }

  async getUserGrowth(days: number) {
    const since = new Date()
    since.setDate(since.getDate() - days)

    const { data, error } = await this.supabase
      .from('profiles')
      .select('created_at')
      .gte('created_at', since.toISOString())
      .order('created_at', { ascending: true })

    if (error) throw new Error(error.message)

    return this.groupByDay(data ?? [], days)
  }

  async getPinActivity(days: number) {
    const since = new Date()
    since.setDate(since.getDate() - days)

    const { data, error } = await this.supabase
      .from('pins')
      .select('created_at')
      .gte('created_at', since.toISOString())
      .order('created_at', { ascending: true })

    if (error) throw new Error(error.message)

    return this.groupByDay(data ?? [], days)
  }

  /** Groups raw created_at rows into daily buckets, filling gaps with 0 */
  private groupByDay(
    rows: { created_at: string }[],
    days: number
  ): Array<{ date: string; count: number }> {
    const buckets = new Map<string, number>()
    const today = new Date()

    for (let i = days - 1; i >= 0; i--) {
      const d = new Date(today)
      d.setDate(d.getDate() - i)
      const key = d.toISOString().slice(0, 10)
      buckets.set(key, 0)
    }

    for (const row of rows) {
      const key = row.created_at.slice(0, 10)
      if (buckets.has(key)) {
        buckets.set(key, (buckets.get(key) ?? 0) + 1)
      }
    }

    return Array.from(buckets.entries()).map(([date, count]) => ({ date, count }))
  }
}
