'use client'

import { useEffect } from 'react'
import { useMapStore, useCityStore, DISMISS_COOLDOWN_MS } from '@/lib/stores'
import { useCities } from './useCities'
import { nearestCity } from '@/lib/utils'

/**
 * Compara la ubicación GPS actual contra las ciudades activas. Si el
 * usuario está claramente dentro del radio de una ciudad distinta a la
 * que tiene cargada, dispara el prompt de "¿cambiaste de ciudad?" — pero
 * respeta el rechazo anterior por unas horas para no ser insistente con
 * alguien que vive cerca del límite de dos ciudades o viaja seguido.
 */
export function useCityDetection() {
  const userLocation = useMapStore((s) => s.userLocation)
  const { activeCityKey, pendingCity, setPendingCity, dismissedCityKey, dismissedAt } = useCityStore()
  const { data: cities = [] } = useCities()

  useEffect(() => {
    if (!userLocation || cities.length === 0) return
    const [lng, lat] = userLocation
    const result = nearestCity(lat, lng, cities)
    if (!result || !result.withinRadius) return // fuera de toda ciudad conocida: no molestamos
    if (result.city.key === activeCityKey) {
      if (pendingCity) setPendingCity(null) // volvió a la ciudad activa, cancela el prompt si estaba abierto
      return
    }

    const recentlyDismissed =
      dismissedCityKey === result.city.key &&
      dismissedAt !== null &&
      Date.now() - dismissedAt < DISMISS_COOLDOWN_MS
    if (recentlyDismissed) return

    if (!pendingCity || pendingCity.key !== result.city.key) {
      setPendingCity({ key: result.city.key, name: result.city.name })
    }
  }, [userLocation, cities, activeCityKey, pendingCity, dismissedCityKey, dismissedAt, setPendingCity])
}
