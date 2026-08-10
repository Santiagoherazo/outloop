'use client'

import { useState } from 'react'
import { Coffee, UtensilsCrossed, Martini, Laptop, Palette, Dumbbell } from 'lucide-react'
import { Button, Input, Spinner } from '@outloop/ui'
import { useCurrentUser } from '@/lib/hooks/useAuth'
import { useMyVenue, useUpdateVenueProfile } from '@/lib/hooks/useDashboard'
import { QueryError } from '@/shared/components/QueryError'
import type { MyVenue } from '@/modules/dashboard/domain'

const CATEGORIES = [
  { value: 'cafe', label: 'Café', icon: Coffee },
  { value: 'restaurant', label: 'Restaurante', icon: UtensilsCrossed },
  { value: 'bar', label: 'Bar', icon: Martini },
  { value: 'coworking', label: 'Coworking', icon: Laptop },
  { value: 'arte', label: 'Arte & Cultura', icon: Palette },
  { value: 'deporte', label: 'Deporte', icon: Dumbbell },
]

export default function ProfilePage() {
  const { userId } = useCurrentUser()
  const { data: venue, isLoading, isError, refetch } = useMyVenue(userId)

  if (isLoading) return <div className="flex justify-center py-16"><Spinner size="lg" /></div>
  if (isError) return <QueryError what="tu perfil" onRetry={refetch} />
  if (!venue) return null

  return <ProfileForm key={venue.id} venue={venue} />
}

function ProfileForm({ venue }: { venue: MyVenue }) {
  const update = useUpdateVenueProfile()
  const [name, setName] = useState(venue.name)
  const [category, setCategory] = useState(venue.category)
  const [address, setAddress] = useState(venue.address ?? '')
  const [neighborhood, setNeighborhood] = useState(venue.neighborhood ?? '')
  const [email, setEmail] = useState(venue.email ?? '')
  const [phone, setPhone] = useState(venue.phone ?? '')
  const [discountPct, setDiscountPct] = useState(String(venue.discountPct))
  const [hours, setHours] = useState(venue.hours ?? '')
  const [description, setDescription] = useState(venue.description ?? '')
  const [saved, setSaved] = useState(false)

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault()
    setSaved(false)
    update.mutate({
      venueId: venue.id,
      updates: {
        name, category, address, neighborhood, email, phone,
        discountPct: Number(discountPct) || 0,
        hours, description,
      },
    }, { onSuccess: () => setSaved(true) })
  }

  return (
    <form onSubmit={handleSave} className="space-y-6 max-w-lg">
      <div>
        <h1 className="text-xl font-semibold text-mist-050">Perfil del negocio</h1>
        <p className="text-sm text-mist-500 mt-0.5">Así te ven los usuarios de Outloop en el mapa.</p>
      </div>

      {!venue.active && (
        <p className="text-xs text-brand-400 bg-brand-500/10 rounded-xl px-3 py-2">
          Pendiente de aprobación — podés seguir editando mientras tanto.
        </p>
      )}

      <Input label="Nombre del establecimiento" value={name} onChange={e => setName(e.target.value)} required />

      <div>
        <label className="block text-sm font-medium text-mist-300 mb-1.5">Categoría</label>
        <div className="grid grid-cols-2 gap-2">
          {CATEGORIES.map(({ value, label, icon: Icon }) => (
            <button
              type="button"
              key={value}
              onClick={() => setCategory(value)}
              className={`flex items-center gap-2 p-3 rounded-xl border transition-colors text-left ${
                category === value ? 'border-brand-500 bg-brand-500/10' : 'border-ink-700 hover:border-mist-500'
              }`}
            >
              <Icon className={`w-4 h-4 shrink-0 ${category === value ? 'text-brand-400' : 'text-mist-500'}`} />
              <span className="text-sm font-medium text-mist-300">{label}</span>
            </button>
          ))}
        </div>
      </div>

      <Input label="Dirección" value={address} onChange={e => setAddress(e.target.value)} />
      <Input label="Barrio / Zona" value={neighborhood} onChange={e => setNeighborhood(e.target.value)} />

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <Input label="Correo de contacto" type="email" value={email} onChange={e => setEmail(e.target.value)} />
        <Input label="Teléfono" value={phone} onChange={e => setPhone(e.target.value)} />
      </div>

      <Input label="Horarios" value={hours} onChange={e => setHours(e.target.value)} />
      <Input
        label="Descuento para la comunidad Outloop (%)"
        type="number" min={0} max={100}
        value={discountPct} onChange={e => setDiscountPct(e.target.value)}
      />

      <div>
        <label className="block text-sm font-medium text-mist-300 mb-1.5">Descripción</label>
        <textarea
          rows={4}
          value={description}
          onChange={e => setDescription(e.target.value)}
          className="w-full px-3.5 py-2.5 rounded-xl border border-ink-700 bg-ink-800 text-mist-050 placeholder:text-mist-500 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500 resize-none"
        />
      </div>

      {update.isError && <p className="text-sm text-live-500">{(update.error as Error).message}</p>}
      {saved && <p className="text-sm text-brand-400">Cambios guardados.</p>}

      <Button type="submit" loading={update.isPending} size="lg">Guardar cambios</Button>
    </form>
  )
}
