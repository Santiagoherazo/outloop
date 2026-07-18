import { describe, it, expect, vi, afterEach } from 'vitest'
import {
  getCountdown,
  getUrgencyLevel,
  getExpiryDate,
  getInitials,
  truncate,
  getDistanceKm,
  formatDistance,
  timeAgo,
  MEDELLIN_CENTER,
  nearestCity,
} from '../index'

afterEach(() => {
  vi.useRealTimers()
})

describe('getCountdown', () => {
  it('returns "Expirado" once the time has passed', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-01-01T12:00:00Z'))
    expect(getCountdown('2026-01-01T11:59:00Z')).toBe('Expirado')
  })

  it('returns "Expirado" at the exact expiry instant', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-01-01T12:00:00Z'))
    expect(getCountdown('2026-01-01T12:00:00Z')).toBe('Expirado')
  })

  it('shows only minutes when under an hour', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-01-01T12:00:00Z'))
    expect(getCountdown('2026-01-01T12:45:00Z')).toBe('45m')
  })

  it('shows hours and minutes when over an hour', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-01-01T12:00:00Z'))
    expect(getCountdown('2026-01-01T14:30:00Z')).toBe('2h 30m')
  })

  it('omits minutes when they are exactly zero', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-01-01T12:00:00Z'))
    expect(getCountdown('2026-01-01T15:00:00Z')).toBe('3h')
  })
})

describe('getUrgencyLevel', () => {
  it('is "critical" at exactly 15 minutes', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-01-01T12:00:00Z'))
    expect(getUrgencyLevel('2026-01-01T12:15:00Z')).toBe('critical')
  })

  it('is "warning" at exactly 45 minutes', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-01-01T12:00:00Z'))
    expect(getUrgencyLevel('2026-01-01T12:45:00Z')).toBe('warning')
  })

  it('is "warning" at 16 minutes (just past critical)', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-01-01T12:00:00Z'))
    expect(getUrgencyLevel('2026-01-01T12:16:00Z')).toBe('warning')
  })

  it('is "normal" past 45 minutes', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-01-01T12:00:00Z'))
    expect(getUrgencyLevel('2026-01-01T13:00:00Z')).toBe('normal')
  })

  it('is "critical" even when already expired (negative minutes)', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-01-01T12:00:00Z'))
    expect(getUrgencyLevel('2026-01-01T11:00:00Z')).toBe('critical')
  })
})

describe('getExpiryDate', () => {
  it('adds exactly 1 hour for "1h"', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-01-01T12:00:00.000Z'))
    const result = getExpiryDate('1h')
    expect(result.getTime() - Date.now()).toBe(60 * 60 * 1000)
  })

  it('adds exactly 3 hours for "3h"', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-01-01T12:00:00.000Z'))
    const result = getExpiryDate('3h')
    expect(result.getTime() - Date.now()).toBe(3 * 60 * 60 * 1000)
  })

  it('goes to the end of the current day for "today"', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-01-01T12:00:00.000Z'))
    const result = getExpiryDate('today')
    expect(result.getHours()).toBe(23)
    expect(result.getMinutes()).toBe(59)
    expect(result.getSeconds()).toBe(59)
    expect(result.getDate()).toBe(new Date().getDate())
  })
})

describe('getInitials', () => {
  it('takes the first letter of the first two words', () => {
    expect(getInitials('Santiago Herazo')).toBe('SH')
  })

  it('uppercases lowercase input', () => {
    expect(getInitials('ana maria')).toBe('AM')
  })

  it('handles a single word', () => {
    expect(getInitials('Cher')).toBe('C')
  })

  it('caps at 2 characters even with 3+ words', () => {
    expect(getInitials('Ana Maria Lopez Gomez')).toBe('AM')
  })

  it('handles an empty string without throwing', () => {
    expect(getInitials('')).toBe('')
  })
})

describe('truncate', () => {
  it('leaves short strings untouched', () => {
    expect(truncate('hola', 10)).toBe('hola')
  })

  it('truncates and appends an ellipsis when longer than the limit', () => {
    expect(truncate('hola mundo', 4)).toBe('hola…')
  })

  it('leaves a string exactly at the limit untouched', () => {
    expect(truncate('hola', 4)).toBe('hola')
  })
})

describe('getDistanceKm', () => {
  it('returns ~0 for the same point', () => {
    expect(getDistanceKm(6.2442, -75.5636, 6.2442, -75.5636)).toBeCloseTo(0, 5)
  })

  it('matches the known distance between El Poblado and Laureles (~5km)', () => {
    // El Poblado (6.2088, -75.5676) → Laureles (6.2476, -75.5803)
    const km = getDistanceKm(6.2088, -75.5676, 6.2476, -75.5803)
    expect(km).toBeGreaterThan(4)
    expect(km).toBeLessThan(6)
  })

  it('is symmetric regardless of point order', () => {
    const a = getDistanceKm(6.2088, -75.5676, 6.2476, -75.5803)
    const b = getDistanceKm(6.2476, -75.5803, 6.2088, -75.5676)
    expect(a).toBeCloseTo(b, 10)
  })
})

describe('formatDistance', () => {
  it('shows meters under 1km', () => {
    expect(formatDistance(0.35)).toBe('350m')
  })

  it('shows km with one decimal at or above 1km', () => {
    expect(formatDistance(2.567)).toBe('2.6km')
  })

  it('rounds meters to the nearest integer', () => {
    expect(formatDistance(0.9994)).toBe('999m')
  })
})

describe('timeAgo', () => {
  it('produces a Spanish relative-time string', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-01-01T12:00:00Z'))
    const result = timeAgo('2026-01-01T11:00:00Z')
    expect(result).toContain('hace')
  })
})

describe('MEDELLIN_CENTER', () => {
  it('is a [lng, lat] tuple in the expected range for Medellín', () => {
    const [lng, lat] = MEDELLIN_CENTER
    expect(lat).toBeGreaterThan(6)
    expect(lat).toBeLessThan(7)
    expect(lng).toBeGreaterThan(-76)
    expect(lng).toBeLessThan(-75)
  })
})

describe('nearestCity', () => {
  const cities = [
    { key: 'medellin', name: 'Medellín', center_lat: 6.2442, center_lng: -75.5636, radius_km: 20 },
    { key: 'bogota', name: 'Bogotá', center_lat: 4.7110, center_lng: -74.0721, radius_km: 25 },
  ]

  it('returns null for an empty city list', () => {
    expect(nearestCity(6.2442, -75.5636, [])).toBeNull()
  })

  it('finds the closest city when inside its radius', () => {
    const result = nearestCity(6.2088, -75.5676, cities) // dentro de Medellín
    expect(result?.city.key).toBe('medellin')
    expect(result?.withinRadius).toBe(true)
  })

  it('picks the nearer city when coordinates are close to another one', () => {
    const result = nearestCity(4.7, -74.08, cities) // dentro de Bogotá
    expect(result?.city.key).toBe('bogota')
    expect(result?.withinRadius).toBe(true)
  })

  it('flags withinRadius=false when far from every known city', () => {
    const result = nearestCity(40.7128, -74.006, cities) // Nueva York
    expect(result?.withinRadius).toBe(false)
  })
})
