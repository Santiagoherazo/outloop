import { describe, it, expect, vi } from 'vitest'
import { ListVenues, ActivateVenue, UpgradeVenueTier, DeleteVenue } from '../index'
import { Venue, Coordinates, NotFoundError } from '@outloop/domain'
import type { IVenueRepository } from '@outloop/domain'

const makeVenue = (id = 'v1', active = false) =>
  Venue.create({
    id, name: 'Pergamino', category: 'cafe',
    coordinates: Coordinates.create(6.2088, -75.5676),
    city: 'medellin',
    address: 'Cra 37', neighborhood: 'El Poblado',
      email: null,
      phone: null,
    discountPct: 10, partnerTier: 'basic', active,
    photoUrls: [], hours: '8am-8pm', description: 'Café',
    createdAt: new Date(),
  })

function makeRepo(overrides: Partial<IVenueRepository> = {}): IVenueRepository {
  return {
    findById: vi.fn().mockResolvedValue(makeVenue()),
    findActive: vi.fn().mockResolvedValue([makeVenue('v1', true)]),
    create: vi.fn(),
    update: vi.fn().mockResolvedValue(makeVenue('v1', true)),
    delete: vi.fn().mockResolvedValue(undefined),
    list: vi.fn().mockResolvedValue({ data: [makeVenue()], total: 1, page: 1, limit: 25, hasMore: false }),
    ...overrides,
  }
}

describe('ListVenues', () => {
  it('returns paginated venues', async () => {
    const repo = makeRepo()
    const result = await new ListVenues(repo).execute()
    expect(result.data).toHaveLength(1)
    expect(result.total).toBe(1)
  })

  it('passes filters to repo', async () => {
    const repo = makeRepo()
    await new ListVenues(repo).execute({ active: true, partnerTier: 'premium' })
    expect(repo.list).toHaveBeenCalledWith(
      expect.objectContaining({ active: true, partnerTier: 'premium' })
    )
  })
})

describe('ActivateVenue', () => {
  it('activates a venue', async () => {
    const repo = makeRepo()
    await new ActivateVenue(repo).execute('v1', true)
    expect(repo.update).toHaveBeenCalledWith('v1', { active: true })
  })

  it('deactivates a venue', async () => {
    const repo = makeRepo()
    await new ActivateVenue(repo).execute('v1', false)
    expect(repo.update).toHaveBeenCalledWith('v1', { active: false })
  })

  it('throws NotFoundError for missing venue', async () => {
    const repo = makeRepo({ findById: vi.fn().mockResolvedValue(null) })
    await expect(new ActivateVenue(repo).execute('missing', true))
      .rejects.toThrow(NotFoundError)
  })
})

describe('UpgradeVenueTier', () => {
  it('upgrades to premium', async () => {
    const repo = makeRepo()
    await new UpgradeVenueTier(repo).execute('v1', 'premium')
    expect(repo.update).toHaveBeenCalledWith('v1', { partnerTier: 'premium' })
  })

  it('throws NotFoundError for missing venue', async () => {
    const repo = makeRepo({ findById: vi.fn().mockResolvedValue(null) })
    await expect(new UpgradeVenueTier(repo).execute('missing', 'premium'))
      .rejects.toThrow(NotFoundError)
  })
})

describe('DeleteVenue', () => {
  it('deletes a venue', async () => {
    const repo = makeRepo()
    await new DeleteVenue(repo).execute('v1')
    expect(repo.delete).toHaveBeenCalledWith('v1')
  })

  it('throws NotFoundError for missing venue', async () => {
    const repo = makeRepo({ findById: vi.fn().mockResolvedValue(null) })
    await expect(new DeleteVenue(repo).execute('missing'))
      .rejects.toThrow(NotFoundError)
  })
})
