import { describe, it, expect, vi } from 'vitest'
import {
  ListExperiences, CreateExperience, UpdateExperience, ToggleExperienceActive, DeleteExperience,
  CreateExperienceBooking, UpdateBookingStatus,
} from '../index'
import { NotFoundError, ValidationError } from '@outloop/domain'
import type { IExperienceRepository, IExperienceBookingRepository, Experience } from '@outloop/domain'

const makeExperience = (overrides: Partial<Experience> = {}): Experience => ({
  id: 'exp_1',
  title: 'Trivia en Bonuar',
  description: null,
  venueId: 'venue_1',
  venueName: 'Bonuar',
  format: 'both',
  priceIndividualCents: 25000,
  priceGroupCents: 90000,
  groupMinSize: 4,
  capacity: 20,
  bookedCount: 0,
  startsAt: '2026-08-01T20:00:00Z',
  endsAt: null,
  active: true,
  createdAt: '2026-01-01',
  updatedAt: null,
  ...overrides,
})

function makeExpRepo(overrides: Partial<IExperienceRepository> = {}): IExperienceRepository {
  return {
    findAll: vi.fn().mockResolvedValue([makeExperience()]),
    findById: vi.fn().mockResolvedValue(makeExperience()),
    create: vi.fn().mockResolvedValue(undefined),
    update: vi.fn().mockResolvedValue(undefined),
    delete: vi.fn().mockResolvedValue(undefined),
    ...overrides,
  }
}

function makeBookingRepo(overrides: Partial<IExperienceBookingRepository> = {}): IExperienceBookingRepository {
  return {
    findAll: vi.fn().mockResolvedValue([]),
    findByExperience: vi.fn().mockResolvedValue([]),
    create: vi.fn().mockResolvedValue(undefined),
    updateStatus: vi.fn().mockResolvedValue(undefined),
    ...overrides,
  }
}

describe('ListExperiences', () => {
  it('returns all experiences', async () => {
    const result = await new ListExperiences(makeExpRepo()).execute()
    expect(result).toHaveLength(1)
  })
})

describe('CreateExperience', () => {
  it('creates a valid experience', async () => {
    const repo = makeExpRepo()
    await new CreateExperience(repo).execute({
      title: 'Cena temática', format: 'individual', priceIndividualCents: 30000, capacity: 10, startsAt: '2026-09-01T20:00:00Z',
    })
    expect(repo.create).toHaveBeenCalled()
  })

  it('rejects zero capacity', async () => {
    const repo = makeExpRepo()
    await expect(new CreateExperience(repo).execute({
      title: 'x', format: 'individual', priceIndividualCents: 0, capacity: 0, startsAt: '2026-09-01T20:00:00Z',
    })).rejects.toThrow(ValidationError)
  })

  it('requires a group price for group/both formats', async () => {
    const repo = makeExpRepo()
    await expect(new CreateExperience(repo).execute({
      title: 'x', format: 'group', priceIndividualCents: 0, capacity: 10, startsAt: '2026-09-01T20:00:00Z',
    })).rejects.toThrow(ValidationError)
  })
})

describe('UpdateExperience / ToggleExperienceActive / DeleteExperience', () => {
  it('updates an experience', async () => {
    const repo = makeExpRepo()
    await new UpdateExperience(repo).execute('exp_1', { capacity: 30 })
    expect(repo.update).toHaveBeenCalledWith('exp_1', { capacity: 30 })
  })

  it('throws NotFoundError for unknown experience', async () => {
    const repo = makeExpRepo({ findById: vi.fn().mockResolvedValue(null) })
    await expect(new UpdateExperience(repo).execute('nope', {})).rejects.toThrow(NotFoundError)
  })

  it('toggles active state', async () => {
    const repo = makeExpRepo()
    await new ToggleExperienceActive(repo).execute('exp_1', false)
    expect(repo.update).toHaveBeenCalledWith('exp_1', { active: false })
  })

  it('deletes an experience', async () => {
    const repo = makeExpRepo()
    await new DeleteExperience(repo).execute('exp_1')
    expect(repo.delete).toHaveBeenCalledWith('exp_1')
  })
})

describe('CreateExperienceBooking', () => {
  it('books an individual cupo', async () => {
    const expRepo = makeExpRepo()
    const bookingRepo = makeBookingRepo()
    await new CreateExperienceBooking(bookingRepo, expRepo).execute({
      experienceId: 'exp_1', bookingType: 'individual', userId: 'user_1', amountCents: 25000,
    })
    expect(bookingRepo.create).toHaveBeenCalled()
  })

  it('rejects booking when the experience is inactive', async () => {
    const expRepo = makeExpRepo({ findById: vi.fn().mockResolvedValue(makeExperience({ active: false })) })
    const bookingRepo = makeBookingRepo()
    await expect(new CreateExperienceBooking(bookingRepo, expRepo).execute({
      experienceId: 'exp_1', bookingType: 'individual', userId: 'user_1', amountCents: 25000,
    })).rejects.toThrow(ValidationError)
  })

  it('rejects booking when capacity is exceeded', async () => {
    const expRepo = makeExpRepo({ findById: vi.fn().mockResolvedValue(makeExperience({ capacity: 5, bookedCount: 5 })) })
    const bookingRepo = makeBookingRepo()
    await expect(new CreateExperienceBooking(bookingRepo, expRepo).execute({
      experienceId: 'exp_1', bookingType: 'individual', userId: 'user_1', amountCents: 25000,
    })).rejects.toThrow(ValidationError)
  })

  it('throws NotFoundError for an unknown experience', async () => {
    const expRepo = makeExpRepo({ findById: vi.fn().mockResolvedValue(null) })
    const bookingRepo = makeBookingRepo()
    await expect(new CreateExperienceBooking(bookingRepo, expRepo).execute({
      experienceId: 'nope', bookingType: 'individual', userId: 'user_1', amountCents: 0,
    })).rejects.toThrow(NotFoundError)
  })
})

describe('UpdateBookingStatus', () => {
  it('updates status', async () => {
    const bookingRepo = makeBookingRepo()
    await new UpdateBookingStatus(bookingRepo).execute('booking_1', 'refunded')
    expect(bookingRepo.updateStatus).toHaveBeenCalledWith('booking_1', 'refunded')
  })
})
