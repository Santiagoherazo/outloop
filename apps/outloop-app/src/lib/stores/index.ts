import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { Profile, PinCategory } from '@/types'

interface AuthState {
  profile: Profile | null
  setProfile: (profile: Profile | null) => void
}

export const useAuthStore = create<AuthState>((set) => ({
  profile: null,
  setProfile: (profile) => set({ profile }),
}))

interface MapState {
  selectedCategory: PinCategory | null
  setSelectedCategory: (cat: PinCategory | null) => void
  userLocation: [number, number] | null
  setUserLocation: (loc: [number, number] | null) => void
  selectedPinId: string | null
  setSelectedPinId: (id: string | null) => void
  showNewPinModal: boolean
  setShowNewPinModal: (show: boolean) => void
  newPinCoords: [number, number] | null
  setNewPinCoords: (coords: [number, number] | null) => void
  /** Módulo Promoción de Inmuebles — mismo patrón que los pines. */
  selectedPropertyId: string | null
  setSelectedPropertyId: (id: string | null) => void
  showNewPropertyModal: boolean
  setShowNewPropertyModal: (show: boolean) => void
  newPropertyCoords: [number, number] | null
  setNewPropertyCoords: (coords: [number, number] | null) => void
}

export const useMapStore = create<MapState>((set) => ({
  selectedCategory: null,
  setSelectedCategory: (cat) => set({ selectedCategory: cat }),
  userLocation: null,
  setUserLocation: (loc) => set({ userLocation: loc }),
  selectedPinId: null,
  setSelectedPinId: (id) => set({ selectedPinId: id }),
  showNewPinModal: false,
  setShowNewPinModal: (show) => set({ showNewPinModal: show }),
  newPinCoords: null,
  setNewPinCoords: (coords) => set({ newPinCoords: coords }),
  selectedPropertyId: null,
  setSelectedPropertyId: (id) => set({ selectedPropertyId: id }),
  showNewPropertyModal: false,
  setShowNewPropertyModal: (show) => set({ showNewPropertyModal: show }),
  newPropertyCoords: null,
  setNewPropertyCoords: (coords) => set({ newPropertyCoords: coords }),
}))

interface PendingCity {
  key: string
  name: string
}

interface CityState {
  /** Ciudad cuya data (pins/venues) está cargada ahora mismo. Persiste entre sesiones. */
  activeCityKey: string
  setActiveCityKey: (key: string) => void
  /** Ciudad distinta detectada por GPS, esperando que el usuario confirme sí/no. */
  pendingCity: PendingCity | null
  setPendingCity: (city: PendingCity | null) => void
  /** Última ciudad que el usuario rechazó cambiar + cuándo, para no volver a preguntar de inmediato. */
  dismissedCityKey: string | null
  dismissedAt: number | null
  dismissCity: (key: string) => void
}

const DISMISS_COOLDOWN_MS = 6 * 60 * 60 * 1000 // 6h — vuelve a preguntar si sigue ahí después de eso

export const useCityStore = create<CityState>()(
  persist(
    (set) => ({
      activeCityKey: 'medellin',
      setActiveCityKey: (key) => set({ activeCityKey: key, pendingCity: null }),
      pendingCity: null,
      setPendingCity: (city) => set({ pendingCity: city }),
      dismissedCityKey: null,
      dismissedAt: null,
      dismissCity: (key) => set({ dismissedCityKey: key, dismissedAt: Date.now(), pendingCity: null }),
    }),
    {
      name: 'outloop-city',
      partialize: (s) => ({
        activeCityKey: s.activeCityKey,
        dismissedCityKey: s.dismissedCityKey,
        dismissedAt: s.dismissedAt,
      }),
    }
  )
)

export { DISMISS_COOLDOWN_MS }
