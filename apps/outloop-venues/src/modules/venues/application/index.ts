// ─────────────────────────────────────────────────────────────────
// Venues Portal — Application Layer
// Use cases: RegisterVenue, UpdateVenue, GetVenueStats
// ─────────────────────────────────────────────────────────────────

import { ValidationError, NotFoundError } from '@outloop/domain'
import { Venue, Coordinates } from '@outloop/domain'
import type { IVenueRepository } from '@outloop/domain'

export interface RegisterVenueInput {
  name: string
  category: string
  lat: number
  lng: number
  address: string
  neighborhood: string
  discountPct: number
  hours: string
  description: string
  photoUrls?: string[]
}

// ─── RegisterVenue ────────────────────────────────────────────────
export class RegisterVenue {
  constructor(private readonly venueRepo: IVenueRepository) {}

  async execute(input: RegisterVenueInput): Promise<Venue> {
    if (!input.name || input.name.trim().length < 3) {
      throw new ValidationError('El nombre debe tener al menos 3 caracteres', 'name')
    }
    if (!input.address || input.address.trim().length < 5) {
      throw new ValidationError('La dirección es obligatoria', 'address')
    }
    if (input.discountPct < 0 || input.discountPct > 100) {
      throw new ValidationError('El descuento debe ser entre 0 y 100', 'discountPct')
    }
    if (!input.hours || input.hours.trim().length === 0) {
      throw new ValidationError('Los horarios son obligatorios', 'hours')
    }

    const coordinates = Coordinates.create(input.lat, input.lng)

    return this.venueRepo.create({
      name: input.name.trim(),
      category: input.category,
      coordinates,
      address: input.address.trim(),
      neighborhood: input.neighborhood.trim(),
      discountPct: input.discountPct,
      partnerTier: 'basic',
      active: false, // pending admin approval
      photoUrls: input.photoUrls ?? [],
      hours: input.hours.trim(),
      description: input.description.trim(),
    })
  }
}

// ─── UpdateVenue ──────────────────────────────────────────────────
export type UpdateVenueInput = Partial<Omit<RegisterVenueInput, 'lat' | 'lng'>>

export class UpdateVenue {
  constructor(private readonly venueRepo: IVenueRepository) {}

  async execute(venueId: string, input: UpdateVenueInput): Promise<Venue> {
    const existing = await this.venueRepo.findById(venueId)
    if (!existing) throw new NotFoundError('Venue', venueId)

    if (input.discountPct !== undefined && (input.discountPct < 0 || input.discountPct > 100)) {
      throw new ValidationError('El descuento debe ser entre 0 y 100', 'discountPct')
    }

    return this.venueRepo.update(venueId, input)
  }
}

// ─── GetVenueStats (placeholder — extend with real analytics later) ──
export interface VenueStats {
  venueId: string
  venueName: string
  pinsAssociated: number
  totalMembers: number
  avgRating: number | null
}

export class GetVenueStats {
  constructor(private readonly venueRepo: IVenueRepository) {}

  async execute(venueId: string): Promise<VenueStats> {
    const venue = await this.venueRepo.findById(venueId)
    if (!venue) throw new NotFoundError('Venue', venueId)

    // In future: join with pins + ratings tables
    return {
      venueId: venue.id,
      venueName: venue.name,
      pinsAssociated: 0,
      totalMembers: 0,
      avgRating: null,
    }
  }
}
