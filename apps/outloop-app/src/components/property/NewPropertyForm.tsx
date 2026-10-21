'use client'

import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { Button } from '@/components/ui/Button'
import { useCreateProperty } from '@/lib/hooks/useProperties'
import { useMapStore, useCityStore } from '@/lib/stores'
import { MEDELLIN_CENTER, cn } from '@/lib/utils'
import { createClient } from '@/lib/supabase/client'
import { X, MapPin, ImagePlus, Loader2 } from 'lucide-react'
import { useRouter } from 'next/navigation'

const schema = z.object({
  title: z.string().min(4, 'Mínimo 4 caracteres').max(100, 'Máximo 100 caracteres'),
  description: z.string().max(1500).optional(),
  listing_type: z.enum(['venta', 'arriendo'] as const),
  property_type: z.enum(['apartamento', 'casa', 'local', 'oficina', 'lote', 'finca'] as const),
  price: z.number().min(0, 'El precio no puede ser negativo'),
  area_m2: z.number().min(0).optional(),
  bedrooms: z.number().min(0).optional(),
  bathrooms: z.number().min(0).optional(),
  address: z.string().max(200).optional(),
  neighborhood: z.string().max(100).optional(),
  contact_phone: z.string().max(30).optional(),
  contact_whatsapp: z.string().max(30).optional(),
})

type FormData = z.infer<typeof schema>

interface NewPropertyFormProps {
  onClose: () => void
}

const MAX_PHOTOS = 6

export function NewPropertyForm({ onClose }: NewPropertyFormProps) {
  const { newPropertyCoords, userLocation } = useMapStore()
  const activeCityKey = useCityStore((s) => s.activeCityKey)
  const createProperty = useCreateProperty()
  const router = useRouter()
  const [submitError, setSubmitError] = useState('')
  const [photos, setPhotos] = useState<string[]>([])
  const [uploadingPhoto, setUploadingPhoto] = useState(false)
  const [photoError, setPhotoError] = useState('')

  const coords = newPropertyCoords ?? userLocation ?? MEDELLIN_CENTER

  const { register, handleSubmit, watch, setValue, formState: { errors } } = useForm<FormData>({
    resolver: zodResolver(schema),
    defaultValues: {
      listing_type: 'venta',
      property_type: 'apartamento',
      price: 0,
    },
  })

  const listingType = watch('listing_type')
  const propertyType = watch('property_type')

  // Mismo patrón de subida que el avatar del perfil (storage/avatars) —
  // acá al bucket `properties`, en la carpeta del usuario (requisito de
  // la policy "Agentes o admin pueden subir fotos de inmuebles").
  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    if (photos.length >= MAX_PHOTOS) {
      setPhotoError(`Máximo ${MAX_PHOTOS} fotos`)
      e.target.value = ''
      return
    }
    if (file.size > 10 * 1024 * 1024) {
      setPhotoError('La imagen es muy pesada (máx. 10MB)')
      e.target.value = ''
      return
    }

    setUploadingPhoto(true)
    setPhotoError('')
    try {
      const supabase = createClient()
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) throw new Error('Debes iniciar sesión')

      const ext = file.name.split('.').pop() ?? 'jpg'
      const path = `properties/${user.id}/${Date.now()}.${ext}`
      const { error: uploadErr } = await supabase.storage
        .from('properties')
        .upload(path, file, { upsert: true, cacheControl: '3600' })
      if (uploadErr) throw uploadErr

      const { data } = supabase.storage.from('properties').getPublicUrl(path)
      setPhotos((prev) => [...prev, data.publicUrl])
    } catch (err) {
      setPhotoError(err instanceof Error ? err.message : 'Error al subir la foto')
    } finally {
      setUploadingPhoto(false)
      e.target.value = ''
    }
  }

  const removePhoto = (url: string) => {
    setPhotos((prev) => prev.filter((p) => p !== url))
  }

  const onSubmit = async (data: FormData) => {
    setSubmitError('')
    try {
      const property = await createProperty.mutateAsync({
        ...data,
        city: activeCityKey,
        lat: coords[1],
        lng: coords[0],
        photo_urls: photos,
      })
      onClose()
      router.push(`/property/${property.id}`)
    } catch (e) {
      setSubmitError(e instanceof Error ? e.message : 'Error al publicar el inmueble. Intenta de nuevo.')
    }
  }

  return (
    <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-end sm:items-center justify-center p-4">
      <div className="glass-strong rounded-3xl w-full max-w-md max-h-[92vh] overflow-y-auto animate-slide-up">

        {/* Header */}
        <div className="flex items-center justify-between p-5 border-b border-white/10 sticky top-0 bg-ink-900 rounded-t-3xl z-10">
          <div>
            <h2 className="text-lg font-semibold text-mist-050">Publicar inmueble</h2>
            <p className="text-xs text-mist-500 mt-0.5 flex items-center gap-1">
              <MapPin className="w-3 h-3" />
              {newPropertyCoords ? 'En el punto que seleccionaste' : 'En tu ubicación actual'}
            </p>
          </div>
          <button onClick={onClose} aria-label="Cerrar" className="p-1.5 rounded-xl hover:bg-ink-800 transition-colors">
            <X className="w-5 h-5 text-mist-500" />
          </button>
        </div>

        <form onSubmit={handleSubmit(onSubmit)} className="p-5 space-y-5">

          {/* Venta / Arriendo */}
          <div>
            <label className="block text-sm font-medium text-mist-300 mb-2">Tipo de publicación</label>
            <div className="grid grid-cols-2 gap-2">
              {(['venta', 'arriendo'] as const).map((v) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => setValue('listing_type', v)}
                  className={cn(
                    'py-2.5 rounded-xl border-2 text-sm font-semibold transition-all capitalize',
                    listingType === v
                      ? 'border-[#e8b44a] bg-[#e8b44a]/15 text-[#f0cd82]'
                      : 'border-ink-700 bg-ink-950 text-mist-500 hover:border-mist-500'
                  )}
                >
                  {v}
                </button>
              ))}
            </div>
          </div>

          {/* Tipo de inmueble */}
          <div>
            <label className="block text-sm font-medium text-mist-300 mb-2">Tipo de inmueble</label>
            <div className="grid grid-cols-3 gap-2">
              {(['apartamento', 'casa', 'local', 'oficina', 'lote', 'finca'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setValue('property_type', t)}
                  className={cn(
                    'py-2 rounded-xl border-2 text-xs font-medium transition-all capitalize',
                    propertyType === t
                      ? 'border-[#e8b44a] bg-[#e8b44a]/15 text-[#f0cd82]'
                      : 'border-ink-700 bg-ink-950 text-mist-500 hover:border-mist-500'
                  )}
                >
                  {t}
                </button>
              ))}
            </div>
          </div>

          {/* Título */}
          <div>
            <label className="block text-sm font-medium text-mist-300 mb-1.5">
              Título <span className="text-live-500">*</span>
            </label>
            <input
              {...register('title')}
              placeholder="ej. Apartamento 3 alcobas cerca al parque"
              className="w-full px-3.5 py-2.5 rounded-xl border border-ink-700 bg-ink-800 text-mist-050 placeholder:text-mist-500 text-sm focus:outline-none focus:ring-2 focus:ring-[#e8b44a]"
            />
            {errors.title && <p className="text-xs text-live-500 mt-1">{errors.title.message}</p>}
          </div>

          {/* Descripción */}
          <div>
            <label className="block text-sm font-medium text-mist-300 mb-1.5">
              Descripción <span className="text-mist-500 font-normal">(opcional)</span>
            </label>
            <textarea
              {...register('description')}
              placeholder="Detalles del inmueble, acabados, sector..."
              rows={3}
              className="w-full px-3.5 py-2.5 rounded-xl border border-ink-700 bg-ink-800 text-mist-050 placeholder:text-mist-500 text-sm focus:outline-none focus:ring-2 focus:ring-[#e8b44a] resize-none"
            />
          </div>

          {/* Precio + Área */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium text-mist-300 mb-1.5">
                Precio (COP) <span className="text-live-500">*</span>
              </label>
              <input
                type="number"
                {...register('price', { valueAsNumber: true })}
                placeholder="350000000"
                className="w-full px-3.5 py-2.5 rounded-xl border border-ink-700 bg-ink-800 text-mist-050 placeholder:text-mist-500 text-sm focus:outline-none focus:ring-2 focus:ring-[#e8b44a]"
              />
              {errors.price && <p className="text-xs text-live-500 mt-1">{errors.price.message}</p>}
            </div>
            <div>
              <label className="block text-sm font-medium text-mist-300 mb-1.5">Área (m²)</label>
              <input
                type="number"
                {...register('area_m2', { valueAsNumber: true })}
                placeholder="80"
                className="w-full px-3.5 py-2.5 rounded-xl border border-ink-700 bg-ink-800 text-mist-050 placeholder:text-mist-500 text-sm focus:outline-none focus:ring-2 focus:ring-[#e8b44a]"
              />
            </div>
          </div>

          {/* Habitaciones + Baños */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium text-mist-300 mb-1.5">Habitaciones</label>
              <input
                type="number"
                {...register('bedrooms', { valueAsNumber: true })}
                placeholder="3"
                className="w-full px-3.5 py-2.5 rounded-xl border border-ink-700 bg-ink-800 text-mist-050 placeholder:text-mist-500 text-sm focus:outline-none focus:ring-2 focus:ring-[#e8b44a]"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-mist-300 mb-1.5">Baños</label>
              <input
                type="number"
                {...register('bathrooms', { valueAsNumber: true })}
                placeholder="2"
                className="w-full px-3.5 py-2.5 rounded-xl border border-ink-700 bg-ink-800 text-mist-050 placeholder:text-mist-500 text-sm focus:outline-none focus:ring-2 focus:ring-[#e8b44a]"
              />
            </div>
          </div>

          {/* Dirección + Barrio */}
          <div>
            <label className="block text-sm font-medium text-mist-300 mb-1.5">
              Dirección <span className="text-mist-500 font-normal">(opcional)</span>
            </label>
            <input
              {...register('address')}
              placeholder="ej. Cra 43A #10-25"
              className="w-full px-3.5 py-2.5 rounded-xl border border-ink-700 bg-ink-800 text-mist-050 placeholder:text-mist-500 text-sm focus:outline-none focus:ring-2 focus:ring-[#e8b44a]"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-mist-300 mb-1.5">
              Barrio <span className="text-mist-500 font-normal">(opcional)</span>
            </label>
            <input
              {...register('neighborhood')}
              placeholder="ej. Laureles"
              className="w-full px-3.5 py-2.5 rounded-xl border border-ink-700 bg-ink-800 text-mist-050 placeholder:text-mist-500 text-sm focus:outline-none focus:ring-2 focus:ring-[#e8b44a]"
            />
          </div>

          {/* Contacto */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium text-mist-300 mb-1.5">
                Teléfono <span className="text-mist-500 font-normal">(opcional)</span>
              </label>
              <input
                {...register('contact_phone')}
                placeholder="300 123 4567"
                className="w-full px-3.5 py-2.5 rounded-xl border border-ink-700 bg-ink-800 text-mist-050 placeholder:text-mist-500 text-sm focus:outline-none focus:ring-2 focus:ring-[#e8b44a]"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-mist-300 mb-1.5">
                WhatsApp <span className="text-mist-500 font-normal">(opcional)</span>
              </label>
              <input
                {...register('contact_whatsapp')}
                placeholder="300 123 4567"
                className="w-full px-3.5 py-2.5 rounded-xl border border-ink-700 bg-ink-800 text-mist-050 placeholder:text-mist-500 text-sm focus:outline-none focus:ring-2 focus:ring-[#e8b44a]"
              />
            </div>
          </div>

          {/* Fotos */}
          <div>
            <label className="block text-sm font-medium text-mist-300 mb-1.5">
              Fotos <span className="text-mist-500 font-normal">(opcional, máx. {MAX_PHOTOS})</span>
            </label>
            <div className="flex flex-wrap gap-2">
              {photos.map((url) => (
                <div key={url} className="relative w-16 h-16 rounded-xl overflow-hidden border border-ink-700">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={url} alt="" className="w-full h-full object-cover" />
                  <button
                    type="button"
                    onClick={() => removePhoto(url)}
                    className="absolute top-0.5 right-0.5 bg-black/70 rounded-full p-0.5"
                  >
                    <X className="w-3 h-3 text-white" />
                  </button>
                </div>
              ))}
              {photos.length < MAX_PHOTOS && (
                <label className="w-16 h-16 rounded-xl border-2 border-dashed border-ink-700 flex items-center justify-center cursor-pointer hover:border-mist-500 transition-colors">
                  {uploadingPhoto ? (
                    <Loader2 className="w-4 h-4 text-mist-500 animate-spin" />
                  ) : (
                    <ImagePlus className="w-4 h-4 text-mist-500" />
                  )}
                  <input type="file" accept="image/*" className="hidden" onChange={handlePhotoUpload} disabled={uploadingPhoto} />
                </label>
              )}
            </div>
            {photoError && <p className="text-xs text-live-500 mt-1.5">{photoError}</p>}
          </div>

          {submitError && (
            <div className="bg-live-500/10 border border-live-500/30 rounded-xl px-4 py-3">
              <p className="text-xs text-live-500">{submitError}</p>
            </div>
          )}

          <Button
            type="submit"
            size="lg"
            loading={createProperty.isPending}
            className="w-full bg-[#e8b44a] text-white hover:bg-[#d4a038]"
          >
            {createProperty.isPending ? 'Publicando...' : 'Publicar inmueble'}
          </Button>
        </form>
      </div>
    </div>
  )
}
