import { describe, it, expect, vi } from 'vitest'
import { ListPins, CancelPin, ExpireStalePins } from '../index'
import { Pin, PinCategory, PinStatus, Coordinates, NotFoundError } from '@outloop/domain'
import type { IPinRepository } from '@outloop/domain'

const makePin = (id = 'p1') =>
  Pin.create({
    id, creatorId: 'u1', title: 'Tech meetup', description: null,
    category: PinCategory.create('tech'),
    coordinates: Coordinates.create(6.2442, -75.5636),
    venueId: null, venueName: null, maxMembers: 6,
    expiresAt: new Date(Date.now() + 3_600_000),
    status: PinStatus.active(), meetingPoint: null,
    memberCount: 2, createdAt: new Date(),
  })

function makeRepo(overrides: Partial<IPinRepository> = {}): IPinRepository {
  return {
    findById: vi.fn().mockResolvedValue(makePin()),
    findActive: vi.fn().mockResolvedValue([makePin()]),
    create: vi.fn(),
    updateStatus: vi.fn().mockResolvedValue(undefined),
    expireOldPins: vi.fn().mockResolvedValue(5),
    list: vi.fn().mockResolvedValue({
      data: [makePin()], total: 1, page: 1, limit: 25, hasMore: false,
    }),
    delete: vi.fn().mockResolvedValue(undefined),
    ...overrides,
  }
}

describe('ListPins', () => {
  it('returns paginated pins', async () => {
    const repo = makeRepo()
    const result = await new ListPins(repo).execute()
    expect(result.data).toHaveLength(1)
    expect(result.total).toBe(1)
  })

  it('passes filters to repo', async () => {
    const repo = makeRepo()
    await new ListPins(repo).execute({ status: 'active', category: 'tech' })
    expect(repo.list).toHaveBeenCalledWith(
      expect.objectContaining({ status: 'active', category: 'tech' })
    )
  })
})

describe('CancelPin', () => {
  it('cancels an active pin', async () => {
    const repo = makeRepo()
    await new CancelPin(repo).execute('p1')
    expect(repo.updateStatus).toHaveBeenCalledWith('p1', 'cancelled')
  })

  it('throws NotFoundError for missing pin', async () => {
    const repo = makeRepo({ findById: vi.fn().mockResolvedValue(null) })
    await expect(new CancelPin(repo).execute('missing'))
      .rejects.toThrow(NotFoundError)
  })
})

describe('ExpireStalePins', () => {
  it('returns count of expired pins', async () => {
    const repo = makeRepo()
    const result = await new ExpireStalePins(repo).execute()
    expect(result.expired).toBe(5)
    expect(repo.expireOldPins).toHaveBeenCalledTimes(1)
  })
})
