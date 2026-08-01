'use client'

import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { Check, X, Trash2, UserPlus, UserMinus, Users, Sparkles } from 'lucide-react'
import { Badge, Button, Input, Spinner, EmptyState, Modal } from '@outloop/ui'
import { createClient } from '@/shared/supabase/client'
import {
  SupabaseCommunityRepository, SupabaseCommunityMemberRepository,
} from '@/modules/communities/infrastructure/SupabaseCommunityRepository'
import {
  ListCommunities, ApproveCommunity, RejectCommunity, DeleteCommunity,
  ListCommunityMembers, AddCommunityMember, RemoveCommunityMember,
} from '@/modules/communities/application'
import { useCurrentAdmin } from '@/shared/hooks/useCurrentAdmin'
import type { Community, CommunityStatus } from '@outloop/domain'

function useDeps() {
  const supabase = createClient()
  const communityRepo = new SupabaseCommunityRepository(supabase)
  const memberRepo = new SupabaseCommunityMemberRepository(supabase)
  return {
    listCommunities: new ListCommunities(communityRepo),
    approve: new ApproveCommunity(communityRepo),
    reject: new RejectCommunity(communityRepo),
    deleteCommunity: new DeleteCommunity(communityRepo),
    listMembers: new ListCommunityMembers(memberRepo),
    addMember: new AddCommunityMember(memberRepo, communityRepo),
    removeMember: new RemoveCommunityMember(memberRepo),
  }
}

const STATUS_META: Record<CommunityStatus, { label: string; variant: 'success' | 'warning' | 'danger' }> = {
  pending:  { label: 'Pendiente', variant: 'warning' },
  approved: { label: 'Aprobada',  variant: 'success' },
  rejected: { label: 'Rechazada', variant: 'danger' },
}

export default function CommunitiesPage() {
  const deps = useDeps()
  const { admin } = useCurrentAdmin()
  const qc = useQueryClient()
  const [statusFilter, setStatusFilter] = useState<CommunityStatus | undefined>('pending')
  const [rejectModal, setRejectModal] = useState<Community | null>(null)
  const [rejectReason, setRejectReason] = useState('')
  const [deleteModal, setDeleteModal] = useState<Community | null>(null)
  const [membersModal, setMembersModal] = useState<Community | null>(null)
  const [addUserId, setAddUserId] = useState('')

  const { data: communities, isLoading } = useQuery({
    queryKey: ['admin', 'communities', statusFilter],
    queryFn: () => deps.listCommunities.execute(statusFilter ? { status: statusFilter } : undefined),
  })

  const { data: members, isLoading: membersLoading } = useQuery({
    queryKey: ['admin', 'community-members', membersModal?.id],
    queryFn: () => deps.listMembers.execute(membersModal!.id),
    enabled: !!membersModal,
  })

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ['admin', 'communities'] })
    qc.invalidateQueries({ queryKey: ['admin', 'community-members'] })
  }

  const approveMut = useMutation({
    mutationFn: (id: string) => deps.approve.execute(id, admin!.id),
    onSuccess: invalidate,
  })

  const rejectMut = useMutation({
    mutationFn: () => deps.reject.execute(rejectModal!.id, admin!.id, rejectReason || null),
    onSuccess: () => { invalidate(); setRejectModal(null); setRejectReason('') },
  })

  const deleteMut = useMutation({
    mutationFn: (id: string) => deps.deleteCommunity.execute(id),
    onSuccess: () => { invalidate(); setDeleteModal(null) },
  })

  const addMemberMut = useMutation({
    mutationFn: () => deps.addMember.execute(membersModal!.id, addUserId.trim()),
    onSuccess: () => { invalidate(); setAddUserId('') },
  })

  const removeMemberMut = useMutation({
    mutationFn: (userId: string) => deps.removeMember.execute(membersModal!.id, userId),
    onSuccess: invalidate,
  })

  return (
    <>
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-mist-050">Comunidades de interés</h1>
            <p className="text-sm text-mist-500 mt-0.5">
              {communities?.length ?? '—'} comunidades · propuestas por usuarios, sujetas a tu aprobación
            </p>
          </div>
        </div>

        <div className="flex gap-2">
          {([
            { label: 'Pendientes', value: 'pending' as const },
            { label: 'Aprobadas',  value: 'approved' as const },
            { label: 'Rechazadas', value: 'rejected' as const },
            { label: 'Todas',      value: undefined },
          ]).map(({ label, value }) => (
            <button
              key={label}
              onClick={() => setStatusFilter(value)}
              className={`px-3 py-1.5 rounded-xl text-xs font-medium transition-colors ${
                statusFilter === value
                  ? 'bg-brand-500 text-white'
                  : 'bg-ink-900 border border-ink-700 text-mist-300 hover:border-brand-400'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="bg-ink-900 rounded-2xl border border-ink-800 overflow-hidden">
          {isLoading ? (
            <div className="py-20"><Spinner /></div>
          ) : !communities?.length ? (
            <EmptyState icon="✨" title="Sin comunidades" description="No hay comunidades en este filtro" />
          ) : (
            <table className="w-full">
              <thead>
                <tr className="border-b border-ink-800">
                  {['Comunidad', 'Creador', 'Miembros', 'Estado', 'Acciones'].map((h) => (
                    <th key={h} className="px-4 py-3 text-left text-xs font-semibold text-mist-500 uppercase tracking-wide">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-ink-800">
                {communities.map((community) => (
                  <tr key={community.id} className="hover:bg-ink-950 transition-colors">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <div className="w-8 h-8 rounded-xl bg-brand-500/15 flex items-center justify-center text-base">
                          {community.emoji}
                        </div>
                        <div>
                          <p className="text-sm font-medium text-mist-050">{community.name}</p>
                          <p className="text-xs text-mist-500 truncate max-w-[220px]">{community.description}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <span className="text-sm text-mist-300">{community.creatorName ?? '—'}</span>
                    </td>
                    <td className="px-4 py-3">
                      <button
                        onClick={() => setMembersModal(community)}
                        className="flex items-center gap-1 text-xs font-medium px-2 py-1 rounded-lg bg-ink-800 text-mist-300 hover:bg-ink-700 transition-colors"
                      >
                        <Users className="w-3 h-3" />
                        {community.memberCount}{community.capacity ? ` / ${community.capacity}` : ''}
                      </button>
                    </td>
                    <td className="px-4 py-3">
                      <Badge variant={STATUS_META[community.status].variant}>
                        {STATUS_META[community.status].label}
                      </Badge>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-1">
                        {community.status !== 'approved' && (
                          <button
                            onClick={() => approveMut.mutate(community.id)}
                            title="Aprobar"
                            className="p-1.5 rounded-lg text-mist-500 hover:text-brand-400 hover:bg-brand-500/10 transition-colors"
                          >
                            <Check className="w-4 h-4" />
                          </button>
                        )}
                        {community.status !== 'rejected' && (
                          <button
                            onClick={() => setRejectModal(community)}
                            title="Rechazar"
                            className="p-1.5 rounded-lg text-mist-500 hover:text-amber-400 hover:bg-amber-400/10 transition-colors"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        )}
                        <button
                          onClick={() => setDeleteModal(community)}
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
      </div>

      {/* Rechazar */}
      <Modal open={!!rejectModal} onClose={() => setRejectModal(null)} title="Rechazar comunidad">
        {rejectModal && (
          <div className="space-y-4 mt-3 px-6 pb-6">
            <p className="text-sm text-mist-300">
              ¿Rechazar <strong>{rejectModal.name}</strong>? El creador podrá ver el motivo.
            </p>
            <textarea
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              rows={3}
              placeholder="Motivo (opcional)…"
              className="w-full text-xs rounded-xl border border-ink-700 p-2.5 bg-ink-800 text-mist-050 focus:outline-none focus:ring-2 focus:ring-brand-500"
            />
            <div className="flex gap-2">
              <Button variant="danger" onClick={() => rejectMut.mutate()} loading={rejectMut.isPending} fullWidth>
                Rechazar
              </Button>
              <Button variant="secondary" onClick={() => setRejectModal(null)} fullWidth>
                Cancelar
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* Eliminar */}
      <Modal open={!!deleteModal} onClose={() => setDeleteModal(null)} title="Eliminar comunidad">
        {deleteModal && (
          <div className="space-y-4 mt-3 px-6 pb-6">
            <p className="text-sm text-mist-300">
              ¿Seguro que quieres eliminar <strong>{deleteModal.name}</strong> por completo, junto con todos sus
              miembros? Esta acción no se puede deshacer.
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

      {/* Miembros */}
      <Modal open={!!membersModal} onClose={() => setMembersModal(null)} title={`Miembros — ${membersModal?.name ?? ''}`}>
        {membersModal && (
          <div className="space-y-4 mt-3 px-6 pb-6">
            <div className="flex gap-2">
              <Input
                placeholder="ID de usuario a agregar"
                value={addUserId}
                onChange={(e) => setAddUserId(e.target.value)}
                className="flex-1"
              />
              <Button onClick={() => addMemberMut.mutate()} loading={addMemberMut.isPending} disabled={!addUserId.trim()}>
                <UserPlus className="w-4 h-4" />
              </Button>
            </div>
            {addMemberMut.isError && (
              <p className="text-xs text-live-500">{(addMemberMut.error as Error).message}</p>
            )}

            {membersLoading ? (
              <Spinner size="sm" />
            ) : !members?.length ? (
              <p className="text-xs text-mist-500 text-center py-6">Todavía no hay miembros.</p>
            ) : (
              <div className="space-y-1.5 max-h-72 overflow-y-auto">
                {members.map((m) => (
                  <div key={m.userId} className="flex items-center justify-between px-3 py-2 rounded-xl bg-ink-800">
                    <div>
                      <p className="text-sm text-mist-050">{m.userName ?? m.userId}</p>
                      <p className="text-[11px] text-mist-500">{m.role === 'owner' ? 'Creador' : 'Miembro'}</p>
                    </div>
                    {m.role !== 'owner' && (
                      <button
                        onClick={() => removeMemberMut.mutate(m.userId)}
                        title="Quitar"
                        className="p-1.5 rounded-lg text-mist-500 hover:text-live-500 hover:bg-live-500/10 transition-colors"
                      >
                        <UserMinus className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </Modal>
    </>
  )
}
