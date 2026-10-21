'use client'

import { useState } from 'react'
import { Pin } from '@/types'
import { PinCard } from '@/components/pin/PinCard'
import { SponsoredCard } from '@/components/pin/SponsoredCard'
import { useMapStore, useCityStore } from '@/lib/stores'
import { useCurrentUser } from '@/lib/hooks/useAuth'
import { useModules } from '@/lib/hooks/useModules'
import { useAdCampaigns, interleaveSponsored } from '@/lib/hooks/useAdCampaigns'
import { cn } from '@/lib/utils'
import { ChevronUp, MapPin, X } from 'lucide-react'

interface BottomSheetProps {
  pins: Pin[]
  loading: boolean
}

export function BottomSheet({ pins, loading }: BottomSheetProps) {
  const { selectedPinId, setSelectedPinId } = useMapStore()
  const [expanded, setExpanded] = useState(false)
  const selectedPin = pins.find(p => p.id === selectedPinId)

  // Publicidad — exclusiva de aliados verificados, con rotación
  // limitada y SIEMPRE oculta para usuarios VIP (profile.pro_until
  // activo). Ver supabase/migrations/2026-advertising-and-vip.sql.
  const { profile } = useCurrentUser()
  const activeCityKey = useCityStore((s) => s.activeCityKey)
  const { isEnabled, getModule } = useModules()
  const { data: campaigns = [] } = useAdCampaigns(activeCityKey ?? undefined)

  const isVip = !!profile?.pro_until && new Date(profile.pro_until) > new Date()
  const adModuleOn = isEnabled('advertising')
  const adDisabledReason = getModule('advertising')?.disabledReason
  const rotationEvery = (getModule('advertising')?.config?.rotation_every as number | undefined) ?? 4

  const feedItems = interleaveSponsored(pins, campaigns, rotationEvery, isVip || !adModuleOn)

  return (
    <div className={cn(
      'absolute bottom-[100px] left-3 right-3 glass-strong rounded-[28px] shadow-2xl shadow-black/50 transition-all duration-300 z-20 overflow-hidden',
      expanded ? 'max-h-[62vh]' : selectedPin ? 'max-h-72' : 'max-h-[88px]'
    )}>
      <button
        type="button"
        className="flex flex-col items-center pt-2.5 pb-2 w-full"
        onClick={() => setExpanded(!expanded)}
        aria-expanded={expanded}
        aria-label={expanded ? 'Contraer lista de planes' : 'Ver lista de planes'}
      >
        <span className="w-10 h-1 rounded-full bg-white/25" />
        <span className="flex items-center justify-between w-full px-5 mt-2.5">
          <span className="font-display text-base font-semibold text-mist-050">
            {loading ? 'Cargando…' : `Cerca de ti · ${pins.length} outloop${pins.length !== 1 ? 's' : ''}`}
          </span>
          <ChevronUp className={cn('w-4 h-4 text-mist-300 transition-transform', expanded && 'rotate-180')} />
        </span>
      </button>

      {selectedPin && !expanded && (
        <div className="px-4 pb-4">
          <div className="relative">
            <button
              onClick={() => setSelectedPinId(null)}
              aria-label="Cerrar vista previa"
              className="absolute top-2 right-2 z-10 w-9 h-9 rounded-full glass flex items-center justify-center"
            >
              <X className="w-4 h-4 text-mist-300" />
            </button>
            <PinCard pin={selectedPin} variant="compact" />
          </div>
        </div>
      )}

      {expanded && (
        <div className="overflow-y-auto max-h-[calc(62vh-64px)] px-4 pb-6 space-y-2.5">
          {!adModuleOn && adDisabledReason && (
            <p className="text-[11.5px] text-mist-300 bg-white/5 rounded-xl px-3 py-2">
              Publicidad: {adDisabledReason}
            </p>
          )}
          {loading && (
            <div className="space-y-2.5">
              {[1, 2, 3].map(i => (
                <div key={i} className="h-[88px] bg-white/5 rounded-3xl animate-pulse" />
              ))}
            </div>
          )}
          {!loading && pins.length === 0 && (
            <div className="text-center py-8">
              <MapPin className="w-7 h-7 text-mist-500 mx-auto mb-2" />
              <p className="text-sm font-semibold text-mist-300">No hay outloops activos ahora</p>
              <p className="text-xs text-mist-300/80 mt-1">Crea el primero con el botón +</p>
            </div>
          )}
          {!loading && feedItems.map(item =>
            item.kind === 'pin'
              ? <PinCard key={item.data.id} pin={item.data} variant="row" />
              : <SponsoredCard key={`ad-${item.data.id}`} campaign={item.data} />
          )}
        </div>
      )}
    </div>
  )
}
