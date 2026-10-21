import { cn, getInitials } from '@/lib/utils'
import { Profile } from '@/types'

interface AvatarProps {
  profile: Pick<Profile, 'display_name' | 'avatar_url' | 'is_local'>
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl'
  showLocalBadge?: boolean
  /** Anillo degradado teal→dorado — para alguien compartiendo ubicación en vivo o dentro de un pin en curso. */
  active?: boolean
  className?: string
}

const sizeMap = {
  xs: 'w-6 h-6 text-[10px]',
  sm: 'w-8 h-8 text-xs',
  md: 'w-10 h-10 text-sm',
  lg: 'w-14 h-14 text-lg',
  xl: 'w-24 h-24 text-3xl',
}

// Degradado estable por nombre: la misma persona siempre tiene el mismo color.
const GRADIENTS = [
  'linear-gradient(135deg,#f9a8d4,#a78bfa)',
  'linear-gradient(135deg,#fcd34d,#fb7185)',
  'linear-gradient(135deg,#99f6e4,#38bdf8)',
  'linear-gradient(135deg,#bef264,#22d3ee)',
  'linear-gradient(135deg,#fdba74,#f472b6)',
  'linear-gradient(135deg,#c4b5fd,#8686ff)',
]
function gradientFor(name: string): string {
  let sum = 0
  for (let i = 0; i < name.length; i++) sum += name.charCodeAt(i)
  return GRADIENTS[sum % GRADIENTS.length]
}

export function Avatar({ profile, size = 'md', showLocalBadge, active, className }: AvatarProps) {
  const inner = (
    <div
      className={cn(
        'rounded-full overflow-hidden flex items-center justify-center font-display font-semibold text-ink-950',
        sizeMap[size]
      )}
      style={profile.avatar_url ? undefined : { background: gradientFor(profile.display_name) }}
    >
      {profile.avatar_url ? (
        <img
          src={profile.avatar_url}
          alt={profile.display_name}
          className="w-full h-full object-cover"
        />
      ) : (
        <span>{getInitials(profile.display_name)}</span>
      )}
    </div>
  )

  return (
    <div className={cn('relative flex-shrink-0', className)}>
      {active ? <div className="presence-ring">{inner}</div> : inner}
      {showLocalBadge && (
        <span className={cn(
          'absolute -bottom-0.5 -right-0.5 rounded-full border-2 border-ink-950 text-[10px] leading-none',
          profile.is_local ? 'bg-brand-500' : 'bg-ember-500',
          size === 'xs' ? 'w-2 h-2' : 'w-3 h-3'
        )} title={profile.is_local ? 'Local' : 'Visitante'} />
      )}
    </div>
  )
}
