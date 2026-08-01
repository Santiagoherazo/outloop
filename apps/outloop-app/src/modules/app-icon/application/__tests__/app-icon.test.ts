import { describe, it, expect } from 'vitest'
import { ResolveActiveIconKey } from '../index'
import type { AppIconVariant } from '@outloop/domain'

const makeVariant = (overrides: Partial<AppIconVariant> = {}): AppIconVariant => ({
  key: 'default',
  name: 'Outloop clásico',
  description: null,
  foregroundUrl: null,
  backgroundColor: '#FFFFFF',
  bundled: true,
  status: 'bundled',
  active: true,
  autoStartAt: null,
  autoEndAt: null,
  sortOrder: 0,
  createdAt: '2026-01-01',
  updatedAt: null,
  ...overrides,
})

describe('ResolveActiveIconKey', () => {
  it('falls back to default when there are no bundled variants', () => {
    const result = new ResolveActiveIconKey().execute([
      makeVariant({ key: 'pending_art', bundled: false, active: false }),
    ])
    expect(result).toBe('default')
  })

  it('uses the manually active bundled variant', () => {
    const result = new ResolveActiveIconKey().execute([
      makeVariant({ key: 'default', active: true }),
      makeVariant({ key: 'evento', active: false, sortOrder: 1 }),
    ])
    expect(result).toBe('default')
  })

  it('prefers a scheduled variant whose window is currently active', () => {
    const now = new Date('2026-12-24T12:00:00Z')
    const result = new ResolveActiveIconKey().execute(
      [
        makeVariant({ key: 'default', active: true }),
        makeVariant({
          key: 'evento',
          active: false,
          sortOrder: 1,
          autoStartAt: '2026-12-20T00:00:00Z',
          autoEndAt: '2026-12-31T23:59:59Z',
        }),
      ],
      now
    )
    expect(result).toBe('evento')
  })

  it('ignores a scheduled variant outside its window', () => {
    const now = new Date('2026-06-01T12:00:00Z')
    const result = new ResolveActiveIconKey().execute(
      [
        makeVariant({ key: 'default', active: true }),
        makeVariant({
          key: 'evento',
          active: false,
          sortOrder: 1,
          autoStartAt: '2026-12-20T00:00:00Z',
          autoEndAt: '2026-12-31T23:59:59Z',
        }),
      ],
      now
    )
    expect(result).toBe('default')
  })

  it('never returns a non-bundled (pending) key', () => {
    const result = new ResolveActiveIconKey().execute([
      makeVariant({ key: 'default', active: false }),
      makeVariant({ key: 'brand_new', bundled: false, status: 'pending', active: false }),
    ])
    expect(result).toBe('default')
  })
})
