import type { LayerSpecification, StyleSpecification } from 'maplibre-gl'

/**
 * Mapa libre y sin API key: vectores de OpenFreeMap (https://openfreemap.org),
 * derivados de OpenStreetMap. No hay registro, token ni cuota de peticiones,
 * y se permite el uso comercial. La atribución viene incluida en el propio
 * estilo ("OpenFreeMap © OpenMapTiles · Datos de OpenStreetMap") y debe
 * seguir visible (licencia ODbL de OSM).
 *
 * OpenFreeMap no publica un estilo oscuro, así que bajamos "positron" y lo
 * recoloreamos con la paleta Nocturna de Outloop. Si la descarga falla, se
 * usa el estilo claro tal cual: el mapa nunca se queda en blanco.
 */
export const OPENFREEMAP_STYLE_URL = 'https://tiles.openfreemap.org/styles/positron'

export const NOCTURNA = {
  background: '#0f0f1d',
  land: '#14142b',
  water: '#17306a',
  park: '#12281f',
  building: '#1c1c3a',
  roadMinor: '#26264a',
  roadMajor: '#383862',
  roadCasing: '#0f0f1d',
  boundary: '#3d3d6b',
  text: '#c9c6f5',
  halo: '#0f0f1d',
} as const

const GREEN = /(park|wood|forest|grass|garden|green|nature|landcover|cemetery|pitch|golf)/
const WATER = /(water|ocean|sea|river|lake|canal)/
const MAJOR = /(motorway|trunk|primary|highway|major)/

type MutableLayer = LayerSpecification & {
  paint?: Record<string, unknown>
  layout?: Record<string, unknown>
}

export function recolorLayer(layer: LayerSpecification): LayerSpecification {
  const id = layer.id.toLowerCase()
  const next = JSON.parse(JSON.stringify(layer)) as MutableLayer
  next.paint = { ...(next.paint ?? {}) }

  switch (layer.type) {
    case 'background':
      next.paint['background-color'] = NOCTURNA.background
      break
    case 'fill': {
      const color = WATER.test(id)
        ? NOCTURNA.water
        : GREEN.test(id)
          ? NOCTURNA.park
          : /build/.test(id)
            ? NOCTURNA.building
            : NOCTURNA.land
      next.paint['fill-color'] = color
      next.paint['fill-outline-color'] = color
      delete next.paint['fill-pattern']
      break
    }
    case 'fill-extrusion':
      next.paint['fill-extrusion-color'] = NOCTURNA.building
      break
    case 'line': {
      const color = WATER.test(id)
        ? NOCTURNA.water
        : /boundary|admin/.test(id)
          ? NOCTURNA.boundary
          : /casing/.test(id)
            ? NOCTURNA.roadCasing
            : MAJOR.test(id)
              ? NOCTURNA.roadMajor
              : NOCTURNA.roadMinor
      next.paint['line-color'] = color
      delete next.paint['line-pattern']
      break
    }
    case 'symbol':
      // Los POI del estilo base compiten con los marcadores de Outloop.
      if (/poi/.test(id)) {
        next.layout = { ...(next.layout ?? {}), visibility: 'none' }
      }
      next.paint['text-color'] = NOCTURNA.text
      next.paint['text-halo-color'] = NOCTURNA.halo
      next.paint['text-halo-width'] = 1.4
      next.paint['icon-opacity'] = 0.55
      break
    default:
      break
  }
  return next as LayerSpecification
}

export function toNocturna(style: StyleSpecification): StyleSpecification {
  return { ...style, layers: style.layers.map(recolorLayer) }
}

export async function loadNocturnaStyle(
  signal?: AbortSignal
): Promise<StyleSpecification | string> {
  try {
    const res = await fetch(OPENFREEMAP_STYLE_URL, { signal })
    if (!res.ok) throw new Error(`style ${res.status}`)
    return toNocturna((await res.json()) as StyleSpecification)
  } catch {
    return OPENFREEMAP_STYLE_URL
  }
}
