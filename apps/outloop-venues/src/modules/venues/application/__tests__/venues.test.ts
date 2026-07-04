// ─────────────────────────────────────────────────────────────────
// Venues Portal — Application Tests
// ─────────────────────────────────────────────────────────────────

import { describe, it, expect, vi } from 'vitest'
import { RegisterVenue, UpdateVenue, type RegisterVenueInput } from '../index'
import { Venue, Coordinates, ValidationError, NotFoundError } from '@outloop/domain'
import type { IVenueRepository } from '@outloop/domain'

const makeVenue = (id = 'v1') =>
  Venue.create({
    id, name: 'Pergamino', category: 'cafe',
    coordinates: Coordinates.create(6.2088, -75.5676),
    address: 'Av. El Poblado #40B-18', neighborhood: 'El Poblado',
    discountPct: 10, partnerTier: 'basic', active: false,
    photoUrls: [], hours: '8am - 8pm', description: 'Café artesanal',
    createdAt: new Date(),
  })

const baseInput: RegisterVenueInput = {
  name: 'Pergamino Café',
  category: 'cafe',
  lat: 6.2088,
  lng: -75.5676,
  address: 'Av. El Poblado #40B-18',
  neighborhood: 'El Poblado',
  discountPct: 10,
  hours: '8am - 8pm',
  description: 'El mejor café de Medellín',
}

function makeRepo(overrides: Partial<IVenueRepository> = {}): IVenueRepository {
  return {
    findById: vi.fn().mockResolvedValue(makeVenue()),
    findActive: vi.fn().mockResolvedValue([]),
    create: vi.fn().mockResolvedValue(makeVenue()),
    update: vi.fn().mockResolvedValue(makeVenue()),
    delete: vi.fn().mockResolvedValue(undefined),
    list: vi.fn().mockResolvedValue({ data: [], total: 0, page: 1, limit: 25, hasMore: false }),
    ...overrides,
  }
}

describe('RegisterVenue', () => {
  it('registers a valid venue', async () => {
    const repo = makeRepo()
    const useCase = new RegisterVenue(repo)
    const result = await useCase.execute(baseInput)
    expect(repo.create).toHaveBeenCalledWith(
      expect.objectContaining({
        name: 'Pergamino Café',
        active: false, // starts inactive pending approval
        partnerTier: 'basic',
      })
    )
    expect(result.id).toBe('v1')
  })

  it('trims name and address', async () => {
    const repo = makeRepo()
    const useCase = new RegisterVenue(repo)
    await useCase.execute({ ...baseInput, name: '  Pergamino  ', address: '  Av. El Poblado  ' })
    expect(repo.create).toHaveBeenCalledWith(
      expect.objectContaining({ name: 'Pergamino', address: 'Av. El Poblado' })
    )
  })

  it('throws on short name', async () => {
    const repo = makeRepo()
    const useCase = new RegisterVenue(repo)
    await expect(useCase.execute({ ...baseInput, name: 'Ab' }))
      .rejects.toThrow(ValidationError)
  })

  it('throws on missing address', async () => {
    const repo = makeRepo()
    const useCase = new RegisterVenue(repo)
    await expect(useCase.execute({ ...baseInput, address: 'ab' }))
      .rejects.toThrow(ValidationError)
  })

  it('throws on invalid discount', async () => {
    const repo = makeRepo()
    const useCase = new RegisterVenue(repo)
    await expect(useCase.execute({ ...baseInput, discountPct: 150 }))
      .rejects.toThrow(ValidationError)
    await expect(useCase.execute({ ...baseInput, discountPct: -5 }))
      .rejects.toThrow(ValidationError)
  })

  it('throws on missing hours', async () => {
    const repo = makeRepo()
    const useCase = new RegisterVenue(repo)
    await expect(useCase.execute({ ...baseInput, hours: '' }))
      .rejects.toThrow(ValidationError)
  })

  it('throws on invalid coordinates via Coordinates value object', async () => {
    const repo = makeRepo()
    const useCase = new RegisterVenue(repo)
    await expect(useCase.execute({ ...baseInput, lat: 999 }))
      .rejects.toThrow()
  })
})

describe('UpdateVenue', () => {
  it('updates venue successfully', async () => {
    const repo = makeRepo()
    const useCase = new UpdateVenue(repo)
    await useCase.execute('v1', { discountPct: 15 })
    expect(repo.update).toHaveBeenCalledWith('v1', { discountPct: 15 })
  })

  it('throws NotFoundError for missing venue', async () => {
    const repo = makeRepo({ findById: vi.fn().mockResolvedValue(null) })
    const useCase = new UpdateVenue(repo)
    await expect(useCase.execute('missing', { name: 'New' }))
      .rejects.toThrow(NotFoundError)
  })

  it('throws on invalid discount in update', async () => {
    const repo = makeRepo()
    const useCase = new UpdateVenue(repo)
    await expect(useCase.execute('v1', { discountPct: 200 }))
      .rejects.toThrow(ValidationError)
  })
})
