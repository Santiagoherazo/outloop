'use client'

import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { CheckCircle, XCircle, Star, Trash2, ChevronLeft, ChevronRight, Mail } from 'lucide-react'
import { Badge, Button, Spinner, EmptyState, Modal, Input } from '@outloop/ui'
import { createClient } from '@/shared/supabase/client'
import { SupabaseVenueRepository } from '@/modules/venues/infrastructure/SupabaseVenueRepository'
import { ListVenues, ActivateVenue, UpgradeVenueTier, DeleteVenue } from '@/modules/venues/application'
import type { Venue } from '@outloop/domain'

function useDeps() {
  const supabase = createClient()
  const repo = new SupabaseVenueRepository(supabase)
  return {
    listVenues: new ListVenues(repo),
    activateVenue: new ActivateVenue(repo),
    upgradeVenueTier: new UpgradeVenueTier(repo),
    deleteVenue: new DeleteVenue(repo),
  }
}

const CATEGORY_META: Record<string, string> = {
  cafe: '☕', restaurant: '🍽️', bar: '🍺',
  coworking: '💻', arte: '🎨', deporte: '⚽',
}

export default function VenuesPage() {
  const deps = useDeps()
  const qc = useQueryClient()
  const [page, setPage] = useState(1)
  const [filterActive, setFilterActive] = useState<boolean | undefined>(undefined)
  const [deleteModal, setDeleteModal] = useState<Venue | null>(null)
  const [inviteModal, setInviteModal] = useState<Venue | null>(null)
  const [inviteEmail, setInviteEmail] = useState('')
  const [inviteRole, setInviteRole] = useState<'owner' | 'staff'>('owner')
  const [inviting, setInviting] = useState(false)
  const [inviteError, setInviteError] = useState('')
  const [inviteSent, setInviteSent] = useState(false)

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!inviteModal) return
    setInviting(true)
    setInviteError('')
    try {
      const res = await fetch('/api/invite-venue-owner', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: inviteEmail, venueId: inviteModal.id, role: inviteRole }),
      })
      const body = await res.json()
      if (!res.ok) throw new Error(body.error ?? 'No se pudo invitar')
      setInviteSent(true)
    } catch (err) {
      setInviteError(err instanceof Error ? err.message : 'No se pudo invitar')
    } finally {
      setInviting(false)
    }
  }

  const closeInviteModal = () => {
    setInviteModal(null)
    setInviteEmail('')
    setInviteRole('owner')
    setInviteError('')
    setInviteSent(false)
  }

  const { data, isLoading } = useQuery({
    queryKey: ['admin', 'venues', page, filterActive],
    queryFn: () => deps.listVenues.execute({ page, limit: 25, active: filterActive }),
    placeholderData: (p) => p,
  })

  const activate = useMutation({
    mutationFn: ({ id, active }: { id: string; active: boolean }) =>
      deps.activateVenue.execute(id, active),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin', 'venues'] }),
  })

  const upgrade = useMutation({
    mutationFn: ({ id, tier }: { id: string; tier: 'basic' | 'premium' }) =>
      deps.upgradeVenueTier.execute(id, tier),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin', 'venues'] }),
  })

  const deleteMut = useMutation({
    mutationFn: (id: string) => deps.deleteVenue.execute(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin', 'venues'] })
      setDeleteModal(null)
    },
  })

  return (
    <>
    <div className="space-y-6">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-2xl font-bold text-mist-050">Venues aliados</h1>
              <p className="text-sm text-mist-500 mt-0.5">
                {data?.total.toLocaleString('es-CO') ?? '—'} establecimientos
              </p>
            </div>
            <div className="flex gap-2">
              {[
                { label: 'Todos', value: undefined },
                { label: 'Activos', value: true },
                { label: 'Pendientes', value: false },
              ].map(({ label, value }) => (
                <button
                  key={label}
                  onClick={() => { setFilterActive(value); setPage(1) }}
                  className={`px-3 py-1.5 rounded-xl text-xs font-medium transition-colors ${
                    filterActive === value
                      ? 'bg-brand-500 text-white'
                      : 'bg-ink-900 border border-ink-700 text-mist-300 hover:border-brand-400'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="bg-ink-900 rounded-2xl border border-ink-800 overflow-hidden">
            {isLoading ? (
              <div className="py-20"><Spinner /></div>
            ) : !data?.data.length ? (
              <EmptyState icon="🏢" title="Sin venues" description="No hay establecimientos registrados aún" />
            ) : (
              <table className="w-full">
                <thead>
                  <tr className="border-b border-ink-800">
                    {['Nombre', 'Categoría', 'Zona', 'Descuento', 'Tier', 'Estado', 'Acciones'].map((h) => (
                      <th key={h} className="px-4 py-3 text-left text-xs font-semibold text-mist-500 uppercase tracking-wide">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-ink-800">
                  {data.data.map((venue) => (
                    <tr key={venue.id} className="hover:bg-ink-950 transition-colors">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <div className="w-8 h-8 rounded-xl bg-brand-500/15 flex items-center justify-center text-base">
                            {CATEGORY_META[venue.category] ?? '📍'}
                          </div>
                          <div>
                            <p className="text-sm font-medium text-mist-050">{venue.name}</p>
                            <p className="text-xs text-mist-500 truncate max-w-[160px]">{venue.address}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <span className="text-sm text-mist-300 capitalize">{venue.category}</span>
                      </td>
                      <td className="px-4 py-3">
                        <span className="text-sm text-mist-300">{venue.neighborhood ?? '—'}</span>
                      </td>
                      <td className="px-4 py-3">
                        <Badge variant={venue.discountPct >= 15 ? 'success' : 'default'}>
                          {venue.discountPct}%
                        </Badge>
                      </td>
                      <td className="px-4 py-3">
                        <button
                          onClick={() => upgrade.mutate({
                            id: venue.id,
                            tier: venue.partnerTier === 'basic' ? 'premium' : 'basic',
                          })}
                          className={`flex items-center gap-1 text-xs font-medium px-2 py-1 rounded-lg transition-colors ${
                            venue.isPremium()
                              ? 'bg-amber-400/15 text-amber-400 hover:bg-amber-400/25'
                              : 'bg-ink-800 text-mist-500 hover:bg-ink-700'
                          }`}
                        >
                          <Star className="w-3 h-3" />
                          {venue.isPremium() ? 'Premium' : 'Basic'}
                        </button>
                      </td>
                      <td className="px-4 py-3">
                        <Badge variant={venue.active ? 'success' : 'warning'}>
                          {venue.active ? '● Activo' : '○ Pendiente'}
                        </Badge>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-1">
                          <button
                            onClick={() => activate.mutate({ id: venue.id, active: !venue.active })}
                            title={venue.active ? 'Desactivar' : 'Activar'}
                            className={`p-1.5 rounded-lg transition-colors ${
                              venue.active
                                ? 'text-mist-500 hover:text-live-500 hover:bg-live-500/10'
                                : 'text-mist-500 hover:text-brand-400 hover:bg-brand-500/10'
                            }`}
                          >
                            {venue.active
                              ? <XCircle className="w-4 h-4" />
                              : <CheckCircle className="w-4 h-4" />
                            }
                          </button>
                          <button
                            onClick={() => setInviteModal(venue)}
                            title="Invitar dueño al dashboard"
                            className="p-1.5 rounded-lg text-mist-500 hover:text-brand-400 hover:bg-brand-500/10 transition-colors"
                          >
                            <Mail className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => setDeleteModal(venue)}
                            title="Eliminar"
                            className="p-1.5 rounded-lg text-mist-500 hover:text-live-500 hover:bg-live-500/10 transition-colors"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>

          {data && data.total > 25 && (
            <div className="flex items-center justify-between">
              <p className="text-sm text-mist-500">
                {((page - 1) * 25) + 1}–{Math.min(page * 25, data.total)} de {data.total}
              </p>
              <div className="flex gap-2">
                <Button variant="secondary" size="sm" onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={page === 1}>
                  <ChevronLeft className="w-4 h-4" />
                </Button>
                <Button variant="secondary" size="sm" onClick={() => setPage((p) => p + 1)} disabled={!data.hasMore}>
                  <ChevronRight className="w-4 h-4" />
                </Button>
              </div>
            </div>
          )}
        </div>

      <Modal open={!!deleteModal} onClose={() => setDeleteModal(null)} title="Eliminar venue">
        {deleteModal && (
          <div className="space-y-4 mt-3">
            <p className="text-sm text-mist-300">
              ¿Seguro que quieres eliminar <strong>{deleteModal.name}</strong>? Esta acción no se puede deshacer.
            </p>
            <div className="flex gap-2">
              <Button variant="danger" onClick={() => deleteMut.mutate(deleteModal.id)} loading={deleteMut.isPending} fullWidth>
                Eliminar
              </Button>
              <Button variant="secondary" onClick={() => setDeleteModal(null)} fullWidth>
                Cancelar
              </Button>
            </div>
          </div>
        )}
      </Modal>

      <Modal open={!!inviteModal} onClose={closeInviteModal} title={inviteModal ? `Invitar dueño — ${inviteModal.name}` : ''}>
        {inviteSent ? (
          <div className="space-y-4 mt-3 text-center py-4">
            <p className="text-sm text-mist-300">Invitación enviada a <strong>{inviteEmail}</strong>.</p>
            <Button onClick={closeInviteModal} fullWidth>Listo</Button>
          </div>
        ) : (
          <form onSubmit={handleInvite} className="space-y-4 mt-3">
            <p className="text-sm text-mist-500">
              Le mandamos un correo para que defina su contraseña y entre al dashboard de negocios (outloop-venues).
            </p>
            <Input label="Correo" type="email" value={inviteEmail} onChange={(e) => setInviteEmail(e.target.value)} required />
            <div>
              <label className="block text-sm font-medium text-mist-300 mb-1.5">Rol</label>
              <div className="flex gap-2">
                {(['owner', 'staff'] as const).map((r) => (
                  <button
                    type="button"
                    key={r}
                    onClick={() => setInviteRole(r)}
                    className={`flex-1 py-2 rounded-xl text-sm font-medium border transition-colors ${
                      inviteRole === r ? 'border-brand-500 bg-brand-500/10 text-brand-400' : 'border-ink-700 text-mist-500'
                    }`}
                  >
                    {r === 'owner' ? 'Dueño' : 'Staff'}
                  </button>
                ))}
              </div>
            </div>
            {inviteError && <p className="text-xs text-live-500">{inviteError}</p>}
            <Button type="submit" loading={inviting} fullWidth>Enviar invitación</Button>
          </form>
        )}
      </Modal>
    </>
  )
}
