import { describe, it, expect, vi } from 'vitest'
import {
  ListPlans, CreatePlan, UpdatePlan, TogglePlanActive, DeletePlan,
  ListSubscriptions, AssignSubscription, UpdateSubscriptionStatus, CancelSubscription,
} from '../index'
import { NotFoundError, ValidationError, ConflictError } from '@outloop/domain'
import type { IPlanRepository, ISubscriptionRepository, Plan, Subscription } from '@outloop/domain'

const makePlan = (overrides: Partial<Plan> = {}): Plan => ({
  key: 'user_pro_monthly',
  audience: 'user',
  name: 'Pro mensual',
  description: null,
  priceCents: 19900,
  currency: 'COP',
  billingPeriod: 'monthly',
  tier: 'pro',
  commissionPct: null,
  features: ['Insignia Pro'],
  active: true,
  sortOrder: 1,
  createdAt: '2026-01-01',
  updatedAt: null,
  ...overrides,
})

function makePlanRepo(overrides: Partial<IPlanRepository> = {}): IPlanRepository {
  return {
    findAll: vi.fn().mockResolvedValue([makePlan()]),
    findByKey: vi.fn().mockResolvedValue(makePlan()),
    create: vi.fn().mockResolvedValue(undefined),
    update: vi.fn().mockResolvedValue(undefined),
    delete: vi.fn().mockResolvedValue(undefined),
    ...overrides,
  }
}

const makeSub = (overrides: Partial<Subscription> = {}): Subscription => ({
  id: 'sub_1',
  subscriberType: 'user',
  subscriberId: 'user_1',
  subscriberName: 'Ana',
  planKey: 'user_pro_monthly',
  planName: 'Pro mensual',
  status: 'active',
  startsAt: '2026-01-01',
  currentPeriodEnd: null,
  canceledAt: null,
  paymentMethod: 'manual',
  externalReference: null,
  notes: null,
  createdAt: '2026-01-01',
  updatedAt: null,
  ...overrides,
})

function makeSubRepo(overrides: Partial<ISubscriptionRepository> = {}): ISubscriptionRepository {
  return {
    findAll: vi.fn().mockResolvedValue([makeSub()]),
    findById: vi.fn().mockResolvedValue(makeSub()),
    findBySubscriber: vi.fn().mockResolvedValue(null),
    create: vi.fn().mockResolvedValue(undefined),
    update: vi.fn().mockResolvedValue(undefined),
    cancel: vi.fn().mockResolvedValue(undefined),
    ...overrides,
  }
}

describe('ListPlans', () => {
  it('returns all plans', async () => {
    const result = await new ListPlans(makePlanRepo()).execute()
    expect(result).toHaveLength(1)
  })

  it('filters by audience', async () => {
    const repo = makePlanRepo({ findAll: vi.fn().mockResolvedValue([makePlan(), makePlan({ key: 'venue_basic', audience: 'venue' })]) })
    const result = await new ListPlans(repo).execute('venue')
    expect(result).toHaveLength(1)
    expect(result[0].key).toBe('venue_basic')
  })
})

describe('CreatePlan', () => {
  it('creates a valid plan', async () => {
    const repo = makePlanRepo({ findByKey: vi.fn().mockResolvedValue(null) })
    await new CreatePlan(repo).execute({
      key: 'venue_gold', audience: 'venue', name: 'Gold', priceCents: 50000, billingPeriod: 'monthly',
    })
    expect(repo.create).toHaveBeenCalled()
  })

  it('rejects an invalid key format', async () => {
    const repo = makePlanRepo({ findByKey: vi.fn().mockResolvedValue(null) })
    await expect(new CreatePlan(repo).execute({
      key: 'Venue Gold', audience: 'venue', name: 'Gold', priceCents: 0, billingPeriod: 'monthly',
    })).rejects.toThrow(ValidationError)
  })

  it('rejects a negative price', async () => {
    const repo = makePlanRepo({ findByKey: vi.fn().mockResolvedValue(null) })
    await expect(new CreatePlan(repo).execute({
      key: 'venue_gold', audience: 'venue', name: 'Gold', priceCents: -100, billingPeriod: 'monthly',
    })).rejects.toThrow(ValidationError)
  })

  it('rejects a duplicate key', async () => {
    const repo = makePlanRepo()
    await expect(new CreatePlan(repo).execute({
      key: 'user_pro_monthly', audience: 'user', name: 'Dup', priceCents: 0, billingPeriod: 'monthly',
    })).rejects.toThrow(ConflictError)
  })
})

describe('UpdatePlan / TogglePlanActive / DeletePlan', () => {
  it('updates an existing plan', async () => {
    const repo = makePlanRepo()
    await new UpdatePlan(repo).execute('user_pro_monthly', { priceCents: 24900 })
    expect(repo.update).toHaveBeenCalledWith('user_pro_monthly', { priceCents: 24900 })
  })

  it('throws NotFoundError updating an unknown plan', async () => {
    const repo = makePlanRepo({ findByKey: vi.fn().mockResolvedValue(null) })
    await expect(new UpdatePlan(repo).execute('nope', {})).rejects.toThrow(NotFoundError)
  })

  it('toggles active state', async () => {
    const repo = makePlanRepo()
    await new TogglePlanActive(repo).execute('user_pro_monthly', false)
    expect(repo.update).toHaveBeenCalledWith('user_pro_monthly', { active: false })
  })

  it('deletes a plan', async () => {
    const repo = makePlanRepo()
    await new DeletePlan(repo).execute('user_pro_monthly')
    expect(repo.delete).toHaveBeenCalledWith('user_pro_monthly')
  })
})

describe('ListSubscriptions', () => {
  it('filters by subscriber type and status', async () => {
    const repo = makeSubRepo({
      findAll: vi.fn().mockResolvedValue([makeSub(), makeSub({ id: 'sub_2', subscriberType: 'venue', status: 'canceled' })]),
    })
    const result = await new ListSubscriptions(repo).execute({ subscriberType: 'user' })
    expect(result).toHaveLength(1)
    expect(result[0].id).toBe('sub_1')
  })
})

describe('AssignSubscription', () => {
  it('creates a new subscription when none exists', async () => {
    const planRepo = makePlanRepo()
    const subRepo = makeSubRepo({ findBySubscriber: vi.fn().mockResolvedValue(null) })
    await new AssignSubscription(subRepo, planRepo).execute({
      subscriberType: 'user', subscriberId: 'user_1', planKey: 'user_pro_monthly',
    })
    expect(subRepo.create).toHaveBeenCalled()
  })

  it('updates the existing subscription instead of duplicating it', async () => {
    const planRepo = makePlanRepo()
    const subRepo = makeSubRepo({ findBySubscriber: vi.fn().mockResolvedValue(makeSub()) })
    await new AssignSubscription(subRepo, planRepo).execute({
      subscriberType: 'user', subscriberId: 'user_1', planKey: 'user_pro_monthly',
    })
    expect(subRepo.update).toHaveBeenCalled()
    expect(subRepo.create).not.toHaveBeenCalled()
  })

  it('rejects assigning a venue plan to a user', async () => {
    const planRepo = makePlanRepo({ findByKey: vi.fn().mockResolvedValue(makePlan({ audience: 'venue' })) })
    const subRepo = makeSubRepo()
    await expect(new AssignSubscription(subRepo, planRepo).execute({
      subscriberType: 'user', subscriberId: 'user_1', planKey: 'venue_basic',
    })).rejects.toThrow(ValidationError)
  })

  it('throws NotFoundError for an unknown plan', async () => {
    const planRepo = makePlanRepo({ findByKey: vi.fn().mockResolvedValue(null) })
    const subRepo = makeSubRepo()
    await expect(new AssignSubscription(subRepo, planRepo).execute({
      subscriberType: 'user', subscriberId: 'user_1', planKey: 'nope',
    })).rejects.toThrow(NotFoundError)
  })
})

describe('UpdateSubscriptionStatus / CancelSubscription', () => {
  it('updates status', async () => {
    const repo = makeSubRepo()
    await new UpdateSubscriptionStatus(repo).execute('sub_1', 'past_due')
    expect(repo.update).toHaveBeenCalledWith('sub_1', { status: 'past_due' })
  })

  it('cancels a subscription', async () => {
    const repo = makeSubRepo()
    await new CancelSubscription(repo).execute('sub_1')
    expect(repo.cancel).toHaveBeenCalledWith('sub_1')
  })

  it('throws NotFoundError canceling an unknown subscription', async () => {
    const repo = makeSubRepo({ findById: vi.fn().mockResolvedValue(null) })
    await expect(new CancelSubscription(repo).execute('nope')).rejects.toThrow(NotFoundError)
  })
})
