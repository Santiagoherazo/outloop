import type { Profile, UserGoal } from '@/types'

export interface Compatibility {
  /** 0–100, o null si no hay datos suficientes para comparar. */
  score: number | null
  sharedInterests: string[]
  sharedGoals: UserGoal[]
  sharedLanguages: string[]
}

type Comparable = Pick<Profile, 'interests' | 'goals' | 'languages'>

const WEIGHTS = { interests: 50, goals: 30, languages: 20 } as const

function intersect<T>(a: T[], b: T[]): T[] {
  const set = new Set(b)
  return Array.from(new Set(a)).filter(x => set.has(x))
}

/**
 * Coeficiente de solapamiento (|A∩B| / min(|A|,|B|)): premia que lo poco
 * que alguien declara coincida, en vez de castigar a quien llenó menos
 * campos. Las dimensiones donde alguno de los dos está vacío no cuentan,
 * y los pesos se re-normalizan entre las que sí se pueden comparar.
 */
export function computeCompatibility(a: Comparable, b: Comparable): Compatibility {
  const sharedInterests = intersect(a.interests ?? [], b.interests ?? [])
  const sharedGoals = intersect(a.goals ?? [], b.goals ?? [])
  const sharedLanguages = intersect(a.languages ?? [], b.languages ?? [])

  const dims = [
    { key: 'interests', x: a.interests ?? [], y: b.interests ?? [], shared: sharedInterests.length },
    { key: 'goals', x: a.goals ?? [], y: b.goals ?? [], shared: sharedGoals.length },
    { key: 'languages', x: a.languages ?? [], y: b.languages ?? [], shared: sharedLanguages.length },
  ] as const

  let total = 0
  let weight = 0
  for (const d of dims) {
    const ux = new Set(d.x).size
    const uy = new Set(d.y).size
    if (ux === 0 || uy === 0) continue
    const w = WEIGHTS[d.key]
    total += w * (d.shared / Math.min(ux, uy))
    weight += w
  }

  return {
    score: weight === 0 ? null : Math.round((total / weight) * 100),
    sharedInterests,
    sharedGoals,
    sharedLanguages,
  }
}

export function compatibilityLabel(score: number | null): string {
  if (score === null) return 'Conózcanse mejor'
  if (score >= 75) return 'Muy compatibles'
  if (score >= 45) return 'Buena sintonía'
  return 'Perfiles distintos'
}
