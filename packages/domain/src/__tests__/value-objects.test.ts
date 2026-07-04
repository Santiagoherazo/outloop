// ─────────────────────────────────────────────────────────────────
// @outloop/domain — Tests: Value Objects
// ─────────────────────────────────────────────────────────────────

import { describe, it, expect } from 'vitest'
import {
  PinCategory,
  PinStatus,
  CompatibilityScore,
  Coordinates,
  UserGoal,
} from '../value-objects'
import { ValidationError } from '../errors'

describe('PinCategory', () => {
  it('creates valid category', () => {
    const cat = PinCategory.create('tech')
    expect(cat.value).toBe('tech')
    expect(cat.toString()).toBe('tech')
  })

  it('throws on invalid category', () => {
    expect(() => PinCategory.create('invalid')).toThrow(ValidationError)
  })

  it('equality works', () => {
    const a = PinCategory.create('tech')
    const b = PinCategory.create('tech')
    const c = PinCategory.create('arte')
    expect(a.equals(b)).toBe(true)
    expect(a.equals(c)).toBe(false)
  })

  it('accepts all valid categories', () => {
    const valid = ['tech', 'arte', 'naturaleza', 'social', 'food', 'nuevos_comienzos']
    valid.forEach((v) => expect(() => PinCategory.create(v)).not.toThrow())
  })
})

describe('PinStatus', () => {
  it('creates active status', () => {
    const s = PinStatus.active()
    expect(s.isActive()).toBe(true)
    expect(s.canJoin()).toBe(true)
  })

  it('full status cannot join', () => {
    const s = PinStatus.create('full')
    expect(s.isFull()).toBe(true)
    expect(s.canJoin()).toBe(false)
  })

  it('expired status is expired', () => {
    const s = PinStatus.create('expired')
    expect(s.isExpired()).toBe(true)
    expect(s.canJoin()).toBe(false)
  })

  it('throws on invalid status', () => {
    expect(() => PinStatus.create('unknown')).toThrow(ValidationError)
  })
})

describe('CompatibilityScore', () => {
  it('calculates high score for matching interests', () => {
    const score = CompatibilityScore.calculate(
      ['tech', 'arte', 'musica'],
      ['tech', 'arte', 'musica'],
      ['es', 'en'],
      ['es', 'en'],
      true,
      true
    )
    expect(score.value).toBeGreaterThanOrEqual(70)
    expect(score.label()).toBe('high')
    expect(score.isHighMatch()).toBe(true)
  })

  it('gives diversity bonus for local/visitor pairing', () => {
    const withDiversity = CompatibilityScore.calculate(
      ['tech'], ['tech'], ['es'], ['es'], true, false
    )
    const withoutDiversity = CompatibilityScore.calculate(
      ['tech'], ['tech'], ['es'], ['es'], true, true
    )
    expect(withDiversity.value).toBeGreaterThan(withoutDiversity.value)
  })

  it('returns zero for no common interests or languages', () => {
    const score = CompatibilityScore.calculate(
      ['tech'], ['arte'], ['es'], ['en'], true, true
    )
    expect(score.value).toBe(0)
    expect(score.label()).toBe('low')
  })

  it('caps at 100', () => {
    const score = CompatibilityScore.calculate(
      ['a', 'b', 'c', 'd', 'e'],
      ['a', 'b', 'c', 'd', 'e'],
      ['es', 'en', 'fr'],
      ['es', 'en', 'fr'],
      true,
      false
    )
    expect(score.value).toBeLessThanOrEqual(100)
  })

  it('zero() returns 0', () => {
    expect(CompatibilityScore.zero().value).toBe(0)
  })
})

describe('Coordinates', () => {
  it('creates valid coordinates', () => {
    const c = Coordinates.create(6.2442, -75.5636)
    expect(c.lat).toBe(6.2442)
    expect(c.lng).toBe(-75.5636)
  })

  it('throws on invalid latitude', () => {
    expect(() => Coordinates.create(91, 0)).toThrow(ValidationError)
    expect(() => Coordinates.create(-91, 0)).toThrow(ValidationError)
  })

  it('throws on invalid longitude', () => {
    expect(() => Coordinates.create(0, 181)).toThrow(ValidationError)
    expect(() => Coordinates.create(0, -181)).toThrow(ValidationError)
  })

  it('calculates distance between Medellín points', () => {
    const center = Coordinates.create(6.2442, -75.5636)
    const poblado = Coordinates.create(6.2088, -75.5676)
    const dist = center.distanceKmTo(poblado)
    expect(dist).toBeGreaterThan(3)
    expect(dist).toBeLessThan(6)
  })
})

describe('UserGoal', () => {
  it('creates valid goals', () => {
    const goal = UserGoal.create('networking')
    expect(goal.value).toBe('networking')
    expect(goal.emoji()).toBe('💼')
    expect(goal.label()).toBe('Networking profesional')
  })

  it('throws on invalid goal', () => {
    expect(() => UserGoal.create('invalid')).toThrow(ValidationError)
  })
})
