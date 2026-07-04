// ─────────────────────────────────────────────────────────────────
// Admin / Dashboard — Application Tests
// Uses in-memory mock — no Supabase, no network
// ─────────────────────────────────────────────────────────────────

import { describe, it, expect, vi, beforeEach } from 'vitest'
import { GetDashboardStats, GetUserGrowth, GetPinActivity } from '../index'
import type { IMetricsRepository } from '@outloop/domain'

const mockMetricsRepo: IMetricsRepository = {
  getDashboardStats: vi.fn().mockResolvedValue({
    totalUsers: 1250,
    activeUsersToday: 87,
    activePins: 34,
    pinsCreatedToday: 12,
    messagesTotal: 9800,
    messagesToday: 320,
    newUsersThisWeek: 145,
    topCategories: [
      { category: 'tech', count: 45 },
      { category: 'social', count: 38 },
      { category: 'food', count: 30 },
    ],
  }),
  getUserGrowth: vi.fn().mockResolvedValue([
    { date: '2024-01-01', count: 10 },
    { date: '2024-01-02', count: 15 },
    { date: '2024-01-03', count: 8 },
  ]),
  getPinActivity: vi.fn().mockResolvedValue([
    { date: '2024-01-01', count: 5 },
    { date: '2024-01-02', count: 9 },
  ]),
}

describe('GetDashboardStats', () => {
  it('returns stats with emoji-annotated categories', async () => {
    const useCase = new GetDashboardStats(mockMetricsRepo)
    const result = await useCase.execute()

    expect(result.totalUsers).toBe(1250)
    expect(result.activeUsersToday).toBe(87)
    expect(result.activePins).toBe(34)
    expect(result.topCategories[0].emoji).toBe('💻')
    expect(result.topCategories[1].emoji).toBe('🎉')
    expect(result.topCategories[2].emoji).toBe('☕')
  })

  it('calls metricsRepo.getDashboardStats once', async () => {
    const useCase = new GetDashboardStats(mockMetricsRepo)
    await useCase.execute()
    expect(mockMetricsRepo.getDashboardStats).toHaveBeenCalledTimes(1)
  })

  it('handles unknown category with fallback emoji', async () => {
    const repo: IMetricsRepository = {
      ...mockMetricsRepo,
      getDashboardStats: vi.fn().mockResolvedValue({
        totalUsers: 1, activeUsersToday: 1, activePins: 1,
        pinsCreatedToday: 1, messagesTotal: 1, messagesToday: 1,
        newUsersThisWeek: 1,
        topCategories: [{ category: 'unknown_cat', count: 5 }],
      }),
    }
    const useCase = new GetDashboardStats(repo)
    const result = await useCase.execute()
    expect(result.topCategories[0].emoji).toBe('📍')
  })
})

describe('GetUserGrowth', () => {
  it('returns formatted dates', async () => {
    const useCase = new GetUserGrowth(mockMetricsRepo)
    const result = await useCase.execute(30)

    expect(result).toHaveLength(3)
    expect(result[0].count).toBe(10)
    expect(typeof result[0].formattedDate).toBe('string')
    expect(result[0].formattedDate.length).toBeGreaterThan(0)
  })

  it('passes days param to repo', async () => {
    const useCase = new GetUserGrowth(mockMetricsRepo)
    await useCase.execute(7)
    expect(mockMetricsRepo.getUserGrowth).toHaveBeenCalledWith(7)
  })
})

describe('GetPinActivity', () => {
  it('returns activity with formatted dates', async () => {
    const useCase = new GetPinActivity(mockMetricsRepo)
    const result = await useCase.execute(14)

    expect(result).toHaveLength(2)
    expect(result[0].count).toBe(5)
  })
})
