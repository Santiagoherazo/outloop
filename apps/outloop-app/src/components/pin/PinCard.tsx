'use client'

import { Pin } from '@/types'
import { useCategories } from '@/lib/hooks/useCategories'
import { CategoryBadge } from '@/components/ui/CategoryBadge'
import { CategoryIcon } from '@/components/ui/CategoryIcon'
import { Countdown } from '@/components/ui/Countdown'
import { Avatar } from '@/components/ui/Avatar'
import { cn } from '@/lib/utils'
import { Users, MapPin, Star, ArrowRight, ShieldCheck } from 'lucide-react'
import { useRouter } from 'next/navigation'

interface PinCardProps {
  pin: Pin
  /** hero: tarjeta grande con foto-degradado · row: fila compacta de lista · compact: tarjeta baja (hoja del mapa). */
  variant?: 'hero' | 'row' | 'compact'
  /** @deprecated usa variant="compact" — se mantiene para no romper llamadas existentes. */
  compact?: boolean
  className?: string
}

export function PinCard({ pin, variant, compact = false, className }: PinCardProps) {
  const router = useRouter()
  const kind = variant ?? (compact ? 'compact' : 'hero')
  const spotsLeft = pin.max_members - (pin.member_count ?? 0)
  const isFull = spotsLeft <= 0
  const { getMeta } = useCategories('pin')
  const meta = getMeta(pin.category)
  const isFeatured = !!pin.featured_until && new Date(pin.featured_until) > new Date()
  const place = pin.venue_name ?? pin.meeting_point
  const go = () => router.push(`/pin/${pin.id}`)

  if (kind === 'row') {
    return (
      <button
        onClick={go}
        aria-label={`${pin.title}${isFull ? ', lleno' : ''}`}
        className={cn(
          'glass w-full text-left flex items-center gap-3.5 p-2.5 pr-3.5 rounded-3xl transition-all active:scale-[0.98] hover:border-mist-500/50',
          isFull && 'opacity-60',
          className
        )}
      >
        <span
          className="w-[68px] h-[68px] rounded-[20px] flex-shrink-0 flex items-center justify-center text-mist-050"
          style={{ background: `linear-gradient(160deg, color-mix(in srgb, ${meta.color} 60%, var(--color-ink-900)), var(--color-ink-950))` }}
        >
          <CategoryIcon category={pin.category} emoji={meta.emoji} className="w-[26px] h-[26px]" />
        </span>
        <span className="flex-1 min-w-0">
          <span className="block font-display font-semibold text-[16.5px] text-mist-050 truncate">{pin.title}</span>
          {place && <span className="block text-[12.5px] text-mist-300 truncate mt-0.5">{place}</span>}
          <span className="flex items-center gap-2.5 mt-1.5">
            <Countdown expiresAt={pin.expires_at} className="!px-0 !bg-transparent" />
            <span className="num flex items-center gap-1 text-xs font-bold text-mist-300">
              <Users className="w-3.5 h-3.5" />
              {pin.member_count ?? 0}/{pin.max_members}
            </span>
          </span>
        </span>
        <span
          className={cn(
            'h-10 px-4 rounded-full text-[13px] font-extrabold flex items-center border',
            isFull
              ? 'border-white/15 text-mist-500'
              : 'border-brand-500/45 bg-brand-500/15 text-brand-500'
          )}
        >
          {isFull ? 'Lleno' : 'Unirme'}
        </span>
      </button>
    )
  }

  const isCompact = kind === 'compact'
  return (
    <button
      onClick={go}
      style={{ '--hc': meta.color } as React.CSSProperties}
      className={cn(
        'hero-surface relative w-full text-left overflow-hidden rounded-[30px] border border-white/10',
        'hover:border-mist-500/50 transition-all active:scale-[0.98] shadow-xl shadow-black/40',
        isFeatured && 'border-ember-500/50',
        isCompact ? 'h-40' : 'h-[300px]',
        isFull && 'opacity-70',
        className
      )}
    >
      <span
        className="absolute -right-4 -bottom-6 opacity-[0.12] select-none pointer-events-none"
        aria-hidden
      >
        <CategoryIcon category={pin.category} emoji={meta.emoji} className="w-[150px] h-[150px]" />
      </span>

      <div className="absolute top-0 left-0 right-0 flex items-start justify-between p-3.5">
        <div className="flex items-center gap-1.5">
          <span className="glass rounded-full">
            <CategoryBadge category={pin.category} size="sm" className="!bg-transparent" />
          </span>
          {isFeatured && (
            <span className="inline-flex items-center gap-1 rounded-full bg-ember-500/15 text-ember-500 text-[11px] font-bold px-2 py-0.5">
              <Star className="w-3 h-3 fill-current" /> Destacado
            </span>
          )}
        </div>
        <span className="inline-flex items-center gap-1.5 h-8 pl-3 pr-1 rounded-full bg-black/55 border border-ember-500/50">
          <span className="ember-dot" />
          <Countdown expiresAt={pin.expires_at} showIcon={false} className="!bg-transparent !text-ember-400 !text-[13px]" />
        </span>
      </div>

      <div className="absolute bottom-0 left-0 right-0 p-[18px] pt-24 bg-gradient-to-t from-ink-950/95 via-ink-950/55 to-transparent">
        <h3 className={cn('font-display font-bold text-mist-050 leading-[1.08] tracking-tight', isCompact ? 'text-lg' : 'text-[27px]')}>
          {pin.title}
        </h3>
        {pin.description && !isCompact && (
          <p className="text-[13px] text-mist-300 mt-1.5 line-clamp-2">{pin.description}</p>
        )}
        {place && (
          <div className="flex items-center gap-1.5 text-[13px] text-mist-300 mt-1.5">
            {pin.meeting_point ? <ShieldCheck className="w-3.5 h-3.5 text-brand-500" /> : <MapPin className="w-3.5 h-3.5" />}
            <span className="truncate">{place}</span>
          </div>
        )}

        <div className="flex items-center justify-between mt-3">
          <div className="flex items-center gap-2.5">
            {pin.creator && <Avatar profile={pin.creator} size="sm" showLocalBadge active />}
            <span className="num flex items-center gap-1 text-xs font-bold text-mist-300">
              <Users className="w-3.5 h-3.5" />
              {pin.member_count ?? 0}/{pin.max_members}
              {!isFull && <span className="text-brand-500 ml-1">· {spotsLeft} cupo{spotsLeft !== 1 ? 's' : ''}</span>}
              {isFull && <span className="text-live-500 ml-1">· Lleno</span>}
            </span>
          </div>
          {!isCompact && (
            <span className="w-[46px] h-[46px] rounded-full bg-grad flex items-center justify-center" aria-hidden>
              <ArrowRight className="w-5 h-5" strokeWidth={2.4} />
            </span>
          )}
        </div>
      </div>
    </button>
  )
}
