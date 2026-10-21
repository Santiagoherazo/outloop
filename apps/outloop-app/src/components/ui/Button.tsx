import { ButtonHTMLAttributes, forwardRef } from 'react'
import { cn } from '@/lib/utils'

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'accent' | 'cyan' | 'ember' | 'secondary' | 'ghost' | 'danger'
  size?: 'sm' | 'md' | 'lg'
  loading?: boolean
  fullWidth?: boolean
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = 'primary', size = 'md', loading, fullWidth = false, children, disabled, ...props }, ref) => {
    return (
      <button
        ref={ref}
        disabled={disabled || loading}
        className={cn(
          'inline-flex items-center justify-center font-semibold rounded-full transition-all active:scale-[0.97] focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-offset-ink-950 disabled:opacity-40 disabled:cursor-not-allowed disabled:active:scale-100',
          {
            // Acción principal — degradado menta → lila (firma de la marca)
            'bg-grad hover:brightness-105 focus-visible:ring-accent-400 shadow-lg shadow-accent-500/25': variant === 'primary',
            // Lila sólido — acción de confirmación secundaria
            'bg-accent-500 text-ink-950 hover:bg-accent-400 focus-visible:ring-accent-400': variant === 'accent',
            // Menta sólida — acción social ("Invitar", "Aceptar")
            'bg-cyan-500 text-ink-950 hover:bg-cyan-400 focus-visible:ring-cyan-400': variant === 'cyan',
            // Ember — "Ya llegué" y acciones ligadas al tiempo
            'bg-gradient-to-r from-ember-500 to-ember-600 text-ink-950 hover:brightness-105 focus-visible:ring-ember-500': variant === 'ember',
            // Vidrio — acciones neutrales
            'glass text-mist-050 hover:bg-white/10 focus-visible:ring-ink-700': variant === 'secondary',
            'bg-transparent text-mist-300 hover:bg-white/5 focus-visible:ring-ink-700': variant === 'ghost',
            'bg-live-500 text-ink-950 hover:brightness-110 focus-visible:ring-live-500': variant === 'danger',
          },
          {
            'text-xs px-3.5 py-1.5 gap-1.5 min-h-9': size === 'sm',
            'text-sm px-5 py-2.5 gap-2 min-h-11': size === 'md',
            'text-base px-7 py-3.5 gap-2.5 min-h-14': size === 'lg',
          },
          fullWidth && 'w-full',
          className
        )}
        {...props}
      >
        {loading && (
          <svg className="animate-spin h-4 w-4" viewBox="0 0 24 24" fill="none">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
          </svg>
        )}
        {children}
      </button>
    )
  }
)

Button.displayName = 'Button'
