// ─────────────────────────────────────────────────────────────────
// Admin / Users — Application Tests
// ─────────────────────────────────────────────────────────────────

import { describe, it, expect, vi, beforeEach } from 'vitest'
import { ListUsers, BanUser, GrantPro, VerifyUser } from '../index'
import { User, NotFoundError, ValidationError } from '@outloop/domain'
import type { IUserRepository } from '@outloop/domain'

const makeUser = (id = 'u1') =>
  User.create({
    id, username: 'test', displayName: 'Test User', avatarUrl: null,
    bio: null, languages: ['es'], interests: ['tech'], moodTags: [],
    isLocal: true, homeCountry: 'Colombia', verified: false,
    proUntil: null, goals: [], onboardingCompleted: false, createdAt: new Date(),
  })

function makeRepo(overrides: Partial<IUserRepository> = {}): IUserRepository {
  return {
    findById: vi.fn().mockResolvedValue(makeUser()),
    findByUsername: vi.fn(),
    save: vi.fn(),
    update: vi.fn().mockResolvedValue(makeUser()),
    findCompatibleUsers: vi.fn(),
    list: vi.fn().mockResolvedValue({ data: [makeUser()], total: 1, page: 1, limit: 25, hasMore: false }),
    ban: vi.fn().mockResolvedValue(undefined),
    grantPro: vi.fn().mockResolvedValue(undefined),
    ...overrides,
  }
}

describe('ListUsers', () => {
  it('uses default pagination', async () => {
    const repo = makeRepo()
    const useCase = new ListUsers(repo)
    await useCase.execute()
    expect(repo.list).toHaveBeenCalledWith(
      expect.objectContaining({ page: 1, limit: 25 })
    )
  })

  it('passes through search and filters', async () => {
    const repo = makeRepo()
    const useCase = new ListUsers(repo)
    await useCase.execute({ search: 'santi', verified: true })
    expect(repo.list).toHaveBeenCalledWith(
      expect.objectContaining({ search: 'santi', verified: true })
    )
  })

  it('returns paginated result', async () => {
    const repo = makeRepo()
    const useCase = new ListUsers(repo)
    const result = await useCase.execute()
    expect(result.data).toHaveLength(1)
    expect(result.total).toBe(1)
  })
})

describe('BanUser', () => {
  it('throws ValidationError for short reason', async () => {
    const repo = makeRepo()
    const useCase = new BanUser(repo)
    await expect(useCase.execute('u1', 'ab')).rejects.toThrow(ValidationError)
  })

  it('throws NotFoundError when user does not exist', async () => {
    const repo = makeRepo({ findById: vi.fn().mockResolvedValue(null) })
    const useCase = new BanUser(repo)
    await expect(useCase.execute('missing', 'spam behavior')).rejects.toThrow(NotFoundError)
  })

  it('calls ban with trimmed reason', async () => {
    const repo = makeRepo()
    const useCase = new BanUser(repo)
    await useCase.execute('u1', '  spam content  ')
    expect(repo.ban).toHaveBeenCalledWith('u1', 'spam content')
  })
})

describe('GrantPro', () => {
  it('throws ValidationError for invalid duration', async () => {
    const repo = makeRepo()
    const useCase = new GrantPro(repo)
    await expect(useCase.execute('u1', 0)).rejects.toThrow(ValidationError)
    await expect(useCase.execute('u1', 400)).rejects.toThrow(ValidationError)
  })

  it('throws NotFoundError when user missing', async () => {
    const repo = makeRepo({ findById: vi.fn().mockResolvedValue(null) })
    const useCase = new GrantPro(repo)
    await expect(useCase.execute('missing', 30)).rejects.toThrow(NotFoundError)
  })

  it('grants pro with correct future date', async () => {
    const repo = makeRepo()
    const useCase = new GrantPro(repo)
    await useCase.execute('u1', 30)
    expect(repo.grantPro).toHaveBeenCalledTimes(1)
    const [, untilDate] = (repo.grantPro as any).mock.calls[0]
    expect(untilDate).toBeInstanceOf(Date)
    expect(untilDate.getTime()).toBeGreaterThan(Date.now())
  })
})

describe('VerifyUser', () => {
  it('throws NotFoundError for missing user', async () => {
    const repo = makeRepo({ findById: vi.fn().mockResolvedValue(null) })
    const useCase = new VerifyUser(repo)
    await expect(useCase.execute('missing')).rejects.toThrow(NotFoundError)
  })

  it('marks onboarding completed', async () => {
    const repo = makeRepo()
    const useCase = new VerifyUser(repo)
    await useCase.execute('u1')
    expect(repo.update).toHaveBeenCalledWith('u1', { onboardingCompleted: true })
  })
})
