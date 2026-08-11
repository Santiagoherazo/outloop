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
import { ChevronUp, X } from 'lucide-react'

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
      'absolute bottom-[84px] left-2 right-2 bg-ink-900/95 backdrop-blur-md border border-ink-700 rounded-3xl shadow-2xl shadow-black/50 transition-all duration-300 z-20 overflow-hidden',
      expanded ? 'max-h-[65vh]' : selectedPin ? 'max-h-72' : 'max-h-40'
    )}>
      {/* Handle */}
      <div
        className="flex flex-col items-center pt-3 pb-2 cursor-pointer"
        onClick={() => setExpanded(!expanded)}
      >
        <div className="w-10 h-1 rounded-full bg-ink-700" />
        <div className="flex items-center justify-between w-full px-4 mt-2">
          <span className="text-sm font-semibold text-mist-050">
            {loading ? 'Cargando...' : `Discover · ${pins.length} outloop${pins.length !== 1 ? 's' : ''} cerca`}
          </span>
          <ChevronUp className={cn('w-4 h-4 text-mist-500 transition-transform', expanded && 'rotate-180')} />
        </div>
      </div>

      {/* Selected pin preview */}
      {selectedPin && !expanded && (
        <div className="px-4 pb-4">
          <div className="relative">
            <button
              onClick={() => setSelectedPinId(null)}
              className="absolute top-2 right-2 z-10 p-1 rounded-full bg-ink-800 hover:bg-ink-700"
            >
              <X className="w-3.5 h-3.5 text-mist-300" />
            </button>
            <PinCard pin={selectedPin} compact />
          </div>
        </div>
      )}

      {/* Full list */}
      {expanded && (
        <div className="overflow-y-auto max-h-[calc(65vh-60px)] px-4 pb-6 space-y-3">
          {!adModuleOn && adDisabledReason && (
            <p className="text-[11px] text-mist-500 bg-ink-800/60 rounded-xl px-3 py-2">
              📢 Publicidad: {adDisabledReason}
            </p>
          )}
          {loading && (
            <div className="space-y-3">
              {[1, 2, 3].map(i => (
                <div key={i} className="h-52 bg-ink-800 rounded-3xl animate-pulse" />
              ))}
            </div>
          )}
          {!loading && pins.length === 0 && (
            <div className="text-center py-8">
              <p className="text-2xl mb-2">📍</p>
              <p className="text-sm font-medium text-mist-300">No hay outloops activos ahora</p>
              <p className="text-xs text-mist-500 mt-1">¡Crea el primero tocando el mapa!</p>
            </div>
          )}
          {!loading && feedItems.map(item =>
            item.kind === 'pin'
              ? <PinCard key={item.data.id} pin={item.data} />
              : <SponsoredCard key={`ad-${item.data.id}`} campaign={item.data} />
          )}
        </div>
      )}
    </div>
  )
}
