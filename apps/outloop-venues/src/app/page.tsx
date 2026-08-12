'use client'

import { useRouter } from 'next/navigation'
import { useState } from 'react'
import Link from 'next/link'
import { useMutation } from '@tanstack/react-query'
import { useForm } from 'react-hook-form'
import {
  Building2, MapPin, Clock, Percent, CheckCircle2, ChevronDown,
  Coffee, UtensilsCrossed, Martini, Laptop, Palette, Dumbbell,
  Radar, Users, Target, BarChart3,
} from 'lucide-react'
import { Button, Input } from '@outloop/ui'
import { createClient } from '@/shared/supabase/client'
import { SupabaseVenueRepository } from '@/modules/venues/infrastructure/SupabaseVenueRepository'
import { RegisterVenue, type RegisterVenueInput } from '@/modules/venues/application'
import { SupabaseDashboardRepository } from '@/modules/dashboard/infrastructure/SupabaseDashboardRepository'
import { ValidationError } from '@outloop/domain'

const CATEGORIES = [
  { value: 'cafe', label: 'Café', icon: Coffee },
  { value: 'restaurant', label: 'Restaurante', icon: UtensilsCrossed },
  { value: 'bar', label: 'Bar', icon: Martini },
  { value: 'coworking', label: 'Coworking', icon: Laptop },
  { value: 'arte', label: 'Arte & Cultura', icon: Palette },
  { value: 'deporte', label: 'Deporte', icon: Dumbbell },
]

const BENEFITS = [
  { icon: Radar, title: 'Visibilidad en el mapa', desc: 'Tu negocio aparece en el mapa de Outloop con badge destacado' },
  { icon: Users, title: 'Comunidad activa', desc: 'Más de 1.000 usuarios activos mensuales en Medellín' },
  { icon: Target, title: 'Clientes cualificados', desc: 'Personas que buscan experiencias auténticas, no turismo masivo' },
  { icon: BarChart3, title: 'Métricas en tiempo real', desc: 'Ve cuántos outloops se realizan en tu establecimiento' },
]

function BrandMark({ size = 40 }: { size?: number }) {
  return (
    <div
      className="rounded-full p-[2px] shrink-0"
      style={{ width: size, height: size, background: 'conic-gradient(var(--color-glow-end), var(--color-glow-start), var(--color-glow-end))' }}
    >
      <div className="w-full h-full rounded-full bg-ink-950 flex items-center justify-center font-bold text-brand-400" style={{ fontSize: size * 0.4 }}>
        O
      </div>
    </div>
  )
}

export default function VenuesLandingPage() {
  const [submitted, setSubmitted] = useState(false)
  const [apiError, setApiError] = useState('')
  const router = useRouter()

  const { register, handleSubmit, watch, formState: { errors } } = useForm<
    Omit<RegisterVenueInput, 'lat' | 'lng'> & { lat: string; lng: string; password: string }
  >()

  const selectedCategory = watch('category')

  const mutation = useMutation({
    mutationFn: async (formData: RegisterVenueInput & { password: string }) => {
      const { password, ...data } = formData
      const supabase = createClient()

      // Orden importa: primero la cuenta (para tener auth.uid()), recién
      // después el venue (RLS permite insertar en estado pendiente a
      // cualquiera, autenticado o no — ver setup.sql), y al final la
      // membresía que la vuelve 'owner' desde el día uno.
      const { data: authData, error: authError } = await supabase.auth.signUp({ email: data.email, password })
      if (authError) throw new Error(authError.message.includes('already registered') ? 'Ya existe una cuenta con ese correo.' : authError.message)
      if (!authData.user) throw new Error('No se pudo crear la cuenta. Intenta de nuevo.')

      const venueRepo = new SupabaseVenueRepository(supabase)
      const venue = await new RegisterVenue(venueRepo).execute(data)

      const dashboardRepo = new SupabaseDashboardRepository(supabase)
      await dashboardRepo.claimAsOwner(venue.id, authData.user.id, data.email)

      return venue
    },
    onSuccess: () => setSubmitted(true),
    onError: (err) => {
      if (err instanceof ValidationError) {
        setApiError(err.message)
      } else if (err instanceof Error) {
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
          <CheckCircle2 className="w-16 h-16 text-brand-400 mx-auto mb-4" />
          <h1 className="text-2xl font-semibold text-mist-050 tracking-tight">¡Solicitud enviada!</h1>
          <p className="text-mist-500 text-sm mt-2 mb-6">
            Revisaremos tu solicitud en las próximas 48 horas y te contactaremos por correo.
          </p>
          <div className="bg-ink-900 border border-ink-800 rounded-2xl p-4 text-left space-y-2.5">
            {['Revisamos tu establecimiento', 'Activamos tu perfil en el mapa', 'Empiezas a recibir visitas de la comunidad'].map((step, i) => (
              <div key={step} className="flex items-center gap-2.5">
                <span className="w-5 h-5 rounded-full bg-brand-500/15 text-brand-400 text-[10px] font-semibold flex items-center justify-center shrink-0">{i + 1}</span>
                <p className="text-xs text-mist-300">{step}</p>
              </div>
            ))}
          </div>
          <Button onClick={() => router.push('/dashboard')} size="lg" fullWidth className="mt-6">
            Ir a mi dashboard
          </Button>
          <p className="text-xs text-mist-500 mt-3">
            Ya podés editar tu perfil, cargar promociones y ver estadísticas mientras esperas la aprobación.
          </p>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen">
      {/* Header — antes no existía ninguno */}
      <header className="flex items-center gap-2.5 px-6 py-4 max-w-5xl mx-auto">
        <BrandMark size={32} />
        <div>
          <p className="text-sm font-semibold text-mist-050 tracking-tight leading-none">Outloop</p>
          <p className="text-[10px] text-mist-500 uppercase tracking-widest leading-none mt-0.5">Para negocios</p>
        </div>
      </header>

      {/* Hero */}
      <section className="px-6 pb-16 pt-6">
        <div className="max-w-2xl mx-auto text-center">
          <BrandMark size={56} />
          <h1 className="text-3xl font-semibold text-mist-050 tracking-tight mt-5 mb-3">
            Tu negocio en el corazón de Outloop
          </h1>
          <p className="text-mist-500 text-base leading-relaxed">
            Conecta tu establecimiento con la comunidad de personas que buscan experiencias
            auténticas en Medellín. Locals y viajeros en un solo lugar.
          </p>
          <a
            href="#registro"
            className="inline-flex items-center gap-2 mt-6 bg-brand-500 text-white font-medium px-6 py-3 rounded-2xl hover:bg-brand-600 transition-colors"
          >
            Registrar mi negocio <ChevronDown className="w-4 h-4" />
          </a>
        </div>
      </section>

      {/* Benefits */}
      <section className="px-6 py-12 max-w-3xl mx-auto">
        <h2 className="text-xl font-semibold text-mist-050 text-center tracking-tight mb-8">¿Por qué unirte a Outloop?</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {BENEFITS.map(({ icon: Icon, title, desc }) => (
            <div key={title} className="bg-ink-900 rounded-2xl p-5 border border-ink-800">
              <span className="w-10 h-10 rounded-full bg-brand-500/15 text-brand-400 flex items-center justify-center mb-3">
                <Icon className="w-5 h-5" />
              </span>
              <h3 className="text-sm font-semibold text-mist-050">{title}</h3>
              <p className="text-xs text-mist-500 mt-1 leading-relaxed">{desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Registration form */}
      <section id="registro" className="px-6 py-12">
        <div className="max-w-lg mx-auto bg-ink-900 border border-ink-800 rounded-3xl p-6 sm:p-8">
          <div className="text-center mb-8">
            <h2 className="text-xl font-semibold text-mist-050 tracking-tight">Registra tu establecimiento</h2>
            <p className="text-sm text-mist-500 mt-1">Gratis — sin comisiones por visitas</p>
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
              <label className="block text-sm font-medium text-mist-300 mb-1.5">Categoría</label>
              <div className="grid grid-cols-2 gap-2">
                {CATEGORIES.map(({ value, label, icon: Icon }) => (
                  <label
                    key={value}
                    className={`flex items-center gap-2 p-3 rounded-xl border cursor-pointer transition-colors ${
                      selectedCategory === value
                        ? 'border-brand-500 bg-brand-500/10'
                        : 'border-ink-700 hover:border-mist-500'
                    }`}
                  >
                    <input type="radio" value={value} className="sr-only" {...register('category', { required: true })} />
                    <Icon className={`w-4 h-4 shrink-0 ${selectedCategory === value ? 'text-brand-400' : 'text-mist-500'}`} />
                    <span className="text-sm font-medium text-mist-300">{label}</span>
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
            <p className="text-xs text-mist-500 -mt-3">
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
              <label className="block text-sm font-medium text-mist-300 mb-1.5">
                Descripción breve
              </label>
              <textarea
                rows={3}
                placeholder="¿Qué hace especial a tu establecimiento?"
                className="w-full px-3.5 py-2.5 rounded-xl border border-ink-700 bg-ink-800 text-mist-050 placeholder:text-mist-500 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500 resize-none"
                {...register('description')}
              />
            </div>

            <div className="pt-2 border-t border-ink-800">
              <p className="text-sm font-medium text-mist-050 mb-3">Tu cuenta</p>
              <p className="text-xs text-mist-500 mb-3">
                Con esto vas a poder entrar al dashboard para editar tu negocio, cargar promociones
                y ver estadísticas — incluso mientras esperas la aprobación.
              </p>
              <div className="space-y-4">
                <Input
                  label="Tu correo"
                  type="email"
                  placeholder="tu@negocio.com"
                  error={errors.email?.message}
                  {...register('email', { required: 'El correo es obligatorio' })}
                />
                <Input
                  label="Teléfono (opcional)"
                  placeholder="+57 300 000 0000"
                  {...register('phone')}
                />
                <Input
                  label="Contraseña"
                  type="password"
                  placeholder="Mínimo 8 caracteres"
                  error={errors.password?.message}
                  {...register('password', {
                    required: 'La contraseña es obligatoria',
                    minLength: { value: 8, message: 'Mínimo 8 caracteres' },
                  })}
                />
              </div>
            </div>

            {apiError && <p className="text-xs text-live-500">{apiError}</p>}

            <Button
              type="submit"
              loading={mutation.isPending}
              size="lg"
              fullWidth
              className="mt-2"
            >
              Enviar solicitud de registro
            </Button>

            <p className="text-xs text-mist-500 text-center">
              Al enviar aceptas los{' '}
              <Link href="/terminos" target="_blank" className="underline">términos y condiciones</Link> de Outloop para negocios.
            </p>
          </form>
        </div>
      </section>
    </div>
  )
}
