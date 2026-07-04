// ─────────────────────────────────────────────────────────────────
// @outloop/domain — Ports (Output interfaces)
// Define WHAT the domain needs — not HOW it's implemented
// Infrastructure adapters implement these interfaces
// ─────────────────────────────────────────────────────────────────

import { User, Pin, Venue } from '../entities'
import { PinCategoryValue, PinStatusValue, UserGoalValue } from '../value-objects'

// ─── Pagination ───────────────────────────────────────────────────
export interface PaginationOptions {
  page?: number
  limit?: number
}

export interface PaginatedResult<T> {
  data: T[]
  total: number
  page: number
  limit: number
  hasMore: boolean
}

// ─── User Repository Port ─────────────────────────────────────────
export interface IUserRepository {
  findById(id: string): Promise<User | null>
  findByUsername(username: string): Promise<User | null>
  save(user: User): Promise<User>
  update(id: string, updates: Partial<{
    username: string
    displayName: string
    avatarUrl: string
    bio: string
    languages: string[]
    interests: string[]
    moodTags: string[]
    isLocal: boolean
    homeCountry: string | null
    goals: UserGoalValue[]
    onboardingCompleted: boolean
  }>): Promise<User>
  findCompatibleUsers(userId: string, limit?: number): Promise<Array<{
    user: User
    score: number
  }>>
  list(opts?: PaginationOptions & {
    search?: string
    verified?: boolean
    isLocal?: boolean
  }): Promise<PaginatedResult<User>>
  ban(id: string, reason: string): Promise<void>
  grantPro(id: string, until: Date): Promise<void>
}

// ─── Pin Repository Port ──────────────────────────────────────────
export interface IPinRepository {
  findById(id: string): Promise<Pin | null>
  findActive(opts?: {
    lat?: number
    lng?: number
    radiusKm?: number
    category?: PinCategoryValue
    userId?: string
  }): Promise<Pin[]>
  create(pin: Omit<Pin['toPlain'] extends () => infer R ? R : never,
    'id' | 'createdAt' | 'memberCount'>): Promise<Pin>
  updateStatus(id: string, status: PinStatusValue): Promise<void>
  expireOldPins(): Promise<number>
  list(opts?: PaginationOptions & {
    status?: PinStatusValue
    category?: PinCategoryValue
    creatorId?: string
  }): Promise<PaginatedResult<Pin>>
  delete(id: string, requesterId: string): Promise<void>
}

// ─── Venue Repository Port ────────────────────────────────────────
export interface IVenueRepository {
  findById(id: string): Promise<Venue | null>
  findActive(opts?: {
    lat?: number
    lng?: number
    radiusKm?: number
    category?: string
  }): Promise<Venue[]>
  create(venue: Omit<Venue['toPlain'] extends () => infer R ? R : never,
    'id' | 'createdAt'>): Promise<Venue>
  update(id: string, updates: Partial<{
    name: string
    category: string
    address: string
    neighborhood: string
    discountPct: number
    partnerTier: 'basic' | 'premium'
    active: boolean
    photoUrls: string[]
    hours: string
    description: string
  }>): Promise<Venue>
  delete(id: string): Promise<void>
  list(opts?: PaginationOptions & {
    active?: boolean
    category?: string
    partnerTier?: 'basic' | 'premium'
  }): Promise<PaginatedResult<Venue>>
}

// ─── AI Service Port ──────────────────────────────────────────────
export interface IIcebreakerParams {
  pinTitle: string
  pinCategory: string
  members: Array<{
    displayName: string
    interests: string[]
    isLocal: boolean
    homeCountry: string | null
  }>
}

export interface IAIService {
  generateIcebreaker(params: IIcebreakerParams): Promise<string>
  generateBio(interests: string[], goals: string[], isLocal: boolean): Promise<string>
}

// ─── Email Service Port ───────────────────────────────────────────
export interface IEmailPayload {
  to: string
  subject: string
  html: string
  text?: string
}

export interface IEmailService {
  send(payload: IEmailPayload): Promise<void>
  sendWelcome(to: string, displayName: string): Promise<void>
  sendPinInvite(to: string, inviterName: string, pinTitle: string, pinId: string): Promise<void>
}

// ─── Push Notification Port ───────────────────────────────────────
export interface IPushPayload {
  userId: string
  title: string
  body: string
  data?: Record<string, string>
}

export interface IPushService {
  send(payload: IPushPayload): Promise<void>
  sendToMany(userIds: string[], payload: Omit<IPushPayload, 'userId'>): Promise<void>
  registerToken(userId: string, token: string, platform: 'android' | 'ios'): Promise<void>
}

// ─── Storage Service Port ─────────────────────────────────────────
export interface IStorageService {
  upload(
    bucket: string,
    path: string,
    file: Blob | Buffer,
    contentType: string
  ): Promise<{ url: string; path: string }>
  delete(bucket: string, path: string): Promise<void>
  getPublicUrl(bucket: string, path: string): string
}

// ─── Metrics / Admin Port ─────────────────────────────────────────
export interface IMetricsRepository {
  getDashboardStats(): Promise<{
    totalUsers: number
    activeUsersToday: number
    activePins: number
    pinsCreatedToday: number
    messagesTotal: number
    messagesToday: number
    newUsersThisWeek: number
    topCategories: Array<{ category: string; count: number }>
  }>
  getUserGrowth(days: number): Promise<Array<{ date: string; count: number }>>
  getPinActivity(days: number): Promise<Array<{ date: string; count: number }>>
}

// ─── Auth Port ────────────────────────────────────────────────────
export interface IAuthService {
  getCurrentUserId(): Promise<string | null>
  signOut(): Promise<void>
  isAdmin(userId: string): Promise<boolean>
}
