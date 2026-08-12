
import { describe, it, expect, vi } from 'vitest'
import { ListUsers, BanUser, GrantPro, RevokePro, VerifyUser, DeactivateUser, ReactivateUser, SetRealEstateAgent } from '../index'
import { User, NotFoundError, ValidationError } from '@outloop/domain'
import type { IUserRepository } from '@outloop/domain'

const makeUser = (overrides: Record<string, unknown> = {}) =>
  User.create({
    id: 'u1', username: 'test', displayName: 'Test User', avatarUrl: null,
    bio: null, languages: ['es'], interests: ['tech'], moodTags: [],
    isLocal: true, homeCountry: 'Colombia', verified: false,
    isRealEstateAgent: false,
    proUntil: null, goals: [], onboardingCompleted: false,
    deactivated: false, deactivatedAt: null, deactivationReason: null,
    createdAt: new Date(),
    ...overrides,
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
    revokePro: vi.fn().mockResolvedValue(undefined),
    verify: vi.fn().mockResolvedValue(undefined),
    setRealEstateAgent: vi.fn().mockResolvedValue(undefined),
    deactivate: vi.fn().mockResolvedValue(undefined),
    reactivate: vi.fn().mockResolvedValue(undefined),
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

  it('calls ban with trimmed reason and actor', async () => {
    const repo = makeRepo()
    const useCase = new BanUser(repo)
    await useCase.execute('u1', '  spam content  ', 'admin-1')
    expect(repo.ban).toHaveBeenCalledWith('u1', 'spam content', 'admin-1')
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
    await useCase.execute('u1', 30, 'admin-1')
    expect(repo.grantPro).toHaveBeenCalledTimes(1)
    const [, untilDate, actorId] = vi.mocked(repo.grantPro).mock.calls[0]
    expect(untilDate).toBeInstanceOf(Date)
    expect(untilDate.getTime()).toBeGreaterThan(Date.now())
    expect(actorId).toBe('admin-1')
  })
})

describe('RevokePro', () => {
  it('throws NotFoundError when user missing', async () => {
    const repo = makeRepo({ findById: vi.fn().mockResolvedValue(null) })
    const useCase = new RevokePro(repo)
    await expect(useCase.execute('missing')).rejects.toThrow(NotFoundError)
  })

  it('throws ValidationError when user has no active pro', async () => {
    const repo = makeRepo({ findById: vi.fn().mockResolvedValue(makeUser({ proUntil: null })) })
    const useCase = new RevokePro(repo)
    await expect(useCase.execute('u1')).rejects.toThrow(ValidationError)
  })

  it('revokes pro for an active pro user', async () => {
    const future = new Date(Date.now() + 86400000)
    const repo = makeRepo({ findById: vi.fn().mockResolvedValue(makeUser({ proUntil: future })) })
    const useCase = new RevokePro(repo)
    await useCase.execute('u1', 'admin-1')
    expect(repo.revokePro).toHaveBeenCalledWith('u1', 'admin-1')
  })
})

describe('VerifyUser', () => {
  it('throws NotFoundError for missing user', async () => {
    const repo = makeRepo({ findById: vi.fn().mockResolvedValue(null) })
    const useCase = new VerifyUser(repo)
    await expect(useCase.execute('missing')).rejects.toThrow(NotFoundError)
  })

  it('marks the user as verified, not onboarding', async () => {
    const repo = makeRepo()
    const useCase = new VerifyUser(repo)
    await useCase.execute('u1', 'admin-1')
    expect(repo.verify).toHaveBeenCalledWith('u1', 'admin-1')
    expect(repo.update).not.toHaveBeenCalled()
  })
})

describe('SetRealEstateAgent', () => {
  it('throws NotFoundError for missing user', async () => {
    const repo = makeRepo({ findById: vi.fn().mockResolvedValue(null) })
    const useCase = new SetRealEstateAgent(repo)
    await expect(useCase.execute('missing', true)).rejects.toThrow(NotFoundError)
  })

  it('grants agent status', async () => {
    const repo = makeRepo()
    const useCase = new SetRealEstateAgent(repo)
    await useCase.execute('u1', true, 'admin-1')
    expect(repo.setRealEstateAgent).toHaveBeenCalledWith('u1', true, 'admin-1')
  })

  it('revokes agent status', async () => {
    const repo = makeRepo()
    const useCase = new SetRealEstateAgent(repo)
    await useCase.execute('u1', false, 'admin-1')
    expect(repo.setRealEstateAgent).toHaveBeenCalledWith('u1', false, 'admin-1')
  })
})

describe('DeactivateUser', () => {
  it('throws NotFoundError for missing user', async () => {
    const repo = makeRepo({ findById: vi.fn().mockResolvedValue(null) })
    const useCase = new DeactivateUser(repo)
    await expect(useCase.execute('missing', null)).rejects.toThrow(NotFoundError)
  })

  it('throws ValidationError if already deactivated', async () => {
    const repo = makeRepo({ findById: vi.fn().mockResolvedValue(makeUser({ deactivated: true })) })
    const useCase = new DeactivateUser(repo)
    await expect(useCase.execute('u1', null)).rejects.toThrow(ValidationError)
  })

  it('deactivates with a trimmed reason', async () => {
    const repo = makeRepo()
    const useCase = new DeactivateUser(repo)
    await useCase.execute('u1', '  se fue del país  ', 'admin-1')
    expect(repo.deactivate).toHaveBeenCalledWith('u1', 'se fue del país', 'admin-1')
  })

  it('allows a null reason', async () => {
    const repo = makeRepo()
    const useCase = new DeactivateUser(repo)
    await useCase.execute('u1', null, 'admin-1')
    expect(repo.deactivate).toHaveBeenCalledWith('u1', null, 'admin-1')
  })
})

describe('ReactivateUser', () => {
  it('throws NotFoundError for missing user', async () => {
    const repo = makeRepo({ findById: vi.fn().mockResolvedValue(null) })
    const useCase = new ReactivateUser(repo)
    await expect(useCase.execute('missing')).rejects.toThrow(NotFoundError)
  })

  it('throws ValidationError if not deactivated', async () => {
    const repo = makeRepo({ findById: vi.fn().mockResolvedValue(makeUser({ deactivated: false })) })
    const useCase = new ReactivateUser(repo)
    await expect(useCase.execute('u1')).rejects.toThrow(ValidationError)
  })

  it('reactivates a deactivated user', async () => {
    const repo = makeRepo({ findById: vi.fn().mockResolvedValue(makeUser({ deactivated: true })) })
    const useCase = new ReactivateUser(repo)
    await useCase.execute('u1', 'admin-1')
    expect(repo.reactivate).toHaveBeenCalledWith('u1', 'admin-1')
  })
})
