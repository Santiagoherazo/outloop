
import { describe, it, expect } from 'vitest'
import { User, Pin, Venue } from '../entities'
import { PinCategory, PinStatus, Coordinates } from '../value-objects'
import { BusinessRuleError } from '../errors'

const makeUser = (overrides: Partial<Parameters<typeof User.create>[0]> = {}) =>
  User.create({
    id: 'user-1',
    username: 'santiago',
    displayName: 'Santiago',
    avatarUrl: null,
    bio: null,
    languages: ['es', 'en'],
    interests: ['tech', 'arte'],
    moodTags: [],
    isLocal: true,
    homeCountry: 'Colombia',
    verified: false,
    isRealEstateAgent: false,
    proUntil: null,
    goals: ['networking'],
    onboardingCompleted: true,
    deactivated: false,
    deactivatedAt: null,
    deactivationReason: null,
    createdAt: new Date(),
    ...overrides,
  })

const makePin = (overrides: Partial<Parameters<typeof Pin.create>[0]> = {}) =>
  Pin.create({
    id: 'pin-1',
    creatorId: 'user-2',
    title: 'Tech meetup',
    description: null,
    category: PinCategory.create('tech'),
    coordinates: Coordinates.create(6.2442, -75.5636),
    venueId: null,
    venueName: null,
    maxMembers: 6,
    expiresAt: new Date(Date.now() + 2 * 60 * 60 * 1000),
    status: PinStatus.active(),
    meetingPoint: null,
    memberCount: 2,
    createdAt: new Date(),
    ...overrides,
  })

describe('User entity', () => {
  it('creates a user with correct properties', () => {
    const user = makeUser()
    expect(user.id).toBe('user-1')
    expect(user.displayName).toBe('Santiago')
    expect(user.isLocal).toBe(true)
  })

  it('isPro returns false when proUntil is null', () => {
    const user = makeUser({ proUntil: null })
    expect(user.isPro()).toBe(false)
  })

  it('isPro returns false when proUntil is in the past', () => {
    const user = makeUser({ proUntil: new Date(Date.now() - 1000) })
    expect(user.isPro()).toBe(false)
  })

  it('isPro returns true when proUntil is in the future', () => {
    const user = makeUser({ proUntil: new Date(Date.now() + 86400000) })
    expect(user.isPro()).toBe(true)
  })

  it('needsOnboarding returns true when not completed', () => {
    const user = makeUser({ onboardingCompleted: false })
    expect(user.needsOnboarding()).toBe(true)
  })

  it('calculates compatibility between users', () => {
    const userA = makeUser({ interests: ['tech', 'arte'], languages: ['es'] })
    const userB = makeUser({ id: 'user-2', interests: ['tech', 'arte'], languages: ['es'], isLocal: false })
    const score = userA.calculateCompatibilityWith(userB)
    expect(score.value).toBeGreaterThan(0)
  })
})

describe('Pin entity', () => {
  it('creates a pin with correct properties', () => {
    const pin = makePin()
    expect(pin.id).toBe('pin-1')
    expect(pin.title).toBe('Tech meetup')
    expect(pin.spotsLeft()).toBe(4)
  })

  it('throws if maxMembers < 2', () => {
    expect(() => makePin({ maxMembers: 1 })).toThrow(BusinessRuleError)
  })

  it('throws if maxMembers > 12', () => {
    expect(() => makePin({ maxMembers: 13 })).toThrow(BusinessRuleError)
  })

  it('throws if expiresAt is in the past', () => {
    expect(() =>
      makePin({ expiresAt: new Date(Date.now() - 1000) })
    ).toThrow(BusinessRuleError)
  })

  it('canJoin returns false for creator', () => {
    const pin = makePin({ creatorId: 'user-1' })
    expect(pin.canJoin('user-1')).toBe(false)
  })

  it('canJoin returns false when full', () => {
    const pin = makePin({ maxMembers: 2, memberCount: 2 })
    expect(pin.canJoin('user-3')).toBe(false)
  })

  it('canJoin returns true for eligible user', () => {
    const pin = makePin()
    expect(pin.canJoin('user-3')).toBe(true)
  })

  it('isExpired returns true for expired status', () => {
    const pin = makePin({ status: PinStatus.create('expired') })
    expect(pin.isExpired()).toBe(true)
  })

  it('distanceKmFrom calculates correctly', () => {
    const pin = makePin({
      coordinates: Coordinates.create(6.2442, -75.5636),
    })
    const userCoords = Coordinates.create(6.2088, -75.5676)
    const dist = pin.distanceKmFrom(userCoords)
    expect(dist).toBeGreaterThan(0)
    expect(dist).toBeLessThan(10)
  })
})

describe('Venue entity', () => {
  it('creates a venue correctly', () => {
    const venue = Venue.create({
      id: 'venue-1',
      name: 'Pergamino Café',
      category: 'cafe',
      coordinates: Coordinates.create(6.2088, -75.5676),
      city: 'medellin',
      address: 'Av. El Poblado #40B-18',
      neighborhood: 'El Poblado',
      email: null,
      phone: null,
      discountPct: 10,
      partnerTier: 'premium',
      active: true,
      photoUrls: [],
      hours: null,
      description: null,
      createdAt: new Date(),
    })
    expect(venue.isPremium()).toBe(true)
    expect(venue.discountPct).toBe(10)
  })

  it('throws if discountPct is out of range', () => {
    expect(() =>
      Venue.create({
        id: 'v',
        name: 'Test',
        category: 'cafe',
        coordinates: Coordinates.create(0, 0),
        city: 'medellin',
        address: null,
        neighborhood: null,
      email: null,
      phone: null,
        discountPct: 101,
        partnerTier: 'basic',
        active: true,
        photoUrls: [],
        hours: null,
        description: null,
        createdAt: new Date(),
      })
    ).toThrow(BusinessRuleError)
  })
})
