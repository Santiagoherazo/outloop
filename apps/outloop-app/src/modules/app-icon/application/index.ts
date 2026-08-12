import type { AppIconVariant } from '@outloop/domain'

const FALLBACK_KEY = 'default'

/**
 * Decide qué ícono debería estar aplicado AHORA, en este orden:
 *  1. Una variante bundled con una ventana automática (`autoStartAt`
 *     ≤ ahora ≤ `autoEndAt`) vigente — si hay varias, gana la de
 *     `sortOrder` más alto (permite tener una "por defecto de
 *     temporada" y otra más específica encima).
 *  2. La variante bundled marcada `active` manualmente desde el panel.
 *  3. 'default' como último recurso (siempre debe existir y estar
 *     bundled, es la que trae el APK desde el primer release).
 * Nunca devuelve una key `pending` (no empaquetada) — esas no se
 * pueden aplicar sin una nueva versión de la app.
 */
export class ResolveActiveIconKey {
  execute(variants: AppIconVariant[], now: Date = new Date()): string {
    const bundled = variants.filter((v) => v.bundled)
    if (bundled.length === 0) return FALLBACK_KEY

    const scheduled = bundled
      .filter((v) => v.autoStartAt && v.autoEndAt)
      .filter((v) => {
        const start = new Date(v.autoStartAt as string).getTime()
        const end = new Date(v.autoEndAt as string).getTime()
        const t = now.getTime()
        return t >= start && t <= end
      })
      .sort((a, b) => b.sortOrder - a.sortOrder)

    if (scheduled.length > 0) return scheduled[0].key

    const manuallyActive = bundled.find((v) => v.active)
    if (manuallyActive) return manuallyActive.key

    return bundled.some((v) => v.key === FALLBACK_KEY) ? FALLBACK_KEY : bundled[0].key
  }
}
