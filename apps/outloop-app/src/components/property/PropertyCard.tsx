'use client'

import { Property } from '@/types'
import { formatPrice, cn } from '@/lib/utils'
import { Avatar } from '@/components/ui/Avatar'
import { BedDouble, Bath, Ruler, MapPin, Star, ShieldCheck } from 'lucide-react'
import { useRouter } from 'next/navigation'

interface PropertyCardProps {
  property: Property
  compact?: boolean
  className?: string
}

const PROPERTY_TYPE_LABEL: Record<Property['property_type'], string> = {
  apartamento: 'Apartamento',
  casa: 'Casa',
  local: 'Local',
  oficina: 'Oficina',
  lote: 'Lote',
  finca: 'Finca',
}

export function PropertyCard({ property, compact = false, className }: PropertyCardProps) {
  const router = useRouter()
  const isForSale = property.listing_type === 'venta'
  const photo = property.photo_urls?.[0]

  return (
    <button
      onClick={() => router.push(`/property/${property.id}`)}
      className={cn(
        'relative w-full text-left overflow-hidden rounded-3xl border border-ink-700/60 bg-ink-900',
        'hover:border-mist-500/60 transition-all active:scale-[0.98]',
        property.featured && 'border-amber-400/50',
        compact ? 'h-40' : 'h-56',
        className
      )}
    >
      {/* Foto o marca de agua si no hay */}
      {photo ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={photo} alt={property.title} className="absolute inset-0 w-full h-full object-cover" />
      ) : (
        <div className="absolute inset-0 bg-gradient-to-br from-[#e8b44a]/20 to-ink-900 flex items-center justify-center">
          <span className="text-[72px] leading-none opacity-20 select-none" aria-hidden>🏠</span>
        </div>
      )}

      <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/25 to-black/10" />

      {/* Top row — tipo de listing + destacado */}
      <div className="absolute top-0 left-0 right-0 flex items-start justify-between p-3.5">
        <span
          className={cn(
            'text-[11px] font-bold px-2.5 py-1 rounded-full',
            isForSale ? 'bg-[#e8b44a] text-white' : 'bg-cyan-500 text-ink-950'
          )}
        >
          {isForSale ? 'Venta' : 'Arriendo'}
        </span>
        {property.featured && (
          <span className="inline-flex items-center gap-1 rounded-full bg-amber-400/90 text-ink-950 text-[11px] font-bold px-2 py-0.5">
            <Star className="w-3 h-3 fill-current" /> Destacado
          </span>
        )}
      </div>

      {/* Bottom overlay — precio, título, datos */}
      <div className="absolute bottom-0 left-0 right-0 p-4">
        <p className="text-lg font-extrabold text-mist-050 leading-none">
          {formatPrice(property.price, property.currency)}
          {!isForSale && <span className="text-xs font-medium text-mist-300"> /mes</span>}
        </p>
        <h3 className={cn('font-semibold text-mist-050 leading-snug mt-1', compact ? 'text-sm' : 'text-base')}>
          {property.title}
        </h3>

        <div className="flex items-center gap-3 mt-2 text-xs text-mist-300">
          <span>{PROPERTY_TYPE_LABEL[property.property_type]}</span>
          {property.area_m2 != null && (
            <span className="flex items-center gap-1"><Ruler className="w-3 h-3" /> {property.area_m2}m²</span>
          )}
          {property.bedrooms != null && (
            <span className="flex items-center gap-1"><BedDouble className="w-3 h-3" /> {property.bedrooms}</span>
          )}
          {property.bathrooms != null && (
            <span className="flex items-center gap-1"><Bath className="w-3 h-3" /> {property.bathrooms}</span>
          )}
        </div>

        <div className="flex items-center justify-between mt-2.5">
          <div className="flex items-center gap-1.5 text-xs text-mist-300 min-w-0">
            {property.owner && <Avatar profile={property.owner} size="xs" />}
            <span className="truncate">{property.owner?.display_name}</span>
            {property.owner?.is_real_estate_agent && (
              <ShieldCheck className="w-3.5 h-3.5 text-cyan-400 flex-shrink-0" aria-label="Agente verificado" />
            )}
          </div>
          {property.neighborhood && (
            <div className="flex items-center gap-1 text-xs text-mist-300 flex-shrink-0">
              <MapPin className="w-3 h-3" />
              <span className="truncate max-w-[90px]">{property.neighborhood}</span>
            </div>
          )}
        </div>
      </div>
    </button>
  )
}
