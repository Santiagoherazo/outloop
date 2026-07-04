import { cn } from '@outloop/ui'

interface StatCardProps {
  label: string
  value: number | string
  icon: string
  trend?: { value: number; label: string }
  variant?: 'default' | 'teal' | 'amber' | 'purple'
}

const variants = {
  default: 'bg-white border border-zinc-100',
  teal:   'bg-teal-50 border border-teal-100',
  amber:  'bg-amber-50 border border-amber-100',
  purple: 'bg-purple-50 border border-purple-100',
}

export function StatCard({ label, value, icon, trend, variant = 'default' }: StatCardProps) {
  return (
    <div className={cn('rounded-2xl p-5 space-y-3', variants[variant])}>
      <div className="flex items-center justify-between">
        <span className="text-xs font-medium text-zinc-500 uppercase tracking-wide">{label}</span>
        <span className="text-2xl">{icon}</span>
      </div>
      <p className="text-3xl font-bold text-zinc-900">
        {typeof value === 'number' ? value.toLocaleString('es-CO') : value}
      </p>
      {trend && (
        <p className={cn('text-xs font-medium', trend.value >= 0 ? 'text-teal-600' : 'text-red-500')}>
          {trend.value >= 0 ? '↑' : '↓'} {Math.abs(trend.value)} {trend.label}
        </p>
      )}
    </div>
  )
}
