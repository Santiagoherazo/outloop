
import { BusinessRuleError } from '../errors'
import {
  PinCategory,
  PinStatus,
  Coordinates,
  CompatibilityScore,
  UserGoalValue,
} from '../value-objects'

export interface UserProps {
  id: string
  username: string | null
  displayName: string
  avatarUrl: string | null
  bio: string | null
  languages: string[]
  interests: string[]
  moodTags: string[]
  isLocal: boolean
  homeCountry: string | null
  verified: boolean
  /** Habilita publicar en el módulo "Promoción de Inmuebles" — admin-only,
   * nadie se auto-nombra agente. Ver supabase/migrations/setup.sql. */
  isRealEstateAgent: boolean
  proUntil: Date | null
  goals: UserGoalValue[]
  onboardingCompleted: boolean
  deactivated: boolean
  deactivatedAt: Date | null
  deactivationReason: string | null
  createdAt: Date
}

export class User {
  private constructor(private readonly props: UserProps) {}

  static create(props: UserProps): User {
    return new User(props)
  }

  get id(): string { return this.props.id }
  get username(): string | null { return this.props.username }
  get displayName(): string { return this.props.displayName }
  get avatarUrl(): string | null { return this.props.avatarUrl }
  get bio(): string | null { return this.props.bio }
  get languages(): string[] { return this.props.languages }
  get interests(): string[] { return this.props.interests }
  get moodTags(): string[] { return this.props.moodTags }
  get isLocal(): boolean { return this.props.isLocal }
  get homeCountry(): string | null { return this.props.homeCountry }
  get verified(): boolean { return this.props.verified }
  get isRealEstateAgent(): boolean { return this.props.isRealEstateAgent }
  get proUntil(): Date | null { return this.props.proUntil }
  get goals(): UserGoalValue[] { return this.props.goals }
  get onboardingCompleted(): boolean { return this.props.onboardingCompleted }
  get deactivated(): boolean { return this.props.deactivated }
  get deactivatedAt(): Date | null { return this.props.deactivatedAt }
  get deactivationReason(): string | null { return this.props.deactivationReason }
  get createdAt(): Date { return this.props.createdAt }

  isPro(): boolean {
    if (!this.props.proUntil) return false
    return this.props.proUntil > new Date()
  }

  /** Cuenta desactivada (por el usuario o un admin): no se borra ningún dato,
   * solo se oculta/inhabilita y queda registrado en el historial. Distinto de
   * `banned`, que es una sanción por incumplir políticas. */
  isActive(): boolean {
    return !this.props.deactivated
  }

  needsOnboarding(): boolean {
    return !this.props.onboardingCompleted
  }

  calculateCompatibilityWith(other: User): CompatibilityScore {
    return CompatibilityScore.calculate(
      this.props.interests,
      other.interests,
      this.props.languages,
      other.languages,
      this.props.isLocal,
      other.isLocal
    )
  }

  toPlain(): UserProps {
    return { ...this.props }
  }
}

export interface PinProps {
  id: string
  creatorId: string
  title: string
  description: string | null
  category: PinCategory
  coordinates: Coordinates
  venueId: string | null
  venueName: string | null
  maxMembers: number
  expiresAt: Date
  status: PinStatus
  meetingPoint: string | null
  memberCount: number
  createdAt: Date
}

export class Pin {
  private constructor(private readonly props: PinProps) {}

  static create(props: PinProps): Pin {
    if (props.maxMembers < 2 || props.maxMembers > 12) {
      throw new BusinessRuleError('maxMembers must be between 2 and 12')
    }
    if (props.expiresAt <= new Date()) {
      throw new BusinessRuleError('Pin expiry date must be in the future')
    }
    return new Pin(props)
  }

  get id(): string { return this.props.id }
  get creatorId(): string { return this.props.creatorId }
  get title(): string { return this.props.title }
  get description(): string | null { return this.props.description }
  get category(): PinCategory { return this.props.category }
  get coordinates(): Coordinates { return this.props.coordinates }
  get venueId(): string | null { return this.props.venueId }
  get venueName(): string | null { return this.props.venueName }
  get maxMembers(): number { return this.props.maxMembers }
  get expiresAt(): Date { return this.props.expiresAt }
  get status(): PinStatus { return this.props.status }
  get meetingPoint(): string | null { return this.props.meetingPoint }
  get memberCount(): number { return this.props.memberCount }
  get createdAt(): Date { return this.props.createdAt }

  canJoin(userId: string): boolean {
    if (!this.props.status.canJoin()) return false
    if (this.props.memberCount >= this.props.maxMembers) return false
    if (this.props.creatorId === userId) return false
    return true
  }

  isExpired(): boolean {
    return this.props.expiresAt <= new Date() || this.props.status.isExpired()
  }

  spotsLeft(): number {
    return Math.max(0, this.props.maxMembers - this.props.memberCount)
  }

  distanceKmFrom(coords: Coordinates): number {
    return this.props.coordinates.distanceKmTo(coords)
  }

  toPlain(): PinProps {
    return { ...this.props }
  }
}

export interface VenueProps {
  id: string
  name: string
  category: string
  coordinates: Coordinates
  city: string
  address: string | null
  neighborhood: string | null
  email: string | null
  phone: string | null
  discountPct: number
  partnerTier: 'basic' | 'premium'
  active: boolean
  photoUrls: string[]
  hours: string | null
  description: string | null
  createdAt: Date
}

export class Venue {
  private constructor(private readonly props: VenueProps) {}

  static create(props: VenueProps): Venue {
    if (props.discountPct < 0 || props.discountPct > 100) {
      throw new BusinessRuleError('discountPct must be between 0 and 100')
    }
    return new Venue(props)
  }

  get id(): string { return this.props.id }
  get name(): string { return this.props.name }
  get category(): string { return this.props.category }
  get coordinates(): Coordinates { return this.props.coordinates }
  get city(): string { return this.props.city }
  get address(): string | null { return this.props.address }
  get neighborhood(): string | null { return this.props.neighborhood }
  get email(): string | null { return this.props.email }
  get phone(): string | null { return this.props.phone }
  get discountPct(): number { return this.props.discountPct }
  get partnerTier(): 'basic' | 'premium' { return this.props.partnerTier }
  get active(): boolean { return this.props.active }
  get photoUrls(): string[] { return this.props.photoUrls }
  get hours(): string | null { return this.props.hours }
  get description(): string | null { return this.props.description }
  get createdAt(): Date { return this.props.createdAt }

  isPremium(): boolean {
    return this.props.partnerTier === 'premium'
  }

  toPlain(): VenueProps {
    return { ...this.props }
  }
}
