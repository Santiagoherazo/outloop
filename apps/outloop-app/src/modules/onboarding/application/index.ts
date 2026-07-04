// ─────────────────────────────────────────────────────────────────
// Onboarding — Application Layer
// Use case: CompleteOnboarding
// ─────────────────────────────────────────────────────────────────

import { ValidationError } from '@outloop/domain'
import type { IUserRepository } from '@outloop/domain'
import type { UserGoalValue } from '@outloop/domain'

export interface OnboardingData {
  displayName: string
  username: string
  isLocal: boolean
  homeCountry: string | null
  languages: string[]
  interests: string[]
  goals: UserGoalValue[]
  avatarUrl?: string | null
}

export class CompleteOnboarding {
  constructor(private readonly userRepo: IUserRepository) {}

  async execute(userId: string, data: OnboardingData): Promise<void> {
    if (!data.displayName || data.displayName.trim().length < 2) {
      throw new ValidationError('El nombre debe tener al menos 2 caracteres', 'displayName')
    }
    if (!data.username || data.username.trim().length < 3) {
      throw new ValidationError('El username debe tener al menos 3 caracteres', 'username')
    }
    if (!/^[a-z0-9_]+$/.test(data.username)) {
      throw new ValidationError('El username solo puede tener letras minúsculas, números y guiones bajos', 'username')
    }
    if (data.interests.length < 2) {
      throw new ValidationError('Selecciona al menos 2 intereses', 'interests')
    }
    if (data.goals.length === 0) {
      throw new ValidationError('Selecciona al menos 1 objetivo', 'goals')
    }
    if (data.languages.length === 0) {
      throw new ValidationError('Selecciona al menos 1 idioma', 'languages')
    }

    // Check username uniqueness
    const existing = await this.userRepo.findByUsername(data.username.trim().toLowerCase())
    if (existing && existing.id !== userId) {
      throw new ValidationError('Este username ya está en uso', 'username')
    }

    await this.userRepo.update(userId, {
      displayName: data.displayName.trim(),
      username: data.username.trim().toLowerCase(),
      isLocal: data.isLocal,
      homeCountry: data.homeCountry,
      languages: data.languages,
      interests: data.interests,
      goals: data.goals,
      avatarUrl: data.avatarUrl ?? undefined,
      onboardingCompleted: true,
    })
  }
}
