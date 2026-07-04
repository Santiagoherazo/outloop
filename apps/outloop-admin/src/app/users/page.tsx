'use client'

import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { Search, Shield, Ban, Star, ChevronLeft, ChevronRight } from 'lucide-react'
import { Avatar, Badge, Spinner, EmptyState, Button, Input, Modal } from '@outloop/ui'
import type { User } from '@outloop/domain'
import { createClient } from '@/shared/supabase/client'
import { SupabaseUserRepository } from '@/modules/users/infrastructure/SupabaseUserRepository'
import { ListUsers, BanUser, GrantPro, VerifyUser } from '@/modules/users/application'

function useDeps() {
  const supabase = createClient()
  const userRepo = new SupabaseUserRepository(supabase)
  return {
    listUsers: new ListUsers(userRepo),
    banUser: new BanUser(userRepo),
    grantPro: new GrantPro(userRepo),
    verifyUser: new VerifyUser(userRepo),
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

  const { data, isLoading } = useQuery({
    queryKey: ['admin', 'users', page, search],
    queryFn: () => deps.listUsers.execute({ page, limit: 25, search: search || undefined }),
    placeholderData: (prev) => prev,
  })

  const banMutation = useMutation({
    mutationFn: ({ userId, reason }: { userId: string; reason: string }) =>
      deps.banUser.execute(userId, reason),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin', 'users'] })
      setBanModal(null)
      setBanReason('')
    },
  })

  const proMutation = useMutation({
    mutationFn: ({ userId, days }: { userId: string; days: number }) =>
      deps.grantPro.execute(userId, days),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin', 'users'] })
      setProModal(null)
    },
  })

  const verifyMutation = useMutation({
    mutationFn: (userId: string) => deps.verifyUser.execute(userId),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin', 'users'] }),
  })

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault()
    setSearch(searchInput)
    setPage(1)
  }

  return (
    <div className="space-y-6">
          {/* Header */}
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-2xl font-bold text-zinc-900">Usuarios</h1>
              <p className="text-sm text-zinc-500 mt-0.5">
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
          <div className="bg-white rounded-2xl border border-zinc-100 overflow-hidden">
            {isLoading ? (
              <div className="py-20"><Spinner /></div>
            ) : !data?.data.length ? (
              <EmptyState icon="👥" title="Sin usuarios" description="No se encontraron resultados" />
            ) : (
              <table className="w-full">
                <thead>
                  <tr className="border-b border-zinc-100">
                    {['Usuario', 'Tipo', 'Intereses', 'Estado', 'Registro', 'Acciones'].map((h) => (
                      <th key={h} className="px-4 py-3 text-left text-xs font-semibold text-zinc-500 uppercase tracking-wide">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-50">
                  {data.data.map((user) => (
                    <tr key={user.id} className="hover:bg-zinc-50 transition-colors">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          <Avatar src={user.avatarUrl} displayName={user.displayName} size="sm" />
                          <div>
                            <p className="text-sm font-medium text-zinc-900">{user.displayName}</p>
                            <p className="text-xs text-zinc-400">@{user.username ?? 'sin username'}</p>
                          </div>
                        </div>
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
                          {user.verified && <Badge variant="success">✓ Verificado</Badge>}
                          {user.isPro() && <Badge variant="warning">⭐ Pro</Badge>}
                          {!user.onboardingCompleted && <Badge variant="warning">Onboarding pendiente</Badge>}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <p className="text-xs text-zinc-400">
                          {new Date(user.createdAt).toLocaleDateString('es-CO')}
                        </p>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-1">
                          {!user.verified && (
                            <button
                              onClick={() => verifyMutation.mutate(user.id)}
                              title="Verificar usuario"
                              className="p-1.5 rounded-lg hover:bg-teal-50 text-zinc-400 hover:text-teal-600 transition-colors"
                            >
                              <Shield className="w-4 h-4" />
                            </button>
                          )}
                          <button
                            onClick={() => { setProModal({ user }); setProDays(30) }}
                            title="Dar Pro"
                            className="p-1.5 rounded-lg hover:bg-amber-50 text-zinc-400 hover:text-amber-600 transition-colors"
                          >
                            <Star className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => { setBanModal({ user }); setBanReason('') }}
                            title="Banear usuario"
                            className="p-1.5 rounded-lg hover:bg-red-50 text-zinc-400 hover:text-red-600 transition-colors"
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
              <p className="text-sm text-zinc-500">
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
      </main>

      {/* Ban modal */}
      <Modal open={!!banModal} onClose={() => setBanModal(null)} title="Banear usuario">
        {banModal && (
          <div className="space-y-4 mt-3">
            <p className="text-sm text-zinc-600">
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
            <p className="text-sm text-zinc-600">
              Dar Pro a <strong>{proModal.user.displayName}</strong>
            </p>
            <div>
              <label className="text-sm font-medium text-zinc-700 block mb-2">Duración</label>
              <div className="flex gap-2">
                {[7, 30, 90, 365].map((d) => (
                  <button
                    key={d}
                    onClick={() => setProDays(d)}
                    className={`px-3 py-1.5 rounded-xl text-sm font-medium border transition-colors ${
                      proDays === d
                        ? 'bg-amber-500 text-white border-amber-500'
                        : 'bg-white text-zinc-600 border-zinc-200 hover:border-amber-300'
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
    </div>
  )
}
