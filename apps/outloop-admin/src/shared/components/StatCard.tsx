import { cn } from '@outloop/ui'
import type { LucideIcon } from 'lucide-react'

interface StatCardProps {
  label: string
  value: number | string
  icon: LucideIcon
  trend?: { value: number; label: string }
  variant?: 'default' | 'teal' | 'amber' | 'purple'
}

const badgeVariants = {
  default: 'bg-ink-800 text-mist-300',
  teal:   'bg-brand-500/15 text-brand-400',
  amber:  'bg-amber-400/15 text-amber-400',
  purple: 'bg-purple-400/15 text-purple-400',
}

export function StatCard({ label, value, icon: Icon, trend, variant = 'default' }: StatCardProps) {
  return (
    <div className="rounded-2xl p-5 space-y-4 bg-ink-900 border border-ink-800">
      <div className="flex items-center justify-between">
        <span className="text-xs font-medium text-mist-500 uppercase tracking-wide">{label}</span>
        <span className={cn('w-8 h-8 rounded-full flex items-center justify-center', badgeVariants[variant])}>
          <Icon className="w-4 h-4" />
        </span>
      </div>
      <p className="text-3xl font-semibold text-mist-050 tracking-tight">
        {typeof value === 'number' ? value.toLocaleString('es-CO') : value}
      </p>
      {trend && (
        <p className={cn('text-xs font-medium', trend.value >= 0 ? 'text-brand-400' : 'text-live-500')}>
          {trend.value >= 0 ? '↑' : '↓'} {Math.abs(trend.value)} {trend.label}
        </p>
      )}
    </div>
  )
}
