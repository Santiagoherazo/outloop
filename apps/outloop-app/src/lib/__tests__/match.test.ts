import { describe, it, expect } from 'vitest'
import { computeCompatibility, compatibilityLabel } from '../match'

const base = { interests: [] as string[], goals: [] as never[], languages: [] as string[] }

describe('computeCompatibility', () => {
  it('returns null score when nothing is comparable', () => {
    expect(computeCompatibility(base, base).score).toBeNull()
  })

  it('gives 100 when everything declared matches', () => {
    const p = { interests: ['Arte', 'Café'], goals: ['friends'], languages: ['Español'] } as never
    expect(computeCompatibility(p, p).score).toBe(100)
  })

  it('gives 0 when nothing overlaps', () => {
    const a = { interests: ['Arte'], goals: ['friends'], languages: ['Español'] } as never
    const b = { interests: ['Yoga'], goals: ['romantic'], languages: ['English'] } as never
    expect(computeCompatibility(a, b).score).toBe(0)
  })

  it('renormalizes weights over comparable dimensions only', () => {
    const a = { interests: ['Arte', 'Café'], goals: [], languages: [] } as never
    const b = { interests: ['Arte'], goals: ['friends'], languages: ['Español'] } as never
    const r = computeCompatibility(a, b)
    expect(r.score).toBe(100) // only interests comparable; overlap = 1/min(2,1)
    expect(r.sharedInterests).toEqual(['Arte'])
  })

  it('labels scores', () => {
    expect(compatibilityLabel(86)).toBe('Muy compatibles')
    expect(compatibilityLabel(50)).toBe('Buena sintonía')
    expect(compatibilityLabel(10)).toBe('Perfiles distintos')
    expect(compatibilityLabel(null)).toBe('Conózcanse mejor')
  })
})
