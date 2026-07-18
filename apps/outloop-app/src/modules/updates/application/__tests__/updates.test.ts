import { describe, it, expect } from 'vitest'
import { CheckForUpdate, compareSemver } from '../index'
import type { AppRelease } from '@outloop/domain'

const makeRelease = (overrides: Partial<AppRelease> = {}): AppRelease => ({
  id: 'rel_1',
  platform: 'android',
  version: '1.1.0',
  buildNumber: 2,
  minSupportedVersion: null,
  mandatory: false,
  downloadUrl: 'https://example.com/app.apk',
  sizeBytes: 5 * 1024 * 1024,
  releaseNotes: null,
  offpeakStartHour: 2,
  offpeakEndHour: 5,
  active: true,
  publishedAt: '2026-01-01',
  createdAt: '2026-01-01',
  updatedAt: null,
  ...overrides,
})

describe('compareSemver', () => {
  it('detects a newer version', () => {
    expect(compareSemver('1.2.0', '1.1.9')).toBeGreaterThan(0)
  })
  it('detects an equal version', () => {
    expect(compareSemver('1.0.0', '1.0.0')).toBe(0)
  })
  it('detects an older version', () => {
    expect(compareSemver('1.0.0', '1.0.1')).toBeLessThan(0)
  })
})

describe('CheckForUpdate', () => {
  const checker = new CheckForUpdate()

  it('returns none when there is no release', () => {
    const result = checker.execute({ platform: 'android', currentVersion: '1.0.0', release: null, lightUpdateMaxMb: 15 })
    expect(result.action).toBe('none')
  })

  it('returns none when already up to date', () => {
    const result = checker.execute({ platform: 'android', currentVersion: '1.1.0', release: makeRelease(), lightUpdateMaxMb: 15 })
    expect(result.action).toBe('none')
  })

  it('returns immediate for a mandatory update regardless of size or hour', () => {
    const result = checker.execute({
      platform: 'android', currentVersion: '1.0.0',
      release: makeRelease({ mandatory: true, sizeBytes: 100 * 1024 * 1024 }),
      lightUpdateMaxMb: 15, now: new Date(2026, 0, 1, 14),
    })
    expect(result.action).toBe('immediate')
  })

  it('returns immediate when below the minimum supported version', () => {
    const result = checker.execute({
      platform: 'android', currentVersion: '0.9.0',
      release: makeRelease({ minSupportedVersion: '1.0.0' }),
      lightUpdateMaxMb: 15,
    })
    expect(result.action).toBe('immediate')
  })

  it('returns immediate for a light optional update', () => {
    const result = checker.execute({
      platform: 'android', currentVersion: '1.0.0',
      release: makeRelease({ sizeBytes: 5 * 1024 * 1024 }),
      lightUpdateMaxMb: 15, now: new Date(2026, 0, 1, 14),
    })
    expect(result.action).toBe('immediate')
  })

  it('returns optional for a heavy update during the off-peak window', () => {
    const result = checker.execute({
      platform: 'android', currentVersion: '1.0.0',
      release: makeRelease({ sizeBytes: 100 * 1024 * 1024, offpeakStartHour: 2, offpeakEndHour: 5 }),
      lightUpdateMaxMb: 15, now: new Date(2026, 0, 1, 3),
    })
    expect(result.action).toBe('optional')
  })

  it('returns deferred for a heavy update outside the off-peak window', () => {
    const result = checker.execute({
      platform: 'android', currentVersion: '1.0.0',
      release: makeRelease({ sizeBytes: 100 * 1024 * 1024, offpeakStartHour: 2, offpeakEndHour: 5 }),
      lightUpdateMaxMb: 15, now: new Date(2026, 0, 1, 14),
    })
    expect(result.action).toBe('deferred')
  })

  it('handles an off-peak window that wraps past midnight', () => {
    const result = checker.execute({
      platform: 'android', currentVersion: '1.0.0',
      release: makeRelease({ sizeBytes: 100 * 1024 * 1024, offpeakStartHour: 22, offpeakEndHour: 5 }),
      lightUpdateMaxMb: 15, now: new Date(2026, 0, 1, 23),
    })
    expect(result.action).toBe('optional')
  })
})
