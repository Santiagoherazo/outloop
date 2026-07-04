// ─────────────────────────────────────────────────────────────────
// Admin / Pins — Application Layer
// Use cases: ListPins, CancelPin, FeaturePin
// ─────────────────────────────────────────────────────────────────

import type { IPinRepository, PaginatedResult } from '@outloop/domain'
import { Pin, NotFoundError } from '@outloop/domain'
import type { PinCategoryValue, PinStatusValue } from '@outloop/domain'

export class ListPins {
  constructor(private readonly pinRepo: IPinRepository) {}

  async execute(opts?: {
    page?: number
    limit?: number
    status?: PinStatusValue
    category?: PinCategoryValue
    creatorId?: string
  }): Promise<PaginatedResult<Pin>> {
    return this.pinRepo.list(opts)
  }
}

export class CancelPin {
  constructor(private readonly pinRepo: IPinRepository) {}

  async execute(pinId: string): Promise<void> {
    const pin = await this.pinRepo.findById(pinId)
    if (!pin) throw new NotFoundError('Pin', pinId)
    await this.pinRepo.updateStatus(pinId, 'cancelled')
  }
}

export class ExpireStalePins {
  constructor(private readonly pinRepo: IPinRepository) {}

  async execute(): Promise<{ expired: number }> {
    const count = await this.pinRepo.expireOldPins()
    return { expired: count }
  }
}
