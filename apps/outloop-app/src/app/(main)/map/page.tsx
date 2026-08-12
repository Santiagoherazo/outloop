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
import { Plus, RefreshCw, Search } from 'lucide-react'
import Link from 'next/link'
import { cn } from '@/lib/utils'
import { BottomNav } from '@/components/ui/BottomNav'
import { FeatureBoundary } from '@/shared/components/FeatureBoundary'
import { QueryError } from '@/shared/components/QueryError'
import { Avatar } from '@/components/ui/Avatar'
import { CityChangePrompt } from '@/components/map/CityChangePrompt'

export default function MapPage() {
  useGeolocation() // arranca GPS + centra mapa automáticamente
  useCityDetection() // compara el GPS contra las ciudades activas y arma el prompt sí/no

  const { userId, profile } = useCurrentUser()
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

      {/* Header estilo "Discover" del mockup — degradado navy para legibilidad sobre el mapa */}
      <div className="absolute top-0 left-0 right-0 z-10 pointer-events-none bg-gradient-to-b from-ink-950/90 via-ink-950/50 to-transparent pb-8">
        <div className="pointer-events-auto flex items-start justify-between px-4 pt-4">
          <div>
            <h1 className="text-2xl font-bold text-mist-050 tracking-tight leading-none">Discover</h1>
            <p className="text-cyan-400 font-medium text-sm mt-1">Work The Room</p>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => refetch()}
              className={cn(
                'w-10 h-10 rounded-full bg-ink-900/80 backdrop-blur-md border border-ink-800 flex items-center justify-center text-mist-300 transition-all',
                isFetching && 'animate-spin text-cyan-400'
              )}
              aria-label="Actualizar outloops cercanos"
            >
              <RefreshCw className="w-4 h-4" />
            </button>

            <Link href="/profile" className="relative">
              {profile ? (
                <Avatar profile={profile} size="sm" />
              ) : (
                <div className="w-10 h-10 rounded-full bg-ink-900/80 backdrop-blur-md border border-ink-800" />
              )}
              {notifCount > 0 && (
                <span className="absolute -top-1 -right-1 bg-live-500 text-mist-050 text-[10px] font-bold rounded-full w-4 h-4 flex items-center justify-center border-2 border-ink-950">
                  {notifCount > 9 ? '9+' : notifCount}
                </span>
              )}
            </Link>
          </div>
        </div>

        {/* Barra de búsqueda — mismo patrón "Search Event" del mockup */}
        <div className="pointer-events-auto px-4 mt-3.5">
          <div className="flex items-center gap-2.5 bg-ink-900/70 backdrop-blur-md border border-ink-700/70 rounded-full px-4 py-2.5 text-mist-500">
            <Search className="w-4 h-4 flex-shrink-0" />
            <span className="text-sm">Buscar outloop</span>
          </div>
        </div>

        {/* Filtros de categoría */}
        <div className="pointer-events-auto px-4 mt-3">
          <CategoryFilter
            selected={selectedCategory}
            onChange={(cat) => setSelectedCategory(cat as PinCategory | null)}
          />
        </div>

        {/* Si falla la carga de pines, el mapa NO se bloquea (sigue
            siendo el módulo núcleo, ver AUD-07 de la auditoría) pero
            antes esto se veía exactamente igual que "no hay outloops
            cerca" — sin ningún aviso. Ahora es explícito y se puede
            reintentar sin recargar toda la página. */}
        {pinsError && (
          <div className="pointer-events-auto px-4 mt-3">
            <QueryError what="los outloops cercanos" onRetry={refetch} compact />
          </div>
        )}

        {/* Aviso de mantenimiento para funciones internas del mapa (ej.
            capa de propiedades) — el mapa en sí nunca se apaga, pero
            sus piezas internas sí, y si el admin dejó una razón se la
            mostramos acá en vez de que la capa desaparezca en silencio. */}
        {!propertiesEnabled && propertiesReason && (
          <div className="pointer-events-auto px-4 mt-3">
            <div className="bg-ink-900/80 backdrop-blur-md border border-ink-700/70 rounded-2xl px-4 py-2.5">
              <p className="text-xs text-mist-300">🏠 Propiedades: {propertiesReason}</p>
            </div>
          </div>
        )}
      </div>

      {/* FAB crear outloop — amarillo de acento, encima del BottomSheet */}
      <button
        onClick={() => setShowNewPinModal(true)}
        className="absolute bottom-64 right-4 z-20 bg-accent-500 text-ink-950 rounded-full w-14 h-14 flex items-center justify-center shadow-lg shadow-black/40 hover:bg-accent-400 active:scale-95 transition-all"
        aria-label="Crear outloop"
      >
        <Plus className="w-6 h-6" strokeWidth={2.5} />
      </button>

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
