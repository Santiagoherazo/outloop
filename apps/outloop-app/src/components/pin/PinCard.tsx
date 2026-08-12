'use client'

import { Pin } from '@/types'
import { useCategories } from '@/lib/hooks/useCategories'
import { CategoryBadge } from '@/components/ui/CategoryBadge'
import { Countdown } from '@/components/ui/Countdown'
import { LiveBadge } from '@/components/ui/LiveBadge'
import { Avatar } from '@/components/ui/Avatar'
import { cn } from '@/lib/utils'
import { Users, MapPin, Star } from 'lucide-react'
import { useRouter } from 'next/navigation'

interface PinCardProps {
  pin: Pin
  compact?: boolean
  className?: string
}

export function PinCard({ pin, compact = false, className }: PinCardProps) {
  const router = useRouter()
  const spotsLeft = pin.max_members - (pin.member_count ?? 0)
  const isFull = spotsLeft <= 0
  const { getMeta } = useCategories('pin')
  const meta = getMeta(pin.category)
  const isFeatured = !!pin.featured_until && new Date(pin.featured_until) > new Date()

  return (
    <button
      onClick={() => router.push(`/pin/${pin.id}`)}
      style={{ '--hc': meta.color } as React.CSSProperties}
      className={cn(
        'hero-surface relative w-full text-left overflow-hidden rounded-3xl border border-ink-700/60',
        'hover:border-mist-500/60 transition-all active:scale-[0.98]',
        isFeatured && 'border-amber-400/50',
        compact ? 'h-40' : 'h-52',
        isFull && 'opacity-60',
        className
      )}
    >
      {/* Marca de agua decorativa — sustituye la foto del mockup */}
      <span
        className="absolute -right-3 -bottom-4 text-[96px] leading-none opacity-15 select-none pointer-events-none"
        aria-hidden
      >
        {meta.emoji}
      </span>

      {/* Top row — categoría + countdown/en vivo */}
      <div className="absolute top-0 left-0 right-0 flex items-start justify-between p-3.5">
        <div className="flex items-center gap-1.5">
          <CategoryBadge category={pin.category} size="sm" />
          {isFeatured && (
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-400/15 text-amber-300 text-[11px] font-medium px-2 py-0.5">
              <Star className="w-3 h-3 fill-current" /> Destacado
            </span>
          )}
        </div>
        <div className="flex flex-col items-end gap-1.5">
          <Countdown expiresAt={pin.expires_at} />
          {!compact && (
            <LiveBadge className="bg-ink-950/60 backdrop-blur-sm px-2 py-1 rounded-full" />
          )}
        </div>
      </div>

      {/* Bottom overlay — título + footer, gradiente para legibilidad como el mockup */}
      <div className="absolute bottom-0 left-0 right-0 p-4 pt-10 bg-gradient-to-t from-black/70 via-black/20 to-transparent">
        <h3 className={cn('font-bold text-mist-050 leading-snug', compact ? 'text-base' : 'text-lg')}>
          {pin.title}
        </h3>
        {pin.description && !compact && (
          <p className="text-xs text-mist-300 mt-1 line-clamp-2">{pin.description}</p>
        )}

        <div className="flex items-center justify-between mt-2.5">
          <div className="flex items-center gap-2">
            {pin.creator && <Avatar profile={pin.creator} size="xs" showLocalBadge />}
            <div className="flex items-center gap-1 text-xs text-mist-300">
              <Users className="w-3 h-3" />
              <span>{pin.member_count ?? 0}/{pin.max_members}</span>
              {!isFull && <span className="text-cyan-400 font-medium ml-0.5">· {spotsLeft} libre{spotsLeft !== 1 ? 's' : ''}</span>}
              {isFull && <span className="text-live-500 font-medium ml-0.5">· Lleno</span>}
            </div>
          </div>
          {pin.venue_name && (
            <div className="flex items-center gap-1 text-xs text-mist-300">
              <MapPin className="w-3 h-3" />
              <span className="truncate max-w-[110px]">{pin.venue_name}</span>
            </div>
          )}
        </div>
      </div>
    </button>
  )
}
