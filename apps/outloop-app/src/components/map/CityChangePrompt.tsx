'use client'

import { MapPin } from 'lucide-react'
import { useCityStore } from '@/lib/stores'
import { useCities } from '@/lib/hooks/useCities'

/**
 * "Parece que estás en <ciudad> — ¿cargamos esa ciudad?" Sí cambia la
 * ciudad activa (y con eso el queryKey de pins/venues, que refetchean
 * solos); No solo recuerda el rechazo por unas horas — no vuelve a
 * insistir de inmediato.
 */
export function CityChangePrompt() {
  const { activeCityKey, pendingCity, setActiveCityKey, dismissCity } = useCityStore()
  const { data: cities = [] } = useCities()

  if (!pendingCity) return null

  const currentName = cities.find((c) => c.key === activeCityKey)?.name ?? activeCityKey

  return (
    <div className="fixed inset-x-0 bottom-28 z-50 px-4 flex justify-center pointer-events-none">
      <div className="pointer-events-auto max-w-sm w-full bg-ink-900 border border-ink-700 rounded-3xl shadow-xl p-4 flex gap-3">
        <div className="w-9 h-9 rounded-full bg-cyan-500/15 flex items-center justify-center shrink-0">
          <MapPin className="w-4.5 h-4.5 text-cyan-400" />
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-sm font-semibold text-mist-050">Parece que estás en {pendingCity.name}</p>
          <p className="text-xs text-mist-500 mt-0.5">
            Estabas viendo outloops de {currentName}. ¿Cargamos los de {pendingCity.name} para que veas lo que hay cerca?
          </p>
          <div className="flex gap-2 mt-3">
            <button
              onClick={() => setActiveCityKey(pendingCity.key)}
              className="flex-1 bg-accent-500 hover:bg-accent-400 active:scale-95 transition-all text-ink-950 text-xs font-bold rounded-full px-3 py-2"
            >
              Sí, cambiar
            </button>
            <button
              onClick={() => dismissCity(pendingCity.key)}
              className="flex-1 bg-ink-800 hover:bg-ink-700 active:scale-95 transition-all text-mist-300 text-xs font-medium rounded-full px-3 py-2"
            >
              No, seguir en {currentName}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
