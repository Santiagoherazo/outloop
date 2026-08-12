import type { AppRelease, ReleasePlatform } from '@outloop/domain'

export type UpdateAction =
  | 'none'       // ya está actualizado
  | 'immediate'  // obligatoria o liviana → se aplica ya
  | 'optional'   // hay una nueva versión y ya estamos en horas de bajo uso → se puede aplicar ya
  | 'deferred'   // pesada y no obligatoria, fuera de horas de bajo uso → esperar

export interface UpdateDecision {
  action: UpdateAction
  release: AppRelease | null
  reason: string
}

/** Compara versiones semver simples (x.y.z). Devuelve >0 si a > b. */
export function compareSemver(a: string, b: string): number {
  const pa = a.split('.').map((n) => parseInt(n, 10) || 0)
  const pb = b.split('.').map((n) => parseInt(n, 10) || 0)
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const diff = (pa[i] ?? 0) - (pb[i] ?? 0)
    if (diff !== 0) return diff
  }
  return 0
}

function isWithinOffpeak(hour: number, start: number, end: number): boolean {
  // Ventanas que cruzan medianoche (ej. 22 → 5) también se soportan.
  if (start === end) return true
  if (start < end) return hour >= start && hour < end
  return hour >= start || hour < end
}

/**
 * Decide qué hacer con una actualización disponible, sin tocar el DOM ni
 * hacer I/O — así se puede testear con datos puros. `CheckForUpdate` es el
 * único lugar donde vive esta lógica de negocio, para poder ajustar
 * rápidamente reglas (ej. cambiar el umbral de "liviana") sin tocar la UI.
 */
export class CheckForUpdate {
  execute(input: {
    platform: ReleasePlatform
    currentVersion: string
    release: AppRelease | null
    lightUpdateMaxMb: number
    now?: Date
  }): UpdateDecision {
    const { release, currentVersion, lightUpdateMaxMb } = input
    if (!release) return { action: 'none', release: null, reason: 'No hay releases activos para esta plataforma' }

    const isNewer = compareSemver(release.version, currentVersion) > 0
    const belowMinSupported = release.minSupportedVersion
      ? compareSemver(currentVersion, release.minSupportedVersion) < 0
      : false

    if (!isNewer && !belowMinSupported) {
      return { action: 'none', release, reason: 'Ya tienes la última versión' }
    }

    if (release.mandatory || belowMinSupported) {
      return { action: 'immediate', release, reason: belowMinSupported ? 'Tu versión ya no es compatible' : 'Actualización obligatoria' }
    }

    const sizeMb = release.sizeBytes / (1024 * 1024)
    if (sizeMb <= lightUpdateMaxMb) {
      return { action: 'immediate', release, reason: `Actualización liviana (${sizeMb.toFixed(1)} MB)` }
    }

    const now = input.now ?? new Date()
    if (isWithinOffpeak(now.getHours(), release.offpeakStartHour, release.offpeakEndHour)) {
      return { action: 'optional', release, reason: 'Estamos en horas de bajo uso' }
    }

    return { action: 'deferred', release, reason: `Se instalará entre las ${release.offpeakStartHour}:00 y las ${release.offpeakEndHour}:00` }
  }
}
