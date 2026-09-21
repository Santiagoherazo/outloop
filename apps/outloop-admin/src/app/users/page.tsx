'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { Search, Shield, Ban, Star, StarOff, UserX, UserCheck, Home, ChevronLeft, ChevronRight } from 'lucide-react'
import { Avatar, Badge, Spinner, EmptyState, Button, Input, Modal } from '@outloop/ui'
import type { User } from '@outloop/domain'
import { createClient } from '@/shared/supabase/client'
import { SupabaseUserRepository } from '@/modules/users/infrastructure/SupabaseUserRepository'
import {
  ListUsers, BanUser, GrantPro, RevokePro, VerifyUser, DeactivateUser, ReactivateUser,
  SetRealEstateAgent,
} from '@/modules/users/application'

function useDeps() {
  const supabase = createClient()
  const userRepo = new SupabaseUserRepository(supabase)
  return {
    listUsers: new ListUsers(userRepo),
    banUser: new BanUser(userRepo),
    grantPro: new GrantPro(userRepo),
    revokePro: new RevokePro(userRepo),
    verifyUser: new VerifyUser(userRepo),
    deactivateUser: new DeactivateUser(userRepo),
    reactivateUser: new ReactivateUser(userRepo),
    setRealEstateAgent: new SetRealEstateAgent(userRepo),
  }
}

export default function UsersPage() {
  const deps = useDeps()
  const qc = useQueryClient()
  const [page, setPage] = useState(1)
  const [search, setSearch] = useState('')
  const [searchInput, setSearchInput] = useState('')
  const [banModal, setBanModal] = useState<{ user: User } | null>(null)
  const [banReason, setBanReason] = useState('')
  const [proModal, setProModal] = useState<{ user: User } | null>(null)
  const [proDays, setProDays] = useState(30)
  const [deactivateModal, setDeactivateModal] = useState<{ user: User } | null>(null)
  const [deactivateReason, setDeactivateReason] = useState('')
  const [currentUserId, setCurrentUserId] = useState<string | null>(null)

  useEffect(() => {
    createClient().auth.getUser().then(({ data }) => setCurrentUserId(data.user?.id ?? null))
  }, [])

  const { data, isLoading } = useQuery({
    queryKey: ['admin', 'users', page, search],
    queryFn: () => deps.listUsers.execute({ page, limit: 25, search: search || undefined }),
    placeholderData: (prev) => prev,
  })

  const banMutation = useMutation({
    mutationFn: ({ userId, reason }: { userId: string; reason: string }) =>
      deps.banUser.execute(userId, reason, currentUserId),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin', 'users'] })
      setBanModal(null)
      setBanReason('')
    },
  })

  const proMutation = useMutation({
    mutationFn: ({ userId, days }: { userId: string; days: number }) =>
      deps.grantPro.execute(userId, days, currentUserId),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin', 'users'] })
      setProModal(null)
    },
  })

  const revokeProMutation = useMutation({
    mutationFn: (userId: string) => deps.revokePro.execute(userId, currentUserId),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin', 'users'] }),
  })

  const verifyMutation = useMutation({
    mutationFn: (userId: string) => deps.verifyUser.execute(userId, currentUserId),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin', 'users'] }),
  })

  const realEstateAgentMutation = useMutation({
    mutationFn: ({ userId, value }: { userId: string; value: boolean }) =>
      deps.setRealEstateAgent.execute(userId, value, currentUserId),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin', 'users'] }),
  })

  const deactivateMutation = useMutation({
    mutationFn: ({ userId, reason }: { userId: string; reason: string }) =>
      deps.deactivateUser.execute(userId, reason.trim() || null, currentUserId),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin', 'users'] })
      setDeactivateModal(null)
      setDeactivateReason('')
    },
  })

  const reactivateMutation = useMutation({
    mutationFn: (userId: string) => deps.reactivateUser.execute(userId, currentUserId),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin', 'users'] }),
  })

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault()
    setSearch(searchInput)
    setPage(1)
  }

  return (
    <>
    <div className="space-y-6">
          {/* Header */}
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-2xl font-bold text-mist-050">Usuarios</h1>
              <p className="text-sm text-mist-500 mt-0.5">
                {data?.total.toLocaleString('es-CO') ?? '—'} usuarios registrados
              </p>
            </div>
          </div>

          {/* Search */}
          <form onSubmit={handleSearch} className="flex gap-2 max-w-md">
            <Input
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Buscar por nombre o username..."
              leftIcon={<Search className="w-4 h-4" />}
            />
            <Button type="submit" variant="secondary">Buscar</Button>
          </form>

          {/* Table */}
          <div className="bg-ink-900 rounded-2xl border border-ink-800 overflow-hidden">
            {isLoading ? (
              <div className="py-20"><Spinner /></div>
            ) : !data?.data.length ? (
              <EmptyState icon="👥" title="Sin usuarios" description="No se encontraron resultados" />
            ) : (
              <table className="w-full">
                <thead>
                  <tr className="border-b border-ink-800">
                    {['Usuario', 'Tipo', 'Intereses', 'Estado', 'Registro', 'Acciones'].map((h) => (
                      <th key={h} className="px-4 py-3 text-left text-xs font-semibold text-mist-500 uppercase tracking-wide">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-ink-800">
                  {data.data.map((user) => (
                    <tr key={user.id} className="hover:bg-ink-950 transition-colors">
                      <td className="px-4 py-3">
                        <Link href={`/users/${user.id}`} className="flex items-center gap-3 hover:opacity-80 transition-opacity">
                          <Avatar src={user.avatarUrl} displayName={user.displayName} size="sm" />
                          <div>
                            <p className="text-sm font-medium text-mist-050">{user.displayName}</p>
                            <p className="text-xs text-mist-500">@{user.username ?? 'sin username'}</p>
                          </div>
                        </Link>
                      </td>
                      <td className="px-4 py-3">
                        <Badge variant={user.isLocal ? 'success' : 'info'}>
                          {user.isLocal ? '🏠 Local' : '✈️ Visitante'}
                        </Badge>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap gap-1 max-w-[160px]">
                          {user.interests.slice(0, 3).map((i) => (
                            <Badge key={i}>{i}</Badge>
                          ))}
                          {user.interests.length > 3 && (
                            <Badge>+{user.interests.length - 3}</Badge>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-col gap-1">
                          {user.deactivated && <Badge variant="default">Desactivado</Badge>}
                          {user.verified && <Badge variant="success">✓ Verificado</Badge>}
                          {user.isRealEstateAgent && <Badge variant="info">🏠 Agente inmobiliario</Badge>}
                          {user.isPro() && <Badge variant="warning">⭐ Pro</Badge>}
                          {!user.onboardingCompleted && <Badge variant="warning">Onboarding pendiente</Badge>}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <p className="text-xs text-mist-500">
                          {new Date(user.createdAt).toLocaleDateString('es-CO')}
                        </p>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-1">
                          {!user.verified && (
                            <button
                              onClick={() => verifyMutation.mutate(user.id)}
                              title="Verificar usuario"
                              className="p-1.5 rounded-lg hover:bg-brand-500/10 text-mist-500 hover:text-brand-400 transition-colors"
                            >
                              <Shield className="w-4 h-4" />
                            </button>
                          )}
                          <button
                            onClick={() => realEstateAgentMutation.mutate({ userId: user.id, value: !user.isRealEstateAgent })}
                            title={user.isRealEstateAgent ? 'Quitar permiso de agente inmobiliario' : 'Habilitar como agente inmobiliario'}
                            className={
                              user.isRealEstateAgent
                                ? 'p-1.5 rounded-lg bg-brand-500/10 text-brand-400 hover:bg-brand-500/20 transition-colors'
                                : 'p-1.5 rounded-lg hover:bg-brand-500/10 text-mist-500 hover:text-brand-400 transition-colors'
                            }
                          >
                            <Home className="w-4 h-4" />
                          </button>
                          {user.isPro() ? (
                            <button
                              onClick={() => revokeProMutation.mutate(user.id)}
                              title="Quitar Pro"
                              className="p-1.5 rounded-lg hover:bg-amber-400/10 text-mist-500 hover:text-amber-400 transition-colors"
                            >
                              <StarOff className="w-4 h-4" />
                            </button>
                          ) : (
                            <button
                              onClick={() => { setProModal({ user }); setProDays(30) }}
                              title="Dar Pro"
                              className="p-1.5 rounded-lg hover:bg-amber-400/10 text-mist-500 hover:text-amber-400 transition-colors"
                            >
                              <Star className="w-4 h-4" />
                            </button>
                          )}
                          {user.deactivated ? (
                            <button
                              onClick={() => reactivateMutation.mutate(user.id)}
                              title="Reactivar usuario"
                              className="p-1.5 rounded-lg hover:bg-brand-500/10 text-mist-500 hover:text-brand-400 transition-colors"
                            >
                              <UserCheck className="w-4 h-4" />
                            </button>
                          ) : (
                            <button
                              onClick={() => { setDeactivateModal({ user }); setDeactivateReason('') }}
                              title="Desactivar usuario"
                              className="p-1.5 rounded-lg hover:bg-mist-500/10 text-mist-500 hover:text-mist-300 transition-colors"
                            >
                              <UserX className="w-4 h-4" />
                            </button>
                          )}
                          <button
                            onClick={() => { setBanModal({ user }); setBanReason('') }}
                            title="Banear usuario"
                            className="p-1.5 rounded-lg hover:bg-live-500/10 text-mist-500 hover:text-red-600 transition-colors"
                          >
                            <Ban className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>

          {/* Pagination */}
          {data && data.total > 25 && (
            <div className="flex items-center justify-between">
              <p className="text-sm text-mist-500">
                Mostrando {((page - 1) * 25) + 1}–{Math.min(page * 25, data.total)} de {data.total.toLocaleString('es-CO')}
              </p>
              <div className="flex gap-2">
                <Button
                  variant="secondary" size="sm"
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  disabled={page === 1}
                >
                  <ChevronLeft className="w-4 h-4" />
                </Button>
                <Button
                  variant="secondary" size="sm"
                  onClick={() => setPage((p) => p + 1)}
                  disabled={!data.hasMore}
                >
                  <ChevronRight className="w-4 h-4" />
                </Button>
              </div>
            </div>
          )}
        </div>

      {/* Ban modal */}
      <Modal open={!!banModal} onClose={() => setBanModal(null)} title="Banear usuario">
        {banModal && (
          <div className="space-y-4 mt-3">
            <p className="text-sm text-mist-300">
              Vas a banear a <strong>{banModal.user.displayName}</strong>. Esta acción le
              impedirá acceder a Outloop.
            </p>
            <Input
              label="Razón del ban"
              value={banReason}
              onChange={(e) => setBanReason(e.target.value)}
              placeholder="ej. Comportamiento inapropiado repetido..."
            />
            <div className="flex gap-2 pt-2">
              <Button
                variant="danger"
                onClick={() => banMutation.mutate({ userId: banModal.user.id, reason: banReason })}
                loading={banMutation.isPending}
                disabled={banReason.trim().length < 5}
                fullWidth
              >
                Confirmar ban
              </Button>
              <Button variant="secondary" onClick={() => setBanModal(null)} fullWidth>
                Cancelar
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* Pro modal */}
      <Modal open={!!proModal} onClose={() => setProModal(null)} title="Otorgar Pro">
        {proModal && (
          <div className="space-y-4 mt-3">
            <p className="text-sm text-mist-300">
              Dar Pro a <strong>{proModal.user.displayName}</strong>
            </p>
            <div>
              <label className="text-sm font-medium text-mist-300 block mb-2">Duración</label>
              <div className="flex gap-2">
                {[7, 30, 90, 365].map((d) => (
                  <button
                    key={d}
                    onClick={() => setProDays(d)}
                    className={`px-3 py-1.5 rounded-xl text-sm font-medium border transition-colors ${
                      proDays === d
                        ? 'bg-amber-500 text-white border-amber-500'
                        : 'bg-ink-900 text-mist-300 border-ink-700 hover:border-amber-300'
                    }`}
                  >
                    {d === 365 ? '1 año' : `${d} días`}
                  </button>
                ))}
              </div>
            </div>
            <div className="flex gap-2 pt-2">
              <Button
                onClick={() => proMutation.mutate({ userId: proModal.user.id, days: proDays })}
                loading={proMutation.isPending}
                fullWidth
              >
                ⭐ Otorgar {proDays === 365 ? '1 año' : `${proDays} días`} de Pro
              </Button>
              <Button variant="secondary" onClick={() => setProModal(null)} fullWidth>
                Cancelar
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* Deactivate modal */}
      <Modal open={!!deactivateModal} onClose={() => setDeactivateModal(null)} title="Desactivar usuario">
        {deactivateModal && (
          <div className="space-y-4 mt-3">
            <p className="text-sm text-mist-300">
              Vas a desactivar a <strong>{deactivateModal.user.displayName}</strong>. No se borra
              ningún dato: su perfil, pins y mensajes quedan intactos, solo se oculta de la app y
              no podrá acceder hasta que lo reactives. Queda registrado en el historial.
            </p>
            <Input
              label="Motivo (opcional)"
              value={deactivateReason}
              onChange={(e) => setDeactivateReason(e.target.value)}
              placeholder="ej. Solicitud del usuario, cuenta duplicada..."
            />
            <div className="flex gap-2 pt-2">
              <Button
                variant="danger"
                onClick={() => deactivateMutation.mutate({ userId: deactivateModal.user.id, reason: deactivateReason })}
                loading={deactivateMutation.isPending}
                fullWidth
              >
                Confirmar desactivación
              </Button>
              <Button variant="secondary" onClick={() => setDeactivateModal(null)} fullWidth>
                Cancelar
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </>
  )
}
