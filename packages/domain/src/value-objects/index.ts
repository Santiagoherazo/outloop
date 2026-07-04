// ─────────────────────────────────────────────────────────────────
// @outloop/domain — Value Objects
// Immutable domain primitives with built-in validation
// ─────────────────────────────────────────────────────────────────

import { ValidationError } from '../errors'

// ─── PinCategory ──────────────────────────────────────────────────
export const PIN_CATEGORIES = [
  'tech',
  'arte',
  'naturaleza',
  'social',
  'food',
  'nuevos_comienzos',
] as const

export type PinCategoryValue = (typeof PIN_CATEGORIES)[number]

export class PinCategory {
  private constructor(readonly value: PinCategoryValue) {}

  static create(value: string): PinCategory {
    if (!PIN_CATEGORIES.includes(value as PinCategoryValue)) {
      throw new ValidationError(
        `Invalid category "${value}". Must be one of: ${PIN_CATEGORIES.join(', ')}`,
        'category'
      )
    }
    return new PinCategory(value as PinCategoryValue)
  }

  equals(other: PinCategory): boolean {
    return this.value === other.value
  }

  toString(): string {
    return this.value
  }
}

// ─── PinStatus ────────────────────────────────────────────────────
export const PIN_STATUSES = ['active', 'full', 'expired', 'cancelled'] as const
export type PinStatusValue = (typeof PIN_STATUSES)[number]

export class PinStatus {
  private constructor(readonly value: PinStatusValue) {}

  static create(value: string): PinStatus {
    if (!PIN_STATUSES.includes(value as PinStatusValue)) {
      throw new ValidationError(`Invalid status "${value}"`, 'status')
    }
    return new PinStatus(value as PinStatusValue)
  }

  static active(): PinStatus {
    return new PinStatus('active')
  }

  isActive(): boolean {
    return this.value === 'active'
  }

  isFull(): boolean {
    return this.value === 'full'
  }

  isExpired(): boolean {
    return this.value === 'expired' || this.value === 'cancelled'
  }

  canJoin(): boolean {
    return this.value === 'active'
  }

  toString(): string {
    return this.value
  }
}

// ─── CompatibilityScore ───────────────────────────────────────────
export class CompatibilityScore {
  private constructor(readonly value: number) {}

  static calculate(
    userInterests: string[],
    targetInterests: string[],
    userLanguages: string[],
    targetLanguages: string[],
    userIsLocal: boolean,
    targetIsLocal: boolean
  ): CompatibilityScore {
    let score = 0
    const maxScore = 100

    // Interests match — up to 60 points
    if (userInterests.length > 0 && targetInterests.length > 0) {
      const common = userInterests.filter((i) => targetInterests.includes(i))
      const union = new Set([...userInterests, ...targetInterests]).size
      score += Math.round((common.length / union) * 60)
    }

    // Language match — up to 30 points
    if (userLanguages.length > 0 && targetLanguages.length > 0) {
      const commonLangs = userLanguages.filter((l) => targetLanguages.includes(l))
      if (commonLangs.length > 0) {
        score += Math.min(30, commonLangs.length * 15)
      }
    }

    // Local/visitor diversity bonus — up to 10 points
    if (userIsLocal !== targetIsLocal) {
      score += 10 // Diversity bonus: local + visitor pairing
    }

    return new CompatibilityScore(Math.min(score, maxScore))
  }

  static zero(): CompatibilityScore {
    return new CompatibilityScore(0)
  }

  isHighMatch(): boolean {
    return this.value >= 70
  }

  isMediumMatch(): boolean {
    return this.value >= 40 && this.value < 70
  }

  label(): 'high' | 'medium' | 'low' {
    if (this.isHighMatch()) return 'high'
    if (this.isMediumMatch()) return 'medium'
    return 'low'
  }

  toString(): string {
    return `${this.value}%`
  }
}

// ─── Coordinates ──────────────────────────────────────────────────
export class Coordinates {
  private constructor(
    readonly lat: number,
    readonly lng: number
  ) {}

  static create(lat: number, lng: number): Coordinates {
    if (lat < -90 || lat > 90) {
      throw new ValidationError(`Invalid latitude: ${lat}`, 'lat')
    }
    if (lng < -180 || lng > 180) {
      throw new ValidationError(`Invalid longitude: ${lng}`, 'lng')
    }
    return new Coordinates(lat, lng)
  }

  distanceKmTo(other: Coordinates): number {
    const R = 6371
    const dLat = ((other.lat - this.lat) * Math.PI) / 180
    const dLng = ((other.lng - this.lng) * Math.PI) / 180
    const a =
      Math.sin(dLat / 2) ** 2 +
      Math.cos((this.lat * Math.PI) / 180) *
        Math.cos((other.lat * Math.PI) / 180) *
        Math.sin(dLng / 2) ** 2
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
  }

  toPlain(): { lat: number; lng: number } {
    return { lat: this.lat, lng: this.lng }
  }
}

// ─── UserGoal ─────────────────────────────────────────────────────
export const USER_GOALS = ['networking', 'friends', 'experiences', 'romantic'] as const
export type UserGoalValue = (typeof USER_GOALS)[number]

export class UserGoal {
  private constructor(readonly value: UserGoalValue) {}

  static create(value: string): UserGoal {
    if (!USER_GOALS.includes(value as UserGoalValue)) {
      throw new ValidationError(
        `Invalid goal "${value}". Must be one of: ${USER_GOALS.join(', ')}`,
        'goal'
      )
    }
    return new UserGoal(value as UserGoalValue)
  }

  label(): string {
    const labels: Record<UserGoalValue, string> = {
      networking: 'Networking profesional',
      friends: 'Hacer amigos',
      experiences: 'Vivir experiencias',
      romantic: 'Conexión romántica',
    }
    return labels[this.value]
  }

  emoji(): string {
    const emojis: Record<UserGoalValue, string> = {
      networking: '💼',
      friends: '🤝',
      experiences: '🌟',
      romantic: '💫',
    }
    return emojis[this.value]
  }
}
