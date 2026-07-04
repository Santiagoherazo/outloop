// ─────────────────────────────────────────────────────────────────
// Admin / Users — Application Layer
// Use cases: ListUsers, BanUser, GrantPro, VerifyUser
// ─────────────────────────────────────────────────────────────────

import type { IUserRepository, PaginatedResult, User } from '@outloop/domain'
import { NotFoundError, ValidationError } from '@outloop/domain'

// ─── ListUsers ────────────────────────────────────────────────────
export interface ListUsersParams {
  page?: number
  limit?: number
  search?: string
  verified?: boolean
  isLocal?: boolean
}

export class ListUsers {
  constructor(private readonly userRepo: IUserRepository) {}

  async execute(params: ListUsersParams = {}): Promise<PaginatedResult<User>> {
    return this.userRepo.list({
      page: params.page ?? 1,
      limit: params.limit ?? 25,
      search: params.search,
      verified: params.verified,
      isLocal: params.isLocal,
    })
  }
}

// ─── BanUser ──────────────────────────────────────────────────────
export class BanUser {
  constructor(private readonly userRepo: IUserRepository) {}

  async execute(userId: string, reason: string): Promise<void> {
    if (!reason || reason.trim().length < 5) {
      throw new ValidationError('Ban reason must be at least 5 characters', 'reason')
    }

    const user = await this.userRepo.findById(userId)
    if (!user) {
      throw new NotFoundError('User', userId)
    }

    await this.userRepo.ban(userId, reason.trim())
  }
}

// ─── GrantPro ─────────────────────────────────────────────────────
export class GrantPro {
  constructor(private readonly userRepo: IUserRepository) {}

  async execute(userId: string, durationDays: number): Promise<void> {
    if (durationDays <= 0 || durationDays > 365) {
      throw new ValidationError('durationDays must be between 1 and 365', 'durationDays')
    }

    const user = await this.userRepo.findById(userId)
    if (!user) {
      throw new NotFoundError('User', userId)
    }

    const until = new Date()
    until.setDate(until.getDate() + durationDays)
    await this.userRepo.grantPro(userId, until)
  }
}

// ─── VerifyUser ───────────────────────────────────────────────────
export class VerifyUser {
  constructor(private readonly userRepo: IUserRepository) {}

  async execute(userId: string): Promise<User> {
    const user = await this.userRepo.findById(userId)
    if (!user) {
      throw new NotFoundError('User', userId)
    }
    return this.userRepo.update(userId, { onboardingCompleted: true })
  }
}
