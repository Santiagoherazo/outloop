'use client'

import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { Users2, Plus, ToggleLeft, ToggleRight, Trash2, Users, MapPin, UserMinus, UserPlus } from 'lucide-react'
import { Badge, Button, Spinner, EmptyState, Modal, Input, cn } from '@outloop/ui'
import { createClient } from '@/shared/supabase/client'
import {
  SupabaseExperienceGroupRepository, SupabaseGroupMembershipRepository,
} from '@/modules/experience-groups/infrastructure/SupabaseExperienceGroupRepository'
import {
  ListExperienceGroups, CreateExperienceGroup, ToggleExperienceGroupActive, DeleteExperienceGroup,
  ListGroupMemberships, AddGroupMember, RemoveGroupMember,
} from '@/modules/experience-groups/application'
import type { ExperienceGroup, GroupCadence } from '@outloop/domain'

function useDeps() {
  const supabase = createClient()
  const groupRepo = new SupabaseExperienceGroupRepository(supabase)
  const membershipRepo = new SupabaseGroupMembershipRepository(supabase)
  return {
    listGroups: new ListExperienceGroups(groupRepo),
    createGroup: new CreateExperienceGroup(groupRepo),
    toggleActive: new ToggleExperienceGroupActive(groupRepo),
    deleteGroup: new DeleteExperienceGroup(groupRepo),
    listMemberships: new ListGroupMemberships(membershipRepo),
    addMember: new AddGroupMember(membershipRepo, groupRepo),
    removeMember: new RemoveGroupMember(membershipRepo),
  }
}

const money = (cents: number) => cents === 0 ? 'Gratis' : new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 }).format(cents / 100)

const cadenceLabel: Record<GroupCadence, string> = { weekly: 'Semanal', biweekly: 'Quincenal', monthly: 'Mensual' }
const weekdayLabel = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado']

const emptyForm = {
  title: '', description: '', cadence: 'weekly' as GroupCadence,
  weekday: '6', meetingTime: '', capacity: '20', priceCents: '0',
}

export default function ExperienceGroupsPage() {
  const deps = useDeps()
  const qc = useQueryClient()
  const [tab, setTab] = useState<'groups' | 'members'>('groups')
  const [createModal, setCreateModal] = useState(false)
  const [form, setForm] = useState(emptyForm)
  const [error, setError] = useState('')
  const [deleteModal, setDeleteModal] = useState<ExperienceGroup | null>(null)
  const [membersModal, setMembersModal] = useState<ExperienceGroup | null>(null)
  const [addMemberUserId, setAddMemberUserId] = useState('')

  const { data: groups, isLoading } = useQuery({
    queryKey: ['admin', 'experience-groups'],
    queryFn: () => deps.listGroups.execute(),
  })

  const { data: allMemberships, isLoading: membershipsLoading } = useQuery({
    queryKey: ['admin', 'group-memberships'],
    queryFn: () => deps.listMemberships.execute(),
    enabled: tab === 'members',
  })

  const { data: groupMemberships } = useQuery({
    queryKey: ['admin', 'group-memberships', membersModal?.id],
    queryFn: () => deps.listMemberships.execute(membersModal!.id),
    enabled: !!membersModal,
  })

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ['admin', 'experience-groups'] })
    qc.invalidateQueries({ queryKey: ['admin', 'group-memberships'] })
  }

  const createMut = useMutation({
    mutationFn: () => deps.createGroup.execute({
      title: form.title,
      description: form.description || null,
      cadence: form.cadence,
      weekday: form.weekday.trim() === '' ? null : Number(form.weekday),
      meetingTime: form.meetingTime || null,
      capacity: Number(form.capacity) || 0,
      priceCents: Number(form.priceCents) || 0,
    }),
    onSuccess: () => { invalidate(); setCreateModal(false); setForm(emptyForm) },
    onError: (e: Error) => setError(e.message),
  })

  const toggleMut = useMutation({
    mutationFn: ({ id, active }: { id: string; active: boolean }) => deps.toggleActive.execute(id, active),
    onSuccess: invalidate,
  })

  const deleteMut = useMutation({
    mutationFn: (id: string) => deps.deleteGroup.execute(id),
    onSuccess: () => { invalidate(); setDeleteModal(null) },
  })

  const addMemberMut = useMutation({
    mutationFn: () => deps.addMember.execute({ groupId: membersModal!.id, userId: addMemberUserId.trim() }),
    onSuccess: () => { invalidate(); setAddMemberUserId('') },
    onError: (e: Error) => setError(e.message),
  })

  const removeMemberMut = useMutation({
    mutationFn: (membershipId: string) => deps.removeMember.execute(membershipId),
    onSuccess: invalidate,
  })

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-2xl font-bold text-mist-050 flex items-center gap-2">
            <Users2 className="w-6 h-6 text-brand-400" /> Grupos recurrentes
          </h1>
          <p className="text-sm text-mist-500 mt-0.5 max-w-2xl">
            A diferencia de una Experience (evento único), un grupo se reúne repetidamente (ej. club de
            running todos los sábados) y cobra una membresía periódica en vez de venderse por cupo suelto.
          </p>
        </div>
        {tab === 'groups' && (
          <Button onClick={() => { setForm(emptyForm); setError(''); setCreateModal(true) }}>
            <Plus className="w-4 h-4" /> Nuevo grupo
          </Button>
        )}
      </div>

      <div className="inline-flex rounded-xl bg-ink-800 p-1">
        <button onClick={() => setTab('groups')} className={cn('px-4 py-1.5 rounded-lg text-sm font-medium', tab === 'groups' ? 'bg-brand-500 text-white' : 'text-mist-500')}>Grupos</button>
        <button onClick={() => setTab('members')} className={cn('px-4 py-1.5 rounded-lg text-sm font-medium', tab === 'members' ? 'bg-brand-500 text-white' : 'text-mist-500')}>Membresías</button>
      </div>

      {tab === 'groups' ? (
        isLoading ? (
          <div className="py-20"><Spinner /></div>
        ) : !groups?.length ? (
          <EmptyState icon="🔁" title="Sin grupos" description="Crea el primer grupo recurrente para empezar a sumar miembros" />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {groups.map((g) => (
              <div key={g.id} className="bg-ink-900 rounded-2xl border border-ink-800 p-5 flex flex-col gap-3">
                <div className="flex items-start justify-between">
                  <div>
                    <p className="text-sm font-semibold text-mist-050">{g.title}</p>
                    {g.venueName && (
                      <p className="text-xs text-mist-500 flex items-center gap-1 mt-0.5"><MapPin className="w-3 h-3" /> {g.venueName}</p>
                    )}
                  </div>
                  <button onClick={() => toggleMut.mutate({ id: g.id, active: !g.active })} aria-label={g.active ? 'Desactivar' : 'Activar'}>
                    {g.active ? <ToggleRight className="w-8 h-8 text-brand-400" /> : <ToggleLeft className="w-8 h-8 text-mist-300" />}
                  </button>
                </div>

                <p className="text-xs text-mist-500">
                  {cadenceLabel[g.cadence]}{g.weekday != null && ` · ${weekdayLabel[g.weekday]}`}{g.meetingTime && ` · ${g.meetingTime}`}
                </p>
                <div className="flex items-center gap-3 text-sm text-mist-300">
                  <span>{money(g.priceCents)} / mes</span>
                </div>
                <div className="flex items-center gap-1.5 text-xs text-mist-500">
                  <Users className="w-3.5 h-3.5" /> {g.memberCount}{g.capacity > 0 ? `/${g.capacity}` : ''} miembros activos
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-ink-800 mt-auto">
                  <Badge variant={g.active ? 'success' : 'default'}>{g.active ? 'Activo' : 'Retirado'}</Badge>
                  <div className="flex items-center gap-1">
                    <button onClick={() => setMembersModal(g)} className="p-1.5 rounded-lg text-mist-500 hover:text-brand-400 hover:bg-ink-800" title="Ver miembros">
                      <Users className="w-3.5 h-3.5" />
                    </button>
                    <button onClick={() => setDeleteModal(g)} className="p-1.5 rounded-lg text-mist-500 hover:text-live-500 hover:bg-ink-800" title="Eliminar">
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )
      ) : (
        membershipsLoading ? (
          <div className="py-20"><Spinner /></div>
        ) : !allMemberships?.length ? (
          <EmptyState icon="🙋" title="Sin membresías" description="Todavía nadie se ha unido a un grupo" />
        ) : (
          <div className="bg-ink-900 rounded-2xl border border-ink-800 overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-mist-500 border-b border-ink-800">
                  <th className="px-4 py-3 font-medium">Grupo</th>
                  <th className="px-4 py-3 font-medium">Miembro</th>
                  <th className="px-4 py-3 font-medium">Desde</th>
                  <th className="px-4 py-3 font-medium">Estado</th>
                  <th className="px-4 py-3 font-medium" />
                </tr>
              </thead>
              <tbody>
                {allMemberships.map((m) => (
                  <tr key={m.id} className="border-b border-ink-800/60 last:border-0">
                    <td className="px-4 py-3 text-mist-050">{m.groupTitle ?? m.groupId}</td>
                    <td className="px-4 py-3 text-mist-300">{m.userName ?? m.userId}</td>
                    <td className="px-4 py-3 text-mist-300">{new Date(m.joinedAt).toLocaleDateString('es-CO')}</td>
                    <td className="px-4 py-3"><Badge variant={m.status === 'active' ? 'success' : 'default'}>{m.status === 'active' ? 'Activa' : 'Cancelada'}</Badge></td>
                    <td className="px-4 py-3">
                      {m.status === 'active' && (
                        <button onClick={() => removeMemberMut.mutate(m.id)} className="p-1.5 rounded-lg text-mist-500 hover:text-live-500 hover:bg-ink-800" title="Quitar del grupo">
                          <UserMinus className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      )}

      <Modal open={createModal} onClose={() => setCreateModal(false)} title="Nuevo grupo recurrente">
        <div className="space-y-3">
          <Input label="Título" value={form.title} onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))} />
          <Input label="Descripción" value={form.description} onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))} />
          <div className="space-y-1.5">
            <label className="block text-sm font-medium text-mist-300">Cadencia</label>
            <select
              value={form.cadence} onChange={(e) => setForm((f) => ({ ...f, cadence: e.target.value as GroupCadence }))}
              className="w-full h-11 rounded-xl border border-ink-700 bg-ink-800 px-3 text-sm text-mist-050 focus:outline-none focus:ring-2 focus:ring-brand-500"
            >
              <option value="weekly">Semanal</option>
              <option value="biweekly">Quincenal</option>
              <option value="monthly">Mensual</option>
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="block text-sm font-medium text-mist-300">Día habitual</label>
              <select
                value={form.weekday} onChange={(e) => setForm((f) => ({ ...f, weekday: e.target.value }))}
                className="w-full h-11 rounded-xl border border-ink-700 bg-ink-800 px-3 text-sm text-mist-050 focus:outline-none focus:ring-2 focus:ring-brand-500"
              >
                {weekdayLabel.map((label, i) => <option key={i} value={i}>{label}</option>)}
              </select>
            </div>
            <Input label="Hora habitual" type="time" value={form.meetingTime} onChange={(e) => setForm((f) => ({ ...f, meetingTime: e.target.value }))} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Input label="Cupo (0 = sin límite)" type="number" value={form.capacity} onChange={(e) => setForm((f) => ({ ...f, capacity: e.target.value }))} />
            <Input label="Membresía mensual (centavos)" type="number" value={form.priceCents} onChange={(e) => setForm((f) => ({ ...f, priceCents: e.target.value }))} />
          </div>
          {error && <p className="text-xs text-live-500">{error}</p>}
          <div className="flex justify-end gap-2 pt-1">
            <Button variant="secondary" onClick={() => setCreateModal(false)}>Cancelar</Button>
            <Button onClick={() => createMut.mutate()} loading={createMut.isPending}>Crear</Button>
          </div>
        </div>
      </Modal>

      <Modal open={!!deleteModal} onClose={() => setDeleteModal(null)} title="Eliminar grupo">
        <div className="space-y-4">
          <p className="text-sm text-mist-300">¿Eliminar <strong>{deleteModal?.title}</strong>? Esto también borra el historial de membresías asociado.</p>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setDeleteModal(null)}>Cancelar</Button>
            <Button variant="danger" onClick={() => deleteModal && deleteMut.mutate(deleteModal.id)} loading={deleteMut.isPending}>Eliminar</Button>
          </div>
        </div>
      </Modal>

      <Modal open={!!membersModal} onClose={() => setMembersModal(null)} title={`Miembros de ${membersModal?.title ?? ''}`}>
        <div className="space-y-4">
          <div className="flex gap-2">
            <Input
              placeholder="ID de usuario a agregar"
              value={addMemberUserId}
              onChange={(e) => { setAddMemberUserId(e.target.value); setError('') }}
            />
            <Button onClick={() => addMemberMut.mutate()} loading={addMemberMut.isPending} disabled={!addMemberUserId.trim()}>
              <UserPlus className="w-4 h-4" /> Agregar
            </Button>
          </div>
          {error && <p className="text-xs text-live-500">{error}</p>}
          <div className="max-h-72 overflow-y-auto space-y-1.5">
            {!groupMemberships?.length ? (
              <p className="text-sm text-mist-500">Todavía no hay miembros en este grupo.</p>
            ) : groupMemberships.map((m) => (
              <div key={m.id} className="flex items-center justify-between text-sm bg-ink-800 rounded-lg px-3 py-2">
                <span className="text-mist-050">{m.userName ?? m.userId}</span>
                <div className="flex items-center gap-2">
                  <Badge variant={m.status === 'active' ? 'success' : 'default'}>{m.status === 'active' ? 'Activa' : 'Cancelada'}</Badge>
                  {m.status === 'active' && (
                    <button onClick={() => removeMemberMut.mutate(m.id)} className="p-1 rounded-lg text-mist-500 hover:text-live-500">
                      <UserMinus className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      </Modal>
    </div>
  )
}
