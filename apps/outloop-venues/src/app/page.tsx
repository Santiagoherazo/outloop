'use client'

import { useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { useForm } from 'react-hook-form'
import { Building2, MapPin, Clock, Percent, CheckCircle2, ChevronDown } from 'lucide-react'
import { Button, Input } from '@outloop/ui'
import { createClient } from '@/shared/supabase/client'
import { SupabaseVenueRepository } from '@/modules/venues/infrastructure/SupabaseVenueRepository'
import { RegisterVenue, type RegisterVenueInput } from '@/modules/venues/application'
import { ValidationError } from '@outloop/domain'

const CATEGORIES = [
  { value: 'cafe', label: '☕ Café', desc: 'Cafeterías y coffee shops' },
  { value: 'restaurant', label: '🍽️ Restaurante', desc: 'Restaurantes y comida' },
  { value: 'bar', label: '🍺 Bar', desc: 'Bares y coctelerías' },
  { value: 'coworking', label: '💻 Coworking', desc: 'Espacios de trabajo' },
  { value: 'arte', label: '🎨 Arte & Cultura', desc: 'Galerías, museos, talleres' },
  { value: 'deporte', label: '⚽ Deporte', desc: 'Gimnasios, canchas, centros deportivos' },
]

const BENEFITS = [
  { icon: '📍', title: 'Visibilidad en el mapa', desc: 'Tu negocio aparece en el mapa de Outloop con badge destacado' },
  { icon: '👥', title: 'Comunidad activa', desc: 'Más de 1.000 usuarios activos mensuales en Medellín' },
  { icon: '🎯', title: 'Clientes cualificados', desc: 'Personas que buscan experiencias auténticas, no turismo masivo' },
  { icon: '📊', title: 'Métricas en tiempo real', desc: 'Ve cuántos outloops se realizan en tu establecimiento' },
]

export default function VenuesLandingPage() {
  const [submitted, setSubmitted] = useState(false)
  const [apiError, setApiError] = useState('')

  const { register, handleSubmit, watch, formState: { errors } } = useForm<
    Omit<RegisterVenueInput, 'lat' | 'lng'> & { lat: string; lng: string }
  >()

  const mutation = useMutation({
    mutationFn: async (data: RegisterVenueInput) => {
      const supabase = createClient()
      const repo = new SupabaseVenueRepository(supabase)
      const useCase = new RegisterVenue(repo)
      return useCase.execute(data)
    },
    onSuccess: () => setSubmitted(true),
    onError: (err) => {
      if (err instanceof ValidationError) {
        setApiError(err.message)
      } else {
        setApiError('Error al registrar. Intenta de nuevo.')
      }
    },
  })

  if (submitted) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6">
        <div className="text-center max-w-sm">
          <CheckCircle2 className="w-16 h-16 text-teal-500 mx-auto mb-4" />
          <h1 className="text-2xl font-bold text-zinc-900">¡Solicitud enviada!</h1>
          <p className="text-zinc-500 text-sm mt-2 mb-6">
            Revisaremos tu solicitud en las próximas 48 horas y te contactaremos por correo.
          </p>
          <div className="bg-teal-50 rounded-2xl p-4 text-left space-y-2">
            <p className="text-xs font-semibold text-teal-700">¿Qué sigue?</p>
            <p className="text-xs text-teal-600">1. Revisamos tu establecimiento</p>
            <p className="text-xs text-teal-600">2. Activamos tu perfil en el mapa</p>
            <p className="text-xs text-teal-600">3. Empiezas a recibir visitas de la comunidad</p>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen">
      {/* Hero */}
      <section className="bg-gradient-to-br from-teal-600 to-teal-800 text-white px-6 py-16">
        <div className="max-w-2xl mx-auto text-center">
          <div className="text-5xl mb-4">📍</div>
          <h1 className="text-3xl font-bold mb-3">Tu negocio en el corazón de Outloop</h1>
          <p className="text-teal-100 text-base">
            Conecta tu establecimiento con la comunidad de personas que buscan experiencias
            auténticas en Medellín. Locals y viajeros en un solo lugar.
          </p>
          <a
            href="#registro"
            className="inline-flex items-center gap-2 mt-6 bg-white text-teal-700 font-semibold px-6 py-3 rounded-2xl hover:bg-teal-50 transition-colors"
          >
            Registrar mi negocio <ChevronDown className="w-4 h-4" />
          </a>
        </div>
      </section>

      {/* Benefits */}
      <section className="px-6 py-12 max-w-3xl mx-auto">
        <h2 className="text-xl font-bold text-zinc-900 text-center mb-8">¿Por qué unirte a Outloop?</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {BENEFITS.map(({ icon, title, desc }) => (
            <div key={title} className="bg-white rounded-2xl p-5 border border-zinc-100">
              <div className="text-3xl mb-2">{icon}</div>
              <h3 className="text-sm font-semibold text-zinc-800">{title}</h3>
              <p className="text-xs text-zinc-500 mt-1">{desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Registration form */}
      <section id="registro" className="px-6 py-12 bg-white">
        <div className="max-w-lg mx-auto">
          <div className="text-center mb-8">
            <h2 className="text-xl font-bold text-zinc-900">Registra tu establecimiento</h2>
            <p className="text-sm text-zinc-500 mt-1">Gratis — sin comisiones por visitas</p>
          </div>

          <form
            onSubmit={handleSubmit((data) => {
              setApiError('')
              mutation.mutate({
                ...data,
                lat: parseFloat(data.lat as unknown as string),
                lng: parseFloat(data.lng as unknown as string),
                discountPct: Number(data.discountPct),
              })
            })}
            className="space-y-5"
          >
            <Input
              label="Nombre del establecimiento"
              placeholder="ej. Pergamino Café"
              error={errors.name?.message}
              leftIcon={<Building2 className="w-4 h-4" />}
              {...register('name', { required: 'El nombre es obligatorio' })}
            />

            <div>
              <label className="block text-sm font-medium text-zinc-700 mb-1.5">Categoría</label>
              <div className="grid grid-cols-2 gap-2">
                {CATEGORIES.map(({ value, label }) => (
                  <label
                    key={value}
                    className="flex items-center gap-2 p-3 rounded-xl border border-zinc-200 cursor-pointer hover:border-teal-400 has-[:checked]:border-teal-500 has-[:checked]:bg-teal-50 transition-colors"
                  >
                    <input type="radio" value={value} className="sr-only" {...register('category', { required: true })} />
                    <span className="text-sm font-medium text-zinc-700">{label}</span>
                  </label>
                ))}
              </div>
            </div>

            <Input
              label="Dirección"
              placeholder="Cra. 37 #10A-35, El Poblado"
              error={errors.address?.message}
              leftIcon={<MapPin className="w-4 h-4" />}
              {...register('address', { required: 'La dirección es obligatoria' })}
            />

            <Input
              label="Barrio / Zona"
              placeholder="El Poblado, Laureles, Envigado..."
              {...register('neighborhood')}
            />

            <div className="grid grid-cols-2 gap-3">
              <Input
                label="Latitud"
                type="number"
                step="any"
                placeholder="6.2088"
                {...register('lat', { required: true })}
              />
              <Input
                label="Longitud"
                type="number"
                step="any"
                placeholder="-75.5676"
                {...register('lng', { required: true })}
              />
            </div>
            <p className="text-xs text-zinc-400 -mt-3">
              Busca tu ubicación en Google Maps y copia las coordenadas
            </p>

            <Input
              label="Horarios de atención"
              placeholder="Lun–Vie 8am–8pm, Sáb–Dom 9am–6pm"
              leftIcon={<Clock className="w-4 h-4" />}
              {...register('hours', { required: 'Los horarios son obligatorios' })}
            />

            <Input
              label="Descuento para la comunidad Outloop (%)"
              type="number"
              min={0}
              max={50}
              placeholder="10"
              leftIcon={<Percent className="w-4 h-4" />}
              hint="Mínimo recomendado: 10% para aparecer destacado"
              {...register('discountPct', { min: 0, max: 100 })}
            />

            <div>
              <label className="block text-sm font-medium text-zinc-700 mb-1.5">
                Descripción breve
              </label>
              <textarea
                rows={3}
                placeholder="¿Qué hace especial a tu establecimiento?"
                className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-200 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500 resize-none"
                {...register('description')}
              />
            </div>

            {apiError && <p className="text-xs text-red-500">{apiError}</p>}

            <Button
              type="submit"
              loading={mutation.isPending}
              size="lg"
              fullWidth
              className="mt-2"
            >
              Enviar solicitud de registro
            </Button>

            <p className="text-xs text-zinc-400 text-center">
              Al enviar aceptas los{' '}
              <a href="#" className="underline">términos y condiciones</a> de Outloop para negocios.
            </p>
          </form>
        </div>
      </section>
    </div>
  )
}
