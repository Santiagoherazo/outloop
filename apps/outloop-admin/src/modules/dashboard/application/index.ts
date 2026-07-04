// ─────────────────────────────────────────────────────────────────
// Admin / Dashboard — Application Layer
// Use cases: GetDashboardStats, GetUserGrowth, GetPinActivity
// Depends only on domain ports — never on Supabase directly
// ─────────────────────────────────────────────────────────────────

import type { IMetricsRepository } from '@outloop/domain'

// ─── GetDashboardStats ────────────────────────────────────────────
export interface DashboardStats {
  totalUsers: number
  activeUsersToday: number
  activePins: number
  pinsCreatedToday: number
  messagesTotal: number
  messagesToday: number
  newUsersThisWeek: number
  topCategories: Array<{ category: string; count: number; emoji: string }>
}

const CATEGORY_EMOJIS: Record<string, string> = {
  tech: '💻', arte: '🎨', naturaleza: '🌿',
  social: '🎉', food: '☕', nuevos_comienzos: '🌱',
}

export class GetDashboardStats {
  constructor(private readonly metricsRepo: IMetricsRepository) {}

  async execute(): Promise<DashboardStats> {
    const stats = await this.metricsRepo.getDashboardStats()
    return {
      ...stats,
      topCategories: stats.topCategories.map((c) => ({
        ...c,
        emoji: CATEGORY_EMOJIS[c.category] ?? '📍',
      })),
    }
  }
}

// ─── GetUserGrowth ────────────────────────────────────────────────
export interface GrowthDataPoint {
  date: string
  count: number
  formattedDate: string
}

export class GetUserGrowth {
  constructor(private readonly metricsRepo: IMetricsRepository) {}

  async execute(days: number = 30): Promise<GrowthDataPoint[]> {
    const data = await this.metricsRepo.getUserGrowth(days)
    return data.map((d) => ({
      ...d,
      formattedDate: new Date(d.date).toLocaleDateString('es-CO', {
        month: 'short',
        day: 'numeric',
      }),
    }))
  }
}

// ─── GetPinActivity ───────────────────────────────────────────────
export class GetPinActivity {
  constructor(private readonly metricsRepo: IMetricsRepository) {}

  async execute(days: number = 14): Promise<GrowthDataPoint[]> {
    const data = await this.metricsRepo.getPinActivity(days)
    return data.map((d) => ({
      ...d,
      formattedDate: new Date(d.date).toLocaleDateString('es-CO', {
        month: 'short',
        day: 'numeric',
      }),
    }))
  }
}
