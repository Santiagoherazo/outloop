'use client'

import dynamic from 'next/dynamic'

const MapView = dynamic(
  () => import('@/components/map/MapView').then(m => m.MapView),
  { ssr: false, loading: () => <div className="w-full h-full bg-ink-900" /> }
)
import { BottomSheet } from '@/components/map/BottomSheet'
import { CategoryFilter } from '@/components/ui/CategoryBadge'
import { NewPinForm } from '@/components/pin/NewPinForm'
import { usePins } from '@/lib/hooks/usePins'
import { useVenues } from '@/lib/hooks/useVenues'
import { useProperties } from '@/lib/hooks/useProperties'
import { useModules } from '@/lib/hooks/useModules'
import { useFriendRequests, usePinInvites } from '@/lib/hooks/useFriends'
import { useGeolocation } from '@/lib/hooks/useGeolocation'
import { useCityDetection } from '@/lib/hooks/useCityDetection'
import { useCurrentUser } from '@/lib/hooks/useAuth'
import { useMapStore, useCityStore } from '@/lib/stores'
import { PinCategory } from '@/types'
import { RefreshCw, Search } from 'lucide-react'
import { cn } from '@/lib/utils'
import { BottomNav } from '@/components/ui/BottomNav'
import { FeatureBoundary } from '@/shared/components/FeatureBoundary'
import { QueryError } from '@/shared/components/QueryError'
import { CityChangePrompt } from '@/components/map/CityChangePrompt'

export default function MapPage() {
  useGeolocation() // arranca GPS + centra mapa automáticamente
  useCityDetection() // compara el GPS contra las ciudades activas y arma el prompt sí/no

  const { userId } = useCurrentUser()
  const activeCityKey = useCityStore((s) => s.activeCityKey)

  const {
    selectedCategory, setSelectedCategory,
    showNewPinModal, setShowNewPinModal, setNewPinCoords,
  } = useMapStore()

  const { data: pins = [], isLoading, isError: pinsError, refetch, isFetching } = usePins(selectedCategory, activeCityKey)
  const { data: venues = [] } = useVenues(activeCityKey)
  const { isEnabled, getModule } = useModules()
  const propertiesEnabled = isEnabled('real_estate')
  const propertiesReason = getModule('real_estate')?.disabledReason
  const { data: properties = [] } = useProperties({ city: activeCityKey ?? undefined, enabled: propertiesEnabled })
  const { data: friendRequests = [] } = useFriendRequests(userId ?? undefined)
  const { data: pinInvites = [] } = usePinInvites(userId ?? undefined)
  const notifCount = friendRequests.length + pinInvites.length

  return (
    <div className="relative w-full h-screen overflow-hidden bg-ink-950">

      {/* Mapa — ocupa toda la pantalla */}
      <div className="absolute inset-0">
        <MapView
          pins={pins}
          venues={venues}
          properties={properties}
        />
      </div>

      {/* Cabecera: degradado para legibilidad sobre el mapa + chips de vidrio */}
      <div className="absolute top-0 left-0 right-0 z-10 pointer-events-none bg-gradient-to-b from-ink-950/95 via-ink-950/60 to-transparent pb-10">
        <div className="pointer-events-auto flex items-center gap-2.5 px-5 pt-[max(1.5rem,env(safe-area-inset-top))] pr-[72px]">
          <div className="glass-strong flex-1 flex items-center gap-2.5 h-[52px] px-[18px] rounded-full text-mist-300">
            <Search className="w-[18px] h-[18px] flex-shrink-0" />
            <span className="text-sm truncate">Planes y lugares cerca de ti</span>
          </div>
          <button
            onClick={() => refetch()}
            className={cn(
              'w-[52px] h-[52px] rounded-full glass-strong flex items-center justify-center text-mist-300 transition-all flex-shrink-0',
              isFetching && 'animate-spin text-brand-500'
            )}
            aria-label="Actualizar outloops cercanos"
          >
            <RefreshCw className="w-[18px] h-[18px]" />
          </button>
        </div>

        <div className="pointer-events-auto px-5 mt-3">
          <CategoryFilter
            selected={selectedCategory}
            onChange={(cat) => setSelectedCategory(cat as PinCategory | null)}
          />
        </div>

        {/* Si falla la carga de pines, el mapa NO se bloquea (sigue
            siendo el módulo núcleo, ver AUD-07 de la auditoría) pero
            antes esto se veía igual que "no hay outloops cerca". */}
        {pinsError && (
          <div className="pointer-events-auto px-5 mt-3">
            <QueryError what="los outloops cercanos" onRetry={refetch} compact />
          </div>
        )}

        {!propertiesEnabled && propertiesReason && (
          <div className="pointer-events-auto px-5 mt-3">
            <div className="glass rounded-2xl px-4 py-2.5">
              <p className="text-xs text-mist-300">Propiedades: {propertiesReason}</p>
            </div>
          </div>
        )}
      </div>

      <BottomSheet pins={pins} loading={isLoading} />
      <FeatureBoundary name="bottom-nav">
        <BottomNav notifCount={notifCount} />
      </FeatureBoundary>
      <CityChangePrompt />

      {showNewPinModal && (
        <NewPinForm onClose={() => { setShowNewPinModal(false); setNewPinCoords(null) }} />
      )}
    </div>
  )
}
