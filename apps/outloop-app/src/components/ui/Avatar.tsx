import { cn, getInitials } from '@/lib/utils'
import { Profile } from '@/types'

interface AvatarProps {
  profile: Pick<Profile, 'display_name' | 'avatar_url' | 'is_local'>
  size?: 'xs' | 'sm' | 'md' | 'lg'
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
}

export function Avatar({ profile, size = 'md', showLocalBadge, active, className }: AvatarProps) {
  const inner = (
    <div className={cn(
      'rounded-full overflow-hidden bg-ink-800 flex items-center justify-center font-semibold text-brand-400',
      sizeMap[size]
    )}>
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
          profile.is_local ? 'bg-brand-500' : 'bg-orange-400',
          size === 'xs' ? 'w-2 h-2' : 'w-3 h-3'
        )} title={profile.is_local ? 'Local' : 'Visitante'} />
      )}
    </div>
  )
}
