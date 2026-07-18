import { cn } from '@/lib/utils'
import { useCategories } from '@/lib/hooks/useCategories'

interface CategoryBadgeProps {
  category: string
  size?: 'sm' | 'md'
  className?: string
}

export function CategoryBadge({ category, size = 'md', className }: CategoryBadgeProps) {
  const { getMeta } = useCategories('pin')
  const meta = getMeta(category)
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full font-medium',
        size === 'sm' ? 'text-[11px] px-2 py-0.5' : 'text-xs px-2.5 py-1',
        className
      )}
      style={{ backgroundColor: `color-mix(in srgb, ${meta.color} 18%, transparent)`, color: meta.color }}
    >
      <span>{meta.emoji}</span>
      <span>{meta.label}</span>
    </span>
  )
}

interface CategoryFilterProps {
  selected: string | null
  onChange: (cat: string | null) => void
}

export function CategoryFilter({ selected, onChange }: CategoryFilterProps) {
  const { categories } = useCategories('pin')

  return (
    <div className="flex gap-2 overflow-x-auto scrollbar-hide pb-1">
      <button
        onClick={() => onChange(null)}
        className={cn(
          'flex-shrink-0 rounded-full text-xs font-semibold px-3.5 py-2 transition-all',
          !selected
            ? 'bg-mist-050 text-ink-950'
            : 'bg-ink-900/70 backdrop-blur-md text-mist-300 border border-ink-700/70 hover:border-mist-500'
        )}
      >
        Todos
      </button>
      {categories.map((meta) => (
        <button
          key={meta.key}
          onClick={() => onChange(selected === meta.key ? null : meta.key)}
          className={cn(
            'flex-shrink-0 flex items-center gap-1.5 rounded-full text-xs font-semibold px-3.5 py-2 transition-all',
            selected === meta.key
              ? 'bg-mist-050 text-ink-950'
              : 'bg-ink-900/70 backdrop-blur-md text-mist-300 border border-ink-700/70 hover:border-mist-500'
          )}
        >
          <span>{meta.emoji}</span>
          <span>{meta.label}</span>
        </button>
      ))}
    </div>
  )
}
