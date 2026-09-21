'use client'

import { use, useState } from 'react'
import Link from 'next/link'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import {
  ArrowLeft, Ban, ShieldCheck, UserX, UserCheck,
  Clock, Flag, ExternalLink,
} from 'lucide-react'
import { Avatar, Badge, Button, Spinner, Modal, EmptyState } from '@outloop/ui'
import { createClient } from '@/shared/supabase/client'
import { SupabaseUserRepository } from '@/modules/users/infrastructure/SupabaseUserRepository'
import { BanUser, VerifyUser, DeactivateUser, ReactivateUser } from '@/modules/users/application'
import { useCurrentAdmin } from '@/shared/hooks/useCurrentAdmin'

const ACTION_LABEL: Record<string, string> = {
  banned: 'Baneado',
  verified: 'Verificado',
  pro_granted: 'Pro otorgado',
  pro_revoked: 'Pro revocado',
  deactivated: 'Desactivado',
  reactivated: 'Reactivado',
  real_estate_agent_granted: 'Agente inmobiliario otorgado',
  real_estate_agent_revoked: 'Agente inmobiliario revocado',
}

function useDeps() {
  const supabase = createClient()
  const repo = new SupabaseUserRepository(supabase)
  return {
    supabase,
    ban: new BanUser(repo),
    verify: new VerifyUser(repo),
    deactivate: new DeactivateUser(repo),
    reactivate: new ReactivateUser(repo),
  }
}

export default function UserDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params)
  const deps = useDeps()
  const { admin } = useCurrentAdmin()
  const qc = useQueryClient()

  const { data: profile, isLoading: loadingProfile } = useQuery({
    queryKey: ['admin', 'user-detail', id],
    queryFn: async () => {
      const { data, error } = await deps.supabase.from('profiles').select('*').eq('id', id).single()
      if (error) throw new Error(error.message)
      return data
    },
  })

  const { data: history = [] } = useQuery({
    queryKey: ['admin', 'user-history', id],
    queryFn: async () => {
      const { data } = await deps.supabase
        .from('user_status_history').select('*')
        .eq('user_id', id).order('created_at', { ascending: false })
      return data ?? []
    },
  })

  const { data: reportsReceived = [] } = useQuery({
    queryKey: ['admin', 'user-reports-received', id],
    queryFn: async () => {
      const { data } = await deps.supabase
        .from('reports').select('id, reason, status, created_at, reporter:profiles!reports_reporter_id_fkey(display_name)')
        .eq('target_id', id).order('created_at', { ascending: false }).limit(20)
      return data ?? []
    },
  })

  const [banModal, setBanModal] = useState(false)
  const [banReason, setBanReason] = useState('')
  const [actionError, setActionError] = useState('')

  const invalidateAll = () => {
    qc.invalidateQueries({ queryKey: ['admin', 'user-detail', id] })
    qc.invalidateQueries({ queryKey: ['admin', 'user-history', id] })
  }

  const banMut = useMutation({
    mutationFn: (reason: string) => deps.ban.execute(id, reason, admin?.id ?? null),
    onSuccess: () => { setBanModal(false); setBanReason(''); setActionError(''); invalidateAll() },
    onError: (err: Error) => setActionError(err.message),
  })
  const verifyMut = useMutation({
    mutationFn: () => deps.verify.execute(id, admin?.id ?? null),
    onSuccess: invalidateAll,
    onError: (err: Error) => setActionError(err.message),
  })
  const deactivateMut = useMutation({
    mutationFn: () => deps.deactivate.execute(id, 'Desactivado por un admin', admin?.id ?? null),
    onSuccess: invalidateAll,
    onError: (err: Error) => setActionError(err.message),
  })
  const reactivateMut = useMutation({
    mutationFn: () => deps.reactivate.execute(id, admin?.id ?? null),
    onSuccess: invalidateAll,
    onError: (err: Error) => setActionError(err.message),
  })

  if (loadingProfile) return <div className="flex justify-center py-20"><Spinner size="lg" /></div>
  if (!profile) return <EmptyState icon="🚫" title="Usuario no encontrado" />

  return (
    <div className="space-y-6 max-w-3xl">
      <Link href="/users" className="inline-flex items-center gap-1.5 text-sm text-mist-500 hover:text-mist-300">
        <ArrowLeft className="w-4 h-4" /> Volver a usuarios
      </Link>

      <div className="bg-ink-900 rounded-2xl border border-ink-800 p-5">
        <div className="flex items-start justify-between gap-4 flex-wrap">
          <div className="flex items-center gap-3">
            <Avatar src={profile.avatar_url ?? undefined} displayName={profile.display_name} size="lg" />
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-lg font-semibold text-mist-050">{profile.display_name}</h1>
                {profile.verified && <Badge variant="info">Verificado</Badge>}
                {profile.banned && <Badge variant="danger">Baneado</Badge>}
                {profile.deactivated && <Badge variant="default">Desactivado</Badge>}
                {profile.pro_until && new Date(profile.pro_until) > new Date() && <Badge variant="success">Pro</Badge>}
              </div>
              {profile.username && <p className="text-sm text-mist-500">@{profile.username}</p>}
              {profile.banned && profile.ban_reason && (
                <p className="text-xs text-live-500 mt-1">Motivo del ban: {profile.ban_reason}</p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            {!profile.verified && (
              <Button size="sm" variant="secondary" onClick={() => verifyMut.mutate()} loading={verifyMut.isPending}>
                <ShieldCheck className="w-3.5 h-3.5 mr-1" /> Verificar
              </Button>
            )}
            {profile.deactivated ? (
              <Button size="sm" variant="secondary" onClick={() => reactivateMut.mutate()} loading={reactivateMut.isPending}>
                <UserCheck className="w-3.5 h-3.5 mr-1" /> Reactivar
              </Button>
            ) : (
              <Button size="sm" variant="secondary" onClick={() => deactivateMut.mutate()} loading={deactivateMut.isPending}>
                <UserX className="w-3.5 h-3.5 mr-1" /> Desactivar
              </Button>
            )}
            {!profile.banned && (
              <Button size="sm" variant="danger" onClick={() => setBanModal(true)}>
                <Ban className="w-3.5 h-3.5 mr-1" /> Banear
              </Button>
            )}
          </div>
        </div>
        {actionError && <p className="text-xs text-live-500 mt-3">{actionError}</p>}
      </div>

      {/* Reportes recibidos — la señal más directa para decidir si banear */}
      <div className="bg-ink-900 rounded-2xl border border-ink-800 p-5">
        <h2 className="text-sm font-semibold text-mist-050 mb-3 flex items-center gap-1.5">
          <Flag className="w-4 h-4 text-mist-500" /> Reportes recibidos ({reportsReceived.length})
        </h2>
        {reportsReceived.length === 0 ? (
          <p className="text-xs text-mist-500">Sin reportes.</p>
        ) : (
          <div className="space-y-2">
            {reportsReceived.map((r) => {
              const reporter = Array.isArray(r.reporter) ? r.reporter[0] : r.reporter
              return (
                <div key={r.id} className="flex items-center justify-between text-xs bg-ink-800/50 rounded-xl px-3 py-2">
                  <div>
                    <span className="text-mist-300">{r.reason}</span>
                    {reporter && <span className="text-mist-500"> — reportado por {reporter.display_name}</span>}
                  </div>
                  <Badge variant={r.status === 'pending' ? 'warning' : r.status === 'dismissed' ? 'default' : 'success'}>
                    {r.status}
                  </Badge>
                </div>
              )
            })}
            <Link href="/reports" className="inline-flex items-center gap-1 text-xs text-brand-400 hover:underline pt-1">
              Ver en la cola de reportes <ExternalLink className="w-3 h-3" />
            </Link>
          </div>
        )}
      </div>

      {/* Historial de sanciones — antes se guardaba pero nunca se mostraba */}
      <div className="bg-ink-900 rounded-2xl border border-ink-800 p-5">
        <h2 className="text-sm font-semibold text-mist-050 mb-3 flex items-center gap-1.5">
          <Clock className="w-4 h-4 text-mist-500" /> Historial ({history.length})
        </h2>
        {history.length === 0 ? (
          <p className="text-xs text-mist-500">Sin acciones registradas todavía.</p>
        ) : (
          <div className="space-y-2">
            {history.map((h) => (
              <div key={h.id} className="flex items-start justify-between text-xs bg-ink-800/50 rounded-xl px-3 py-2 gap-3">
                <div>
                  <span className="font-medium text-mist-300">{ACTION_LABEL[h.action] ?? h.action}</span>
                  {h.reason && <span className="text-mist-500"> — {h.reason}</span>}
                </div>
                <span className="text-mist-500 shrink-0">
                  {new Date(h.created_at).toLocaleDateString('es-CO', { day: '2-digit', month: 'short', year: 'numeric' })}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      <Modal open={banModal} onClose={() => setBanModal(false)} title={`Banear a ${profile.display_name}`}>
        <div className="space-y-4">
          <textarea
            value={banReason}
            onChange={(e) => setBanReason(e.target.value)}
            rows={3}
            placeholder="Motivo del ban (mínimo 5 caracteres, lo va a ver en su historial)"
            className="w-full text-sm rounded-xl border border-ink-700 p-2.5 bg-ink-900 focus:outline-none focus:ring-2 focus:ring-live-500"
          />
          {actionError && <p className="text-xs text-live-500">{actionError}</p>}
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setBanModal(false)}>Cancelar</Button>
            <Button variant="danger" onClick={() => banMut.mutate(banReason)} loading={banMut.isPending}>
              Banear
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  )
}
