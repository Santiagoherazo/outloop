'use client'

import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { Ticket, Plus, ToggleLeft, ToggleRight, Trash2, Users, MapPin } from 'lucide-react'
import { Badge, Button, Spinner, EmptyState, Modal, Input, cn } from '@outloop/ui'
import { createClient } from '@/shared/supabase/client'
import { SupabaseExperienceRepository, SupabaseExperienceBookingRepository } from '@/modules/experiences/infrastructure/SupabaseExperienceRepository'
import {
  ListExperiences, CreateExperience, ToggleExperienceActive, DeleteExperience, ListExperienceBookings,
} from '@/modules/experiences/application'
import type { Experience, ExperienceFormat } from '@outloop/domain'

function useDeps() {
  const supabase = createClient()
  const expRepo = new SupabaseExperienceRepository(supabase)
  const bookingRepo = new SupabaseExperienceBookingRepository(supabase)
  return {
    listExperiences: new ListExperiences(expRepo),
    createExperience: new CreateExperience(expRepo),
    toggleActive: new ToggleExperienceActive(expRepo),
    deleteExperience: new DeleteExperience(expRepo),
    listBookings: new ListExperienceBookings(bookingRepo),
  }
}

const money = (cents: number) => cents === 0 ? 'Gratis' : new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 }).format(cents / 100)

const formatLabel: Record<ExperienceFormat, string> = { individual: 'Solo individual', group: 'Solo grupal', both: 'Individual y grupal' }

const emptyForm = {
  title: '', description: '', format: 'both' as ExperienceFormat,
  priceIndividualCents: '0', priceGroupCents: '', groupMinSize: '4',
  capacity: '20', startsAt: '',
}

export default function ExperiencesPage() {
  const deps = useDeps()
  const qc = useQueryClient()
  const [tab, setTab] = useState<'experiences' | 'bookings'>('experiences')
  const [createModal, setCreateModal] = useState(false)
  const [form, setForm] = useState(emptyForm)
  const [error, setError] = useState('')
  const [deleteModal, setDeleteModal] = useState<Experience | null>(null)

  const { data: experiences, isLoading } = useQuery({
    queryKey: ['admin', 'experiences'],
    queryFn: () => deps.listExperiences.execute(),
  })

  const { data: bookings, isLoading: bookingsLoading } = useQuery({
    queryKey: ['admin', 'experience-bookings'],
    queryFn: () => deps.listBookings.execute(),
    enabled: tab === 'bookings',
  })

  const invalidate = () => qc.invalidateQueries({ queryKey: ['admin', 'experiences'] })

  const createMut = useMutation({
    mutationFn: () => deps.createExperience.execute({
      title: form.title,
      description: form.description || null,
      format: form.format,
      priceIndividualCents: Number(form.priceIndividualCents) || 0,
      priceGroupCents: form.priceGroupCents.trim() === '' ? null : Number(form.priceGroupCents),
      groupMinSize: Number(form.groupMinSize) || 2,
      capacity: Number(form.capacity) || 0,
      startsAt: form.startsAt ? new Date(form.startsAt).toISOString() : '',
    }),
    onSuccess: () => { invalidate(); setCreateModal(false); setForm(emptyForm) },
    onError: (e: Error) => setError(e.message),
  })

  const toggleMut = useMutation({
    mutationFn: ({ id, active }: { id: string; active: boolean }) => deps.toggleActive.execute(id, active),
    onSuccess: invalidate,
  })

  const deleteMut = useMutation({
    mutationFn: (id: string) => deps.deleteExperience.execute(id),
    onSuccess: () => { invalidate(); setDeleteModal(null) },
  })

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-2xl font-bold text-mist-050 flex items-center gap-2">
            <Ticket className="w-6 h-6 text-brand-400" /> Experiences
          </h1>
          <p className="text-sm text-mist-500 mt-0.5 max-w-2xl">
            Eventos con formato fijo diseñados por Outloop en puntos seguros — se venden por cupo, individual
            o grupal, no como suscripción. El gasto del evento en sí (consumos) lo paga cada quien directo en el sitio.
          </p>
        </div>
        {tab === 'experiences' && (
          <Button onClick={() => { setForm(emptyForm); setError(''); setCreateModal(true) }}>
            <Plus className="w-4 h-4" /> Nueva Experience
          </Button>
        )}
      </div>

      <div className="inline-flex rounded-xl bg-ink-800 p-1">
        <button onClick={() => setTab('experiences')} className={cn('px-4 py-1.5 rounded-lg text-sm font-medium', tab === 'experiences' ? 'bg-brand-500 text-white' : 'text-mist-500')}>Experiences</button>
        <button onClick={() => setTab('bookings')} className={cn('px-4 py-1.5 rounded-lg text-sm font-medium', tab === 'bookings' ? 'bg-brand-500 text-white' : 'text-mist-500')}>Reservas</button>
      </div>

      {tab === 'experiences' ? (
        isLoading ? (
          <div className="py-20"><Spinner /></div>
        ) : !experiences?.length ? (
          <EmptyState icon="🎟️" title="Sin Experiences" description="Crea la primera Experience piloto para empezar a vender cupos" />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {experiences.map((exp) => (
              <div key={exp.id} className="bg-ink-900 rounded-2xl border border-ink-800 p-5 flex flex-col gap-3">
                <div className="flex items-start justify-between">
                  <div>
                    <p className="text-sm font-semibold text-mist-050">{exp.title}</p>
                    {exp.venueName && (
                      <p className="text-xs text-mist-500 flex items-center gap-1 mt-0.5"><MapPin className="w-3 h-3" /> {exp.venueName}</p>
                    )}
                  </div>
                  <button onClick={() => toggleMut.mutate({ id: exp.id, active: !exp.active })} aria-label={exp.active ? 'Desactivar' : 'Activar'}>
                    {exp.active ? <ToggleRight className="w-8 h-8 text-brand-400" /> : <ToggleLeft className="w-8 h-8 text-mist-300" />}
                  </button>
                </div>

                <p className="text-xs text-mist-500">{formatLabel[exp.format]}</p>
                <div className="flex items-center gap-3 text-sm text-mist-300">
                  <span>{money(exp.priceIndividualCents)} / persona</span>
                  {exp.priceGroupCents != null && <span>· {money(exp.priceGroupCents)} / grupo</span>}
                </div>
                <div className="flex items-center gap-1.5 text-xs text-mist-500">
                  <Users className="w-3.5 h-3.5" /> {exp.bookedCount}/{exp.capacity} cupos ocupados
                </div>
                <p className="text-xs text-mist-500">{new Date(exp.startsAt).toLocaleString('es-CO')}</p>

                <div className="flex items-center justify-between pt-2 border-t border-ink-800 mt-auto">
                  <Badge variant={exp.active ? 'success' : 'default'}>{exp.active ? 'Activa' : 'Retirada'}</Badge>
                  <button onClick={() => setDeleteModal(exp)} className="p-1.5 rounded-lg text-mist-500 hover:text-live-500 hover:bg-ink-800">
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )
      ) : (
        bookingsLoading ? (
          <div className="py-20"><Spinner /></div>
        ) : !bookings?.length ? (
          <EmptyState icon="🧾" title="Sin reservas" description="Todavía no se ha vendido ningún cupo" />
        ) : (
          <div className="bg-ink-900 rounded-2xl border border-ink-800 overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-mist-500 border-b border-ink-800">
                  <th className="px-4 py-3 font-medium">Experience</th>
                  <th className="px-4 py-3 font-medium">Comprador</th>
                  <th className="px-4 py-3 font-medium">Tipo</th>
                  <th className="px-4 py-3 font-medium">Monto</th>
                  <th className="px-4 py-3 font-medium">Estado</th>
                </tr>
              </thead>
              <tbody>
                {bookings.map((b) => (
                  <tr key={b.id} className="border-b border-ink-800/60 last:border-0">
                    <td className="px-4 py-3 text-mist-050">{b.experienceTitle ?? b.experienceId}</td>
                    <td className="px-4 py-3 text-mist-300">{b.userName ?? b.userId}</td>
                    <td className="px-4 py-3 text-mist-300">{b.bookingType === 'group' ? `Grupal (${b.partySize})` : 'Individual'}</td>
                    <td className="px-4 py-3 text-mist-300">{money(b.amountCents)}</td>
                    <td className="px-4 py-3"><Badge variant={b.status === 'confirmed' ? 'success' : b.status === 'canceled' || b.status === 'refunded' ? 'danger' : 'default'}>{b.status}</Badge></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      )}

      <Modal open={createModal} onClose={() => setCreateModal(false)} title="Nueva Experience">
        <div className="space-y-3">
          <Input label="Título" value={form.title} onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))} />
          <Input label="Descripción" value={form.description} onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))} />
          <div className="space-y-1.5">
            <label className="block text-sm font-medium text-mist-300">Formato</label>
            <select
              value={form.format} onChange={(e) => setForm((f) => ({ ...f, format: e.target.value as ExperienceFormat }))}
              className="w-full h-11 rounded-xl border border-ink-700 bg-ink-800 px-3 text-sm text-mist-050 focus:outline-none focus:ring-2 focus:ring-brand-500"
            >
              <option value="both">Individual y grupal</option>
              <option value="individual">Solo individual</option>
              <option value="group">Solo grupal</option>
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Input label="Precio individual (centavos)" type="number" value={form.priceIndividualCents} onChange={(e) => setForm((f) => ({ ...f, priceIndividualCents: e.target.value }))} />
            <Input label="Precio grupal (centavos)" type="number" value={form.priceGroupCents} onChange={(e) => setForm((f) => ({ ...f, priceGroupCents: e.target.value }))} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Input label="Mínimo por grupo" type="number" value={form.groupMinSize} onChange={(e) => setForm((f) => ({ ...f, groupMinSize: e.target.value }))} />
            <Input label="Cupo total" type="number" value={form.capacity} onChange={(e) => setForm((f) => ({ ...f, capacity: e.target.value }))} />
          </div>
          <Input label="Fecha y hora" type="datetime-local" value={form.startsAt} onChange={(e) => setForm((f) => ({ ...f, startsAt: e.target.value }))} />
          {error && <p className="text-xs text-live-500">{error}</p>}
          <div className="flex justify-end gap-2 pt-1">
            <Button variant="secondary" onClick={() => setCreateModal(false)}>Cancelar</Button>
            <Button onClick={() => createMut.mutate()} loading={createMut.isPending}>Crear</Button>
          </div>
        </div>
      </Modal>

      <Modal open={!!deleteModal} onClose={() => setDeleteModal(null)} title="Eliminar Experience">
        <div className="space-y-4">
          <p className="text-sm text-mist-300">¿Eliminar <strong>{deleteModal?.title}</strong>? Si ya tiene reservas, elimínalas o reasígnalas primero.</p>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setDeleteModal(null)}>Cancelar</Button>
            <Button variant="danger" onClick={() => deleteModal && deleteMut.mutate(deleteModal.id)} loading={deleteMut.isPending}>Eliminar</Button>
          </div>
        </div>
      </Modal>
    </div>
  )
}
