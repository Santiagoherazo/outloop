import { describe, it, expect } from 'vitest'
import { toNocturna, NOCTURNA, OPENFREEMAP_STYLE_URL } from '../nocturnaStyle'

describe('nocturnaStyle', () => {
  it('uses the keyless OpenFreeMap style', () => {
    expect(OPENFREEMAP_STYLE_URL).toContain('tiles.openfreemap.org')
  })

  it('recolors the background layer to the dark palette', () => {
    const out = toNocturna({
      version: 8,
      sources: {},
      layers: [{ id: 'background', type: 'background', paint: { 'background-color': '#fff' } }],
    } as never) as unknown as { layers: { paint: Record<string, string> }[] }
    expect(out.layers[0].paint['background-color']).toBe(NOCTURNA.background)
  })
})
