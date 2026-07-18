import React from 'react'
import { cn } from './cn'

interface AvatarProps {
  src?: string | null
  displayName: string
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl'
  className?: string
  showLocalBadge?: boolean
  isLocal?: boolean
}

const avatarSizes = { xs: 'w-6 h-6 text-[9px]', sm: 'w-8 h-8 text-[11px]', md: 'w-10 h-10 text-xs', lg: 'w-12 h-12 text-sm', xl: 'w-16 h-16 text-base' }

export function Avatar({ src, displayName, size = 'md', className, showLocalBadge, isLocal }: AvatarProps) {
  const initials = displayName.split(' ').map((n) => n[0]).join('').toUpperCase().slice(0, 2)
  return (
    <div className={cn('relative inline-flex shrink-0', className)}>
      <div className={cn('rounded-full overflow-hidden bg-ink-800 ring-1 ring-ink-700 flex items-center justify-center', avatarSizes[size])}>
        {src
          ? <img src={src} alt={displayName} className="w-full h-full object-cover" />
          : <span className="font-semibold text-brand-400">{initials}</span>
        }
      </div>
      {showLocalBadge && (
        <span className="absolute -bottom-0.5 -right-0.5 text-[9px]">{isLocal ? '🏠' : '✈️'}</span>
      )}
    </div>
  )
}

interface BadgeProps {
  children: React.ReactNode
  variant?: 'default' | 'success' | 'warning' | 'danger' | 'info'
  size?: 'sm' | 'md'
  className?: string
}

const badgeVariants = {
  default: 'bg-ink-800 text-mist-300',
  success: 'bg-brand-500/15 text-brand-400',
  warning: 'bg-amber-400/15 text-amber-400',
  danger: 'bg-live-500/15 text-live-500',
  info: 'bg-sky-400/15 text-sky-400',
}

export function Badge({ children, variant = 'default', size = 'sm', className }: BadgeProps) {
  return (
    <span className={cn(
      'inline-flex items-center font-medium rounded-full',
      size === 'sm' ? 'text-[10px] px-2 py-0.5' : 'text-xs px-2.5 py-1',
      badgeVariants[variant],
      className
    )}>
      {children}
    </span>
  )
}

interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string
  error?: string
  hint?: string
  leftIcon?: React.ReactNode
}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ label, error, hint, leftIcon, className, id, ...props }, ref) => {
    const inputId = id ?? label?.toLowerCase().replace(/\s+/g, '-')
    return (
      <div className="space-y-1.5">
        {label && (
          <label htmlFor={inputId} className="block text-sm font-medium text-mist-300">
            {label}
          </label>
        )}
        <div className="relative">
          {leftIcon && (
            <div className="absolute left-3 top-1/2 -translate-y-1/2 text-mist-500 pointer-events-none">
              {leftIcon}
            </div>
          )}
          <input
            ref={ref}
            id={inputId}
            className={cn(
              'w-full h-11 rounded-xl border bg-ink-800 px-3.5 py-2.5 text-sm',
              'border-ink-700 placeholder-mist-500 text-mist-050',
              'focus:outline-none focus:ring-2 focus:ring-brand-500 focus:border-transparent',
              'disabled:bg-ink-900 disabled:text-mist-500',
              error && 'border-live-500 focus:ring-live-500',
              leftIcon && 'pl-9',
              className
            )}
            {...props}
          />
        </div>
        {error && <p className="text-xs text-live-500">{error}</p>}
        {hint && !error && <p className="text-xs text-mist-500">{hint}</p>}
      </div>
    )
  }
)
Input.displayName = 'Input'

export function Spinner({ size = 'md', className }: { size?: 'sm' | 'md' | 'lg'; className?: string }) {
  const s = { sm: 'w-4 h-4 border-2', md: 'w-7 h-7 border-2', lg: 'w-10 h-10 border-[3px]' }
  return (
    <div className={cn('flex justify-center items-center', className)}>
      <div className={cn('rounded-full border-brand-500 border-t-transparent animate-spin', s[size])} />
    </div>
  )
}

interface EmptyStateProps {
  icon: string
  title: string
  description?: string
  action?: React.ReactNode
}

export function EmptyState({ icon, title, description, action }: EmptyStateProps) {
  return (
    <div className="text-center py-14 px-6">
      <p className="text-5xl mb-3" role="img">{icon}</p>
      <p className="text-sm font-semibold text-mist-050">{title}</p>
      {description && <p className="text-xs text-mist-500 mt-1 max-w-xs mx-auto">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  )
}

interface ModalProps {
  open: boolean
  onClose: () => void
  title?: string
  children: React.ReactNode
  className?: string
}

export function Modal({ open, onClose, title, children, className }: ModalProps) {
  if (!open) return null
  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center">
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={onClose} />
      <div className={cn(
        'relative bg-ink-900 ring-1 ring-ink-700 w-full max-w-lg rounded-t-3xl sm:rounded-3xl shadow-2xl',
        'max-h-[90vh] overflow-y-auto',
        className
      )}>
        {title && (
          <div className="flex items-center justify-between px-6 pt-6 pb-2">
            <h2 className="text-base font-semibold text-mist-050">{title}</h2>
            <button onClick={onClose} className="p-1.5 rounded-xl hover:bg-ink-800 text-mist-500">
              ✕
            </button>
          </div>
        )}
        <div className="px-6 pb-8">{children}</div>
      </div>
    </div>
  )
}

interface CountdownProps {
  expiresAt: string
  className?: string
}

export function Countdown({ expiresAt, className }: CountdownProps) {
  const [label, setLabel] = React.useState('')
  const [urgency, setUrgency] = React.useState<'normal' | 'warning' | 'critical'>('normal')

  React.useEffect(() => {
    function update() {
      const diff = new Date(expiresAt).getTime() - Date.now()
      if (diff <= 0) { setLabel('Expirado'); return }
      const mins = Math.floor(diff / 60000)
      const hrs = Math.floor(mins / 60)
      setLabel(hrs > 0 ? `${hrs}h ${mins % 60}m` : `${mins}m`)
      setUrgency(mins <= 15 ? 'critical' : mins <= 45 ? 'warning' : 'normal')
    }
    update()
    const t = setInterval(update, 30000)
    return () => clearInterval(t)
  }, [expiresAt])

  return (
    <span className={cn(
      'text-xs font-medium',
      urgency === 'critical' && 'text-live-500',
      urgency === 'warning' && 'text-amber-400',
      urgency === 'normal' && 'text-mist-500',
      className
    )}>
      ⏱ {label}
    </span>
  )
}
