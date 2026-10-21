'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { ArrowLeft, Plus, Home as HomeIcon, Home } from 'lucide-react'
import { useCurrentUser } from '@/lib/hooks/useAuth'
import { useModules } from '@/lib/hooks/useModules'
import { useProperties } from '@/lib/hooks/useProperties'
import { useCityStore } from '@/lib/stores'
import { PropertyListingType, PropertyType } from '@/types'
import { Button } from '@/components/ui/Button'
import { BottomNav } from '@/components/ui/BottomNav'
import { FeatureBoundary } from '@/shared/components/FeatureBoundary'
import { QueryError } from '@/shared/components/QueryError'
import { PropertyCard } from '@/components/property/PropertyCard'
import { NewPropertyForm } from '@/components/property/NewPropertyForm'
import { cn } from '@/lib/utils'

const LISTING_FILTERS: { key: PropertyListingType | 'todos'; label: string }[] = [
  { key: 'todos', label: 'Todos' },
  { key: 'venta', label: 'Venta' },
  { key: 'arriendo', label: 'Arriendo' },
]

const TYPE_FILTERS: { key: PropertyType | 'todos'; label: string }[] = [
  { key: 'todos', label: 'Cualquiera' },
  { key: 'apartamento', label: 'Apartamento' },
  { key: 'casa', label: 'Casa' },
  { key: 'local', label: 'Local' },
  { key: 'oficina', label: 'Oficina' },
  { key: 'lote', label: 'Lote' },
  { key: 'finca', label: 'Finca' },
]

export default function PropertiesPage() {
  const router = useRouter()
  const { profile } = useCurrentUser()
  const { isEnabled, isLoading: modulesLoading } = useModules()
  const activeCityKey = useCityStore((s) => s.activeCityKey)

  const [listingFilter, setListingFilter] = useState<PropertyListingType | 'todos'>('todos')
  const [typeFilter, setTypeFilter] = useState<PropertyType | 'todos'>('todos')
  const [showForm, setShowForm] = useState(false)

  // No hay noción de "admin" en el frontend de la app (eso vive solo en
  // outloop-admin) — la seguridad real la da la policy de RLS en
  // `properties`. Acá solo es UX: mostrar/ocultar el botón de publicar.
  // Un admin que quiera publicar puede hacerlo entrando directo a
  // /properties?publish=1, o mejor, que otro admin le prenda el flag.
  const canPublish = !!profile?.is_real_estate_agent

  const { data: properties = [], isLoading, isError, refetch } = useProperties({
    city: activeCityKey ?? undefined,
    listing_type: listingFilter === 'todos' ? undefined : listingFilter,
    property_type: typeFilter === 'todos' ? undefined : typeFilter,
  })

  if (!modulesLoading && !isEnabled('real_estate')) {
    return (
      <div className="flex flex-col items-center justify-center h-screen aurora px-6 text-center gap-3">
        <HomeIcon className="w-8 h-8 text-mist-500" />
        <p className="text-sm text-mist-500">La promoción de inmuebles no está disponible por ahora.</p>
        <Button variant="secondary" onClick={() => router.push('/home')}>Volver</Button>
      </div>
    )
  }

  return (
    <div className="min-h-screen aurora pb-28">
      <div className="sticky top-0 z-10 glass-strong border-b border-white/10 px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-3">
        <div className="flex items-center justify-between mb-3">
          <button onClick={() => router.push('/home')} className="p-1.5 -ml-1.5 rounded-xl hover:bg-ink-800 transition-colors">
            <ArrowLeft className="w-5 h-5 text-mist-300" />
          </button>
          <h1 className="text-base font-semibold text-mist-050">Inmuebles</h1>
          {canPublish ? (
            <button onClick={() => setShowForm(true)} className="p-1.5 -mr-1.5 rounded-xl hover:bg-ink-800 transition-colors">
              <Plus className="w-5 h-5 text-[#f0cd82]" />
            </button>
          ) : (
            <div className="w-8" />
          )}
        </div>

        <div className="flex gap-2 mb-2">
          {LISTING_FILTERS.map(({ key, label }) => (
            <button
              key={key}
              onClick={() => setListingFilter(key)}
              className={cn(
                'px-3.5 min-h-[40px] rounded-full text-xs font-semibold transition-colors',
                listingFilter === key ? 'bg-grad text-ink-950' : 'glass text-mist-500'
              )}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex gap-2 overflow-x-auto -mx-4 px-4 pb-1">
          {TYPE_FILTERS.map(({ key, label }) => (
            <button
              key={key}
              onClick={() => setTypeFilter(key)}
              className={cn(
                'flex-shrink-0 px-3 py-1 rounded-full text-[11px] font-medium border transition-colors',
                typeFilter === key
                  ? 'border-transparent bg-[#e8b44a]/20 text-[#f0cd82]'
                  : 'border-ink-700 text-mist-500'
              )}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="p-4">
        {!canPublish && (
          <div className="glass rounded-2xl px-4 py-3 mb-4 flex items-start gap-2.5">
            <HomeIcon className="w-4 h-4 text-mist-500 flex-shrink-0 mt-0.5" />
            <p className="text-xs text-mist-500">
              ¿Eres agente inmobiliario? Escríbenos por soporte para verificar tu cuenta y publicar.
            </p>
          </div>
        )}

        {isLoading ? (
          <div className="flex justify-center py-16">
            <div className="w-6 h-6 border-2 border-[#e8b44a] border-t-transparent rounded-full animate-spin" />
          </div>
        ) : isError ? (
          <QueryError what="los inmuebles" onRetry={refetch} />
        ) : !properties.length ? (
          <div className="text-center py-16 px-6">
            <div className="w-14 h-14 mx-auto mb-3 rounded-full glass flex items-center justify-center text-accent-400"><Home className="w-6 h-6" /></div>
            <p className="text-sm text-mist-500">Todavía no hay inmuebles publicados con estos filtros.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {properties.map((property) => (
              <PropertyCard key={property.id} property={property} />
            ))}
          </div>
        )}
      </div>

      {showForm && <NewPropertyForm onClose={() => setShowForm(false)} />}

      <FeatureBoundary name="bottom-nav">
        <BottomNav />
      </FeatureBoundary>
    </div>
  )
}
