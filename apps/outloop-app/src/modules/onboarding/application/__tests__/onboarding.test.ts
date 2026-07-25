
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { CompleteOnboarding, type OnboardingData } from '../index'
import { User, ValidationError } from '@outloop/domain'
import type { IUserRepository } from '@outloop/domain'

const baseData: OnboardingData = {
  displayName: 'Santiago',
  username: 'santi_dev',
  isLocal: true,
  homeCountry: 'Colombia',
  languages: ['Español', 'English'],
  interests: ['Tecnología', 'Arte', 'Música'],
  goals: ['networking'],
  avatarUrl: null,
}

const makeUser = (id = 'u1') =>
  User.create({
    id, username: null, displayName: 'Test', avatarUrl: null, bio: null,
    languages: [], interests: [], moodTags: [], isLocal: false, homeCountry: null,
    verified: false, isRealEstateAgent: false, proUntil: null, goals: [], onboardingCompleted: false,
    deactivated: false, deactivatedAt: null, deactivationReason: null, createdAt: new Date(),
  })

function makeRepo(overrides: Partial<IUserRepository> = {}): IUserRepository {
  return {
    findById: vi.fn().mockResolvedValue(makeUser()),
    findByUsername: vi.fn().mockResolvedValue(null), // username available by default
    save: vi.fn(),
    update: vi.fn().mockResolvedValue(makeUser()),
    findCompatibleUsers: vi.fn(),
    list: vi.fn(),
    ban: vi.fn(),
    grantPro: vi.fn(),
    revokePro: vi.fn(),
    verify: vi.fn(),
    setRealEstateAgent: vi.fn(),
    deactivate: vi.fn(),
    reactivate: vi.fn(),
    ...overrides,
  }
}

describe('CompleteOnboarding', () => {
  it('completes onboarding with valid data', async () => {
    const repo = makeRepo()
    const useCase = new CompleteOnboarding(repo)
    await useCase.execute('u1', baseData)
    expect(repo.update).toHaveBeenCalledWith('u1', expect.objectContaining({
      displayName: 'Santiago',
      username: 'santi_dev',
      onboardingCompleted: true,
    }))
  })

  it('lowercases and trims username', async () => {
    const repo = makeRepo()
    const useCase = new CompleteOnboarding(repo)
    await useCase.execute('u1', { ...baseData, username: '  SantiDev  ' })
    expect(repo.update).toHaveBeenCalledWith('u1', expect.objectContaining({
      username: 'santidev',
    }))
  })

  it('throws on short display name', async () => {
    const repo = makeRepo()
    const useCase = new CompleteOnboarding(repo)
    await expect(useCase.execute('u1', { ...baseData, displayName: 'A' }))
      .rejects.toThrow(ValidationError)
  })

  it('throws on invalid username characters', async () => {
    const repo = makeRepo()
    const useCase = new CompleteOnboarding(repo)
    await expect(useCase.execute('u1', { ...baseData, username: 'san ti@dev' }))
      .rejects.toThrow(ValidationError)
  })

  it('throws on short username', async () => {
    const repo = makeRepo()
    const useCase = new CompleteOnboarding(repo)
    await expect(useCase.execute('u1', { ...baseData, username: 'ab' }))
      .rejects.toThrow(ValidationError)
  })

  it('throws when username already taken by another user', async () => {
    const repo = makeRepo({
      findByUsername: vi.fn().mockResolvedValue(makeUser('u2')), // different user owns it
    })
    const useCase = new CompleteOnboarding(repo)
    await expect(useCase.execute('u1', baseData)).rejects.toThrow(ValidationError)
  })

  it('allows same user to keep their own username', async () => {
    const repo = makeRepo({
      findByUsername: vi.fn().mockResolvedValue(makeUser('u1')), // same user
    })
    const useCase = new CompleteOnboarding(repo)
    await expect(useCase.execute('u1', baseData)).resolves.not.toThrow()
  })

  it('throws with fewer than 2 interests', async () => {
    const repo = makeRepo()
    const useCase = new CompleteOnboarding(repo)
    await expect(useCase.execute('u1', { ...baseData, interests: ['Tecnología'] }))
      .rejects.toThrow(ValidationError)
  })

  it('throws with no goals', async () => {
    const repo = makeRepo()
    const useCase = new CompleteOnboarding(repo)
    await expect(useCase.execute('u1', { ...baseData, goals: [] }))
      .rejects.toThrow(ValidationError)
  })

  it('throws with no languages', async () => {
    const repo = makeRepo()
    const useCase = new CompleteOnboarding(repo)
    await expect(useCase.execute('u1', { ...baseData, languages: [] }))
      .rejects.toThrow(ValidationError)
  })
})
