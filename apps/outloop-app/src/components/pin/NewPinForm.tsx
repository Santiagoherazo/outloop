'use client'

import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { DURATION_OPTIONS } from '@/types'
import { useCategories } from '@/lib/hooks/useCategories'
import { Button } from '@/components/ui/Button'
import { useCreatePin } from '@/lib/hooks/usePins'
import { LiabilityConsent } from '@/components/pin/LiabilityConsent'
import { useMapStore, useCityStore } from '@/lib/stores'
import { MEDELLIN_CENTER } from '@/lib/utils'
import { cn } from '@/lib/utils'
import { X, MapPin } from 'lucide-react'
import { useRouter } from 'next/navigation'

const schema = z.object({
  title: z.string().min(4, 'Mínimo 4 caracteres').max(60, 'Máximo 60 caracteres'),
  description: z.string().max(200).optional(),
  category: z.string().min(1, 'Elige una categoría'),
  venue_name: z.string().max(80).optional(),
  max_members: z.number().min(2).max(12),
  duration: z.enum(['1h', '3h', 'today'] as const),
  meeting_point: z.string().max(120).optional(),
})

type FormData = z.infer<typeof schema>

interface NewPinFormProps {
  onClose: () => void
}

export function NewPinForm({ onClose }: NewPinFormProps) {
  const { newPinCoords, userLocation } = useMapStore()
  const activeCityKey = useCityStore((s) => s.activeCityKey)
  const createPin = useCreatePin()
  const router = useRouter()
  const [submitError, setSubmitError] = useState('')
  const [consented, setConsented] = useState(false)
  const { categories } = useCategories('pin')

  const coords = newPinCoords ?? userLocation ?? MEDELLIN_CENTER

  const { register, handleSubmit, watch, setValue, formState: { errors } } = useForm<FormData>({
    resolver: zodResolver(schema),
    defaultValues: {
      category: 'social',
      max_members: 6,
      duration: '3h',
    },
  })

  const selectedCategory = watch('category')

  const onSubmit = async (data: FormData) => {
    setSubmitError('')
    if (!consented) {
      setSubmitError('Debes aceptar que el plan es bajo tu responsabilidad')
      return
    }
    try {
      const pin = await createPin.mutateAsync({
        ...data,
        lat: coords[1],
        lng: coords[0],
        city: activeCityKey,
        consented,
      })
      onClose()
      router.push(`/pin/${pin.id}`)
    } catch (e) {
      setSubmitError(e instanceof Error ? e.message : 'Error al crear el outloop. Intenta de nuevo.')
    }
  }

  return (
    <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-end sm:items-center justify-center p-4">
      <div className="bg-ink-900 rounded-3xl w-full max-w-md max-h-[92vh] overflow-y-auto animate-slide-up">

        {/* Header */}
        <div className="flex items-center justify-between p-5 border-b border-ink-700 sticky top-0 bg-ink-900 rounded-t-3xl z-10">
          <div>
            <h2 className="text-lg font-semibold text-mist-050">Crear outloop</h2>
            <p className="text-xs text-mist-500 mt-0.5 flex items-center gap-1">
              <MapPin className="w-3 h-3" />
              {newPinCoords ? 'En el punto que seleccionaste' : 'En tu ubicación actual'}
            </p>
          </div>
          <button onClick={onClose} aria-label="Cerrar" className="p-1.5 rounded-xl hover:bg-ink-800 transition-colors">
            <X className="w-5 h-5 text-mist-500" />
          </button>
        </div>

        <form onSubmit={handleSubmit(onSubmit)} className="p-5 space-y-5">

          {/* Category */}
          <div>
            <label className="block text-sm font-medium text-mist-300 mb-2">
              ¿De qué va el outloop?
            </label>
            <div className="grid grid-cols-3 gap-2">
              {categories.map((meta) => (
                <button
                  key={meta.key}
                  type="button"
                  onClick={() => setValue('category', meta.key)}
                  className={cn(
                    'flex flex-col items-center gap-1 p-2.5 rounded-xl border-2 text-xs font-medium transition-all',
                    selectedCategory === meta.key
                      ? 'border-transparent'
                      : 'border-ink-700 bg-ink-950 text-mist-500 hover:border-mist-500'
                  )}
                  style={selectedCategory === meta.key
                    ? { backgroundColor: `color-mix(in srgb, ${meta.color} 18%, transparent)`, borderColor: meta.color, color: meta.color }
                    : {}}
                >
                  <span className="text-xl">{meta.emoji}</span>
                  <span className="leading-tight text-center">{meta.label}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Title */}
          <div>
            <label className="block text-sm font-medium text-mist-300 mb-1.5">
              Título <span className="text-live-500">*</span>
            </label>
            <input
              {...register('title')}
              placeholder="ej. Café y charla sobre startups"
              className="w-full px-3.5 py-2.5 rounded-xl border border-ink-700 bg-ink-800 text-mist-050 placeholder:text-mist-500 text-sm focus:outline-none focus:ring-2 focus:ring-accent-500"
            />
            {errors.title && <p className="text-xs text-live-500 mt-1">{errors.title.message}</p>}
          </div>

          {/* Description */}
          <div>
            <label className="block text-sm font-medium text-mist-300 mb-1.5">
              Descripción <span className="text-mist-500 font-normal">(opcional)</span>
            </label>
            <textarea
              {...register('description')}
              placeholder="¿De qué se va a tratar? ¿Qué esperas del grupo?"
              rows={2}
              className="w-full px-3.5 py-2.5 rounded-xl border border-ink-700 bg-ink-800 text-mist-050 placeholder:text-mist-500 text-sm focus:outline-none focus:ring-2 focus:ring-accent-500 resize-none"
            />
          </div>

          {/* Venue */}
          <div>
            <label className="block text-sm font-medium text-mist-300 mb-1.5">
              Lugar <span className="text-mist-500 font-normal">(opcional)</span>
            </label>
            <input
              {...register('venue_name')}
              placeholder="ej. Pergamino Laureles, Parque El Poblado..."
              className="w-full px-3.5 py-2.5 rounded-xl border border-ink-700 bg-ink-800 text-mist-050 placeholder:text-mist-500 text-sm focus:outline-none focus:ring-2 focus:ring-accent-500"
            />
          </div>

          {/* Max members + Duration */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium text-mist-300 mb-1.5">Máx. personas</label>
              <select
                {...register('max_members', { valueAsNumber: true })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-ink-700 text-sm focus:outline-none focus:ring-2 focus:ring-accent-500 bg-ink-900"
              >
                {[2, 3, 4, 5, 6, 8, 10, 12].map(n => (
                  <option key={n} value={n}>{n} personas</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-mist-300 mb-1.5">Duración</label>
              <select
                {...register('duration')}
                className="w-full px-3.5 py-2.5 rounded-xl border border-ink-700 text-sm focus:outline-none focus:ring-2 focus:ring-accent-500 bg-ink-900"
              >
                {DURATION_OPTIONS.map(opt => (
                  <option key={opt.value} value={opt.value}>{opt.label}</option>
                ))}
              </select>
            </div>
          </div>

          {/* Meeting point */}
          <div>
            <label className="block text-sm font-medium text-mist-300 mb-1.5">
              Punto de encuentro <span className="text-mist-500 font-normal">(opcional)</span>
            </label>
            <input
              {...register('meeting_point')}
              placeholder="ej. Mesa del fondo, entrada principal..."
              className="w-full px-3.5 py-2.5 rounded-xl border border-ink-700 bg-ink-800 text-mist-050 placeholder:text-mist-500 text-sm focus:outline-none focus:ring-2 focus:ring-accent-500"
            />
          </div>

          {submitError && (
            <div className="bg-live-500/10 border border-live-500/30 rounded-xl px-4 py-3">
              <p className="text-xs text-live-500">{submitError}</p>
            </div>
          )}

          <LiabilityConsent checked={consented} onChange={setConsented} />

          <Button type="submit" size="lg" variant="accent" loading={createPin.isPending} disabled={!consented} className="w-full">
            {createPin.isPending ? 'Creando outloop...' : '📍 Publicar outloop'}
          </Button>
        </form>
      </div>
    </div>
  )
}
