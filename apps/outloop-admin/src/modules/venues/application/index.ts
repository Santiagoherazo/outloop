// ─────────────────────────────────────────────────────────────────
// Admin / Venues — Application Layer
// Use cases: ListVenues, ActivateVenue, UpgradeVenueTier, DeleteVenue
// ─────────────────────────────────────────────────────────────────

import type { IVenueRepository, PaginatedResult } from '@outloop/domain'
import { Venue, NotFoundError } from '@outloop/domain'

// ─── ListVenues ───────────────────────────────────────────────────
export class ListVenues {
  constructor(private readonly venueRepo: IVenueRepository) {}

  async execute(opts?: {
    page?: number
    limit?: number
    active?: boolean
    category?: string
    partnerTier?: 'basic' | 'premium'
  }): Promise<PaginatedResult<Venue>> {
    return this.venueRepo.list(opts)
  }
}

// ─── ActivateVenue ────────────────────────────────────────────────
export class ActivateVenue {
  constructor(private readonly venueRepo: IVenueRepository) {}

  async execute(venueId: string, active: boolean): Promise<Venue> {
    const venue = await this.venueRepo.findById(venueId)
    if (!venue) throw new NotFoundError('Venue', venueId)
    return this.venueRepo.update(venueId, { active })
  }
}

// ─── UpgradeVenueTier ─────────────────────────────────────────────
export class UpgradeVenueTier {
  constructor(private readonly venueRepo: IVenueRepository) {}

  async execute(venueId: string, tier: 'basic' | 'premium'): Promise<Venue> {
    const venue = await this.venueRepo.findById(venueId)
    if (!venue) throw new NotFoundError('Venue', venueId)
    return this.venueRepo.update(venueId, { partnerTier: tier })
  }
}

// ─── DeleteVenue ──────────────────────────────────────────────────
export class DeleteVenue {
  constructor(private readonly venueRepo: IVenueRepository) {}

  async execute(venueId: string): Promise<void> {
    const venue = await this.venueRepo.findById(venueId)
    if (!venue) throw new NotFoundError('Venue', venueId)
    await this.venueRepo.delete(venueId)
  }
}
