import {
  Activity, Briefcase, Coffee, Laptop, Martini, Mountain, Palette, Sprout, Users, Utensils,
  type LucideIcon,
} from 'lucide-react'

/**
 * Ícono por clave de categoría (planes y aliados). Las categorías se crean
 * desde el admin, así que si llega una clave sin ícono se muestra el emoji
 * que guardó el admin — nunca queda un hueco.
 */
const ICONS: Record<string, LucideIcon> = {
  tech: Laptop,
  arte: Palette,
  naturaleza: Mountain,
  social: Users,
  food: Coffee,
  nuevos_comienzos: Sprout,
  cafe: Coffee,
  bar: Martini,
  restaurant: Utensils,
  coworking: Briefcase,
  deporte: Activity,
}

interface CategoryIconProps {
  category: string
  emoji?: string
  className?: string
}

export function CategoryIcon({ category, emoji, className = 'w-4 h-4' }: CategoryIconProps) {
  const Icon = ICONS[category]
  if (Icon) return <Icon className={className} aria-hidden="true" />
  return <span aria-hidden="true">{emoji ?? '•'}</span>
}
