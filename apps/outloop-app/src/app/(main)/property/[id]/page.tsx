'use client'

import { use, useState } from 'react'
import { useRouter } from 'next/navigation'
import {
  ArrowLeft, MapPin, BedDouble, Bath, Ruler, Phone, MessageCircle, Star,
  ShieldCheck, Trash2, MoreVertical,
} from 'lucide-react'
import { useProperty, useDeleteProperty, useUpdatePropertyStatus } from '@/lib/hooks/useProperties'
import { useCurrentUser } from '@/lib/hooks/useAuth'
import { Avatar } from '@/components/ui/Avatar'
import { Button } from '@/components/ui/Button'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { formatPrice, cn } from '@/lib/utils'
import { PropertyStatus } from '@/types'

interface PageProps { params: Promise<{ id: string }> }

const PROPERTY_TYPE_LABEL: Record<string, string> = {
  apartamento: 'Apartamento', casa: 'Casa', local: 'Local',
  oficina: 'Oficina', lote: 'Lote', finca: 'Finca',
}

const STATUS_LABEL: Record<PropertyStatus, string> = {
  active: 'Disponible', sold: 'Vendido', rented: 'Arrendado', inactive: 'Inactivo',
}

export default function PropertyPage({ params }: PageProps) {
  const { id } = use(params)
  const router = useRouter()
  const { userId } = useCurrentUser()
  const [photoIndex, setPhotoIndex] = useState(0)
  const [showActions, setShowActions] = useState(false)
  const [confirmingDelete, setConfirmingDelete] = useState(false)

  const { data: property, isLoading } = useProperty(id)
  const deleteProperty = useDeleteProperty()
  const updateStatus = useUpdatePropertyStatus()

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-screen bg-ink-950">
        <div className="w-6 h-6 border-2 border-[#7c5cff] border-t-transparent rounded-full animate-spin" />
      </div>
    )
  }

  if (!property) {
    return (
      <div className="flex flex-col items-center justify-center h-screen bg-ink-950 px-6 text-center gap-3">
        <p className="text-sm text-mist-500">Este inmueble ya no está disponible.</p>
        <Button variant="secondary" onClick={() => router.push('/properties')}>Volver al listado</Button>
      </div>
    )
  }

  const isOwner = property.owner_id === userId
  const isForSale = property.listing_type === 'venta'
  const photos = property.photo_urls?.length ? property.photo_urls : []

  const handleDelete = async () => {
    await deleteProperty.mutateAsync(property.id)
    router.push('/properties')
  }

  return (
    <div className="min-h-screen bg-ink-950 pb-10">
      {/* Galería */}
      <div className="relative h-72 bg-ink-900">
        {photos.length ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={photos[photoIndex]} alt={property.title} className="w-full h-full object-cover" />
        ) : (
          <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-[#7c5cff]/20 to-ink-900">
            <span className="text-6xl opacity-30" aria-hidden>🏠</span>
          </div>
        )}
        <div className="absolute inset-0 bg-gradient-to-b from-black/60 via-transparent to-transparent" />

        <div className="absolute top-0 left-0 right-0 flex items-center justify-between p-4 pt-[max(1rem,env(safe-area-inset-top))]">
          <button onClick={() => router.back()} className="p-2 rounded-full bg-black/40 backdrop-blur-sm">
            <ArrowLeft className="w-5 h-5 text-white" />
          </button>
          {isOwner && (
            <div className="relative">
              <button onClick={() => setShowActions((s) => !s)} className="p-2 rounded-full bg-black/40 backdrop-blur-sm">
                <MoreVertical className="w-5 h-5 text-white" />
              </button>
              {showActions && (
                <div className="absolute right-0 mt-2 w-48 bg-ink-900 border border-ink-700 rounded-xl shadow-xl overflow-hidden z-10">
                  {(['active', 'sold', 'rented', 'inactive'] as PropertyStatus[])
                    .filter((s) => s !== property.status)
                    .map((s) => (
                      <button
                        key={s}
                        onClick={() => { updateStatus.mutate({ propertyId: property.id, status: s }); setShowActions(false) }}
                        className="w-full text-left px-4 py-2.5 text-xs text-mist-300 hover:bg-ink-800 transition-colors"
                      >
                        Marcar como {STATUS_LABEL[s].toLowerCase()}
                      </button>
                    ))}
                  <button
                    onClick={() => { setShowActions(false); setConfirmingDelete(true) }}
                    className="w-full text-left px-4 py-2.5 text-xs text-live-500 hover:bg-ink-800 transition-colors flex items-center gap-1.5 border-t border-ink-800"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> Borrar publicación
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        {photos.length > 1 && (
          <div className="absolute bottom-3 left-0 right-0 flex justify-center gap-1.5">
            {photos.map((_, i) => (
              <button
                key={i}
                onClick={() => setPhotoIndex(i)}
                className={cn('w-1.5 h-1.5 rounded-full transition-all', i === photoIndex ? 'bg-white w-4' : 'bg-white/40')}
              />
            ))}
          </div>
        )}

        <div className="absolute top-4 left-16 flex gap-2">
          <span className={cn('text-xs font-bold px-3 py-1 rounded-full', isForSale ? 'bg-[#7c5cff] text-white' : 'bg-cyan-500 text-ink-950')}>
            {isForSale ? 'Venta' : 'Arriendo'}
          </span>
          {property.featured && (
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-400/90 text-ink-950 text-xs font-bold px-3 py-1">
              <Star className="w-3 h-3 fill-current" /> Destacado
            </span>
          )}
        </div>
      </div>

      <div className="p-5 space-y-5">
        {property.status !== 'active' && (
          <div className="bg-ink-900 border border-ink-800 rounded-xl px-4 py-2.5">
            <p className="text-xs font-semibold text-mist-300">Estado: {STATUS_LABEL[property.status]}</p>
          </div>
        )}

        <div>
          <p className="text-2xl font-extrabold text-mist-050">
            {formatPrice(property.price, property.currency)}
            {!isForSale && <span className="text-sm font-medium text-mist-500"> /mes</span>}
          </p>
          <h1 className="text-lg font-semibold text-mist-050 mt-1">{property.title}</h1>
          {(property.address || property.neighborhood) && (
            <p className="flex items-center gap-1 text-sm text-mist-500 mt-1.5">
              <MapPin className="w-3.5 h-3.5" />
              {[property.address, property.neighborhood].filter(Boolean).join(', ')}
            </p>
          )}
        </div>

        {/* Características */}
        <div className="flex items-center gap-4 py-3 border-y border-ink-800">
          <span className="text-sm text-mist-300">{PROPERTY_TYPE_LABEL[property.property_type]}</span>
          {property.area_m2 != null && (
            <span className="flex items-center gap-1.5 text-sm text-mist-300"><Ruler className="w-4 h-4 text-mist-500" /> {property.area_m2}m²</span>
          )}
          {property.bedrooms != null && (
            <span className="flex items-center gap-1.5 text-sm text-mist-300"><BedDouble className="w-4 h-4 text-mist-500" /> {property.bedrooms}</span>
          )}
          {property.bathrooms != null && (
            <span className="flex items-center gap-1.5 text-sm text-mist-300"><Bath className="w-4 h-4 text-mist-500" /> {property.bathrooms}</span>
          )}
        </div>

        {property.description && (
          <div>
            <h2 className="text-sm font-semibold text-mist-050 mb-1.5">Descripción</h2>
            <p className="text-sm text-mist-300 whitespace-pre-wrap leading-relaxed">{property.description}</p>
          </div>
        )}

        {/* Publicado por */}
        {property.owner && (
          <div className="flex items-center gap-3 bg-ink-900 border border-ink-800 rounded-2xl p-3.5">
            <Avatar profile={property.owner} size="md" />
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-1.5">
                <p className="text-sm font-semibold text-mist-050 truncate">{property.owner.display_name}</p>
                {property.owner.is_real_estate_agent && (
                  <ShieldCheck className="w-4 h-4 text-cyan-400 flex-shrink-0" />
                )}
              </div>
              <p className="text-xs text-mist-500">Agente inmobiliario</p>
            </div>
          </div>
        )}

        {/* Contacto */}
        {(property.contact_phone || property.contact_whatsapp) && property.status === 'active' && (
          <div className="grid grid-cols-2 gap-3">
            {property.contact_whatsapp && (
              <a
                href={`https://wa.me/${property.contact_whatsapp.replace(/\D/g, '')}`}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-center gap-2 py-3 rounded-xl bg-green-500 text-white text-sm font-semibold"
              >
                <MessageCircle className="w-4 h-4" /> WhatsApp
              </a>
            )}
            {property.contact_phone && (
              <a
                href={`tel:${property.contact_phone.replace(/\s/g, '')}`}
                className="flex items-center justify-center gap-2 py-3 rounded-xl bg-ink-800 text-mist-050 text-sm font-semibold"
              >
                <Phone className="w-4 h-4" /> Llamar
              </a>
            )}
          </div>
        )}
      </div>

      {confirmingDelete && (
        <ConfirmDialog
          title="Borrar este inmueble"
          message="Esta acción no se puede deshacer."
          confirmLabel="Borrar"
          danger
          onConfirm={() => { setConfirmingDelete(false); handleDelete() }}
          onCancel={() => setConfirmingDelete(false)}
        />
      )}
    </div>
  )
}
