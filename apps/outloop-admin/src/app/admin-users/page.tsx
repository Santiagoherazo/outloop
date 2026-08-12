'use client'

import { useState, useEffect } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { ShieldCheck, ShieldOff, Search, UserPlus } from 'lucide-react'
import { Avatar, Badge, Spinner, EmptyState, Modal, Button, Input } from '@outloop/ui'
import { createClient } from '@/shared/supabase/client'
import { SupabaseAdminRepository } from '@/modules/admin-users/infrastructure/SupabaseAdminRepository'
import { ListAdmins, SearchCandidateUsers, GrantAdmin, RevokeAdmin } from '@/modules/admin-users/application'

function useDeps() {
  const supabase = createClient()
  const repo = new SupabaseAdminRepository(supabase)
  return {
    listAdmins: new ListAdmins(repo),
    searchUsers: new SearchCandidateUsers(repo),
    grantAdmin: new GrantAdmin(repo),
    revokeAdmin: new RevokeAdmin(repo),
  }
}

export default function AdminUsersPage() {
  const deps = useDeps()
  const qc = useQueryClient()
  const [currentUserId, setCurrentUserId] = useState<string | null>(null)
  const [searchOpen, setSearchOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [error, setError] = useState('')
  const [confirmRevoke, setConfirmRevoke] = useState<{ userId: string; name: string } | null>(null)

  useEffect(() => {
    createClient().auth.getUser().then(({ data }) => setCurrentUserId(data.user?.id ?? null))
  }, [])

  const { data: admins, isLoading } = useQuery({
    queryKey: ['admin', 'admin-users'],
    queryFn: () => deps.listAdmins.execute(),
  })

  const { data: candidates, isFetching: searching } = useQuery({
    queryKey: ['admin', 'admin-users', 'search', query],
    queryFn: () => deps.searchUsers.execute(query),
    enabled: query.trim().length >= 2,
  })

  const grant = useMutation({
    mutationFn: (userId: string) => deps.grantAdmin.execute(userId, currentUserId as string),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin', 'admin-users'] })
      setSearchOpen(false)
      setQuery('')
      setError('')
    },
    onError: (err: Error) => setError(err.message),
  })

  const revoke = useMutation({
    mutationFn: (userId: string) => deps.revokeAdmin.execute(userId),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin', 'admin-users'] })
      setConfirmRevoke(null)
    },
    onError: (err: Error) => {
      setConfirmRevoke(null)
      setError(err.message)
    },
  })

  return (
    <>
      <div className="space-y-6">
        <div className="flex items-start justify-between">
          <div>
            <h1 className="text-2xl font-bold text-mist-050">Administradores</h1>
            <p className="text-sm text-mist-500 mt-0.5">
              Quién tiene acceso a este panel. Solo un admin puede otorgar o revocar el rol a otra persona.
            </p>
          </div>
          <Button onClick={() => { setSearchOpen(true); setError('') }} className="gap-1.5 shrink-0">
            <UserPlus className="w-4 h-4" /> Agregar admin
          </Button>
        </div>

        {error && !searchOpen && (
          <div className="bg-live-500/10 border border-live-500/30 rounded-xl px-4 py-3">
            <p className="text-xs text-red-600">{error}</p>
          </div>
        )}

        {isLoading ? (
          <div className="py-20"><Spinner /></div>
        ) : !admins?.length ? (
          <EmptyState icon="🛡️" title="Sin administradores" description="Esto no debería pasar — revisa el bootstrap en setup.sql" />
        ) : (
          <div className="bg-ink-900 rounded-2xl border border-ink-800 divide-y divide-ink-800">
            {admins.map((admin) => (
              <div key={admin.userId} className="flex items-center gap-3 p-4">
                <Avatar displayName={admin.displayName} src={admin.avatarUrl} size="md" />
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold text-mist-050 flex items-center gap-1.5">
                    {admin.displayName}
                    {admin.userId === currentUserId && <Badge variant="default">Tú</Badge>}
                  </p>
                  <p className="text-xs text-mist-500">
                    {admin.username ? `@${admin.username} · ` : ''}
                    admin desde {new Date(admin.createdAt).toLocaleDateString('es-CO')}
                    {admin.grantedByName && ` · otorgado por ${admin.grantedByName}`}
                  </p>
                </div>
                <button
                  onClick={() => setConfirmRevoke({ userId: admin.userId, name: admin.displayName })}
                  disabled={admins.length <= 1}
                  title={admins.length <= 1 ? 'No puedes quitar al último administrador' : 'Quitar admin'}
                  className="flex items-center gap-1.5 text-xs font-medium text-mist-500 hover:text-red-600 disabled:opacity-30 disabled:hover:text-mist-500 disabled:cursor-not-allowed transition-colors px-2 py-1"
                >
                  <ShieldOff className="w-3.5 h-3.5" /> Quitar
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Buscar y agregar admin */}
      <Modal open={searchOpen} onClose={() => setSearchOpen(false)} title="Otorgar rol de administrador">
        <div className="space-y-3">
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar por nombre o username..."
            leftIcon={<Search className="w-4 h-4" />}
            autoFocus
          />

          {error && <p className="text-xs text-live-500">{error}</p>}

          {searching && <div className="py-6"><Spinner /></div>}

          {!searching && query.trim().length >= 2 && candidates?.length === 0 && (
            <p className="text-xs text-mist-500 text-center py-4">Sin resultados para &quot;{query}&quot;</p>
          )}

          <div className="space-y-1 max-h-72 overflow-y-auto">
            {candidates?.map((c) => {
              const alreadyAdmin = admins?.some(a => a.userId === c.id)
              return (
                <button
                  key={c.id}
                  onClick={() => !alreadyAdmin && grant.mutate(c.id)}
                  disabled={alreadyAdmin || grant.isPending}
                  className="w-full flex items-center gap-3 p-2.5 rounded-xl hover:bg-ink-950 disabled:opacity-50 disabled:cursor-not-allowed transition-colors text-left"
                >
                  <Avatar displayName={c.displayName} src={c.avatarUrl} size="sm" />
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-mist-050">{c.displayName}</p>
                    {c.username && <p className="text-xs text-mist-500">@{c.username}</p>}
                  </div>
                  {alreadyAdmin ? (
                    <Badge variant="default">Ya es admin</Badge>
                  ) : (
                    <ShieldCheck className="w-4 h-4 text-brand-400" />
                  )}
                </button>
              )
            })}
          </div>
        </div>
      </Modal>

      {/* Confirmar revocación */}
      <Modal open={!!confirmRevoke} onClose={() => setConfirmRevoke(null)} title="Quitar administrador">
        <div className="space-y-4">
          <p className="text-sm text-mist-300">
            ¿Quitarle el acceso al panel admin a <span className="font-semibold text-mist-050">{confirmRevoke?.name}</span>?
            Va a perder acceso inmediatamente.
          </p>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setConfirmRevoke(null)}>Cancelar</Button>
            <Button
              variant="danger"
              loading={revoke.isPending}
              onClick={() => confirmRevoke && revoke.mutate(confirmRevoke.userId)}
            >
              Quitar acceso
            </Button>
          </div>
        </div>
      </Modal>
    </>
  )
}
