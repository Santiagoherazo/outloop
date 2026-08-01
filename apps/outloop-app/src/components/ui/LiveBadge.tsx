import { cn } from '@/lib/utils'

interface LiveBadgeProps {
  label?: string
  className?: string
}

/** Indicador "• Live Now" del mockup — punto cian pulsante + texto. */
export function LiveBadge({ label = 'Activo ahora', className }: LiveBadgeProps) {
  return (
    <span className={cn('inline-flex items-center gap-1.5 text-xs font-semibold text-cyan-400', className)}>
      <span className="live-dot" />
      {label}
    </span>
  )
}
