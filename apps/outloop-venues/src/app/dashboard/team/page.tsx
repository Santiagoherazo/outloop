'use client'

import { useState } from 'react'
import { UserPlus, Trash2, Clock } from 'lucide-react'
import { Button, Input, Modal, Badge, Spinner, EmptyState } from '@outloop/ui'
import { useCurrentUser } from '@/lib/hooks/useAuth'
import { useMyVenue, useMembers, useRemoveMember } from '@/lib/hooks/useDashboard'
import { QueryError } from '@/shared/components/QueryError'
import { ConfirmDialog } from '@/shared/components/ConfirmDialog'

export default function TeamPage() {
  const { userId } = useCurrentUser()
  const { data: venue } = useMyVenue(userId)
  const { data: members = [], isLoading, isError, refetch } = useMembers(venue?.id)
  const remove = useRemoveMember(venue?.id)

  const [showInvite, setShowInvite] = useState(false)
  const [email, setEmail] = useState('')
  const [inviting, setInviting] = useState(false)
  const [formError, setFormError] = useState('')
  const [confirmingRemove, setConfirmingRemove] = useState<string | null>(null)

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault()
    setFormError('')
    setInviting(true)
    try {
      const res = await fetch('/api/invite-member', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, venueId: venue?.id }),
      })
      const body = await res.json()
      if (!res.ok) throw new Error(body.error ?? 'No se pudo invitar')
      setShowInvite(false)
      setEmail('')
      refetch()
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'No se pudo invitar')
    } finally {
      setInviting(false)
    }
  }

  const isOwner = venue?.myRole === 'owner'

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold text-mist-050">Equipo</h1>
          <p className="text-sm text-mist-500 mt-0.5">Quién puede administrar este negocio.</p>
        </div>
        {isOwner && (
          <Button onClick={() => setShowInvite(true)} size="sm" className="gap-1.5">
            <UserPlus className="w-4 h-4" /> Invitar
          </Button>
        )}
      </div>

      {isLoading && <div className="flex justify-center py-16"><Spinner size="lg" /></div>}
      {isError && <QueryError what="tu equipo" onRetry={refetch} />}

      {!isLoading && !isError && members.length === 0 && (
        <EmptyState icon="👥" title="Sos el único administrador" />
      )}

      <div className="space-y-2">
        {members.map((m) => (
          <div key={m.id} className="bg-ink-900 rounded-2xl border border-ink-800 p-4 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-sm text-mist-050 truncate">{m.email}</p>
              <div className="flex items-center gap-2 mt-1">
                <Badge variant={m.role === 'owner' ? 'success' : 'default'}>{m.role === 'owner' ? 'Dueño' : 'Staff'}</Badge>
                {!m.acceptedAt && (
                  <Badge variant="warning"><Clock className="w-2.5 h-2.5 mr-1 inline" />Invitación pendiente</Badge>
                )}
              </div>
            </div>
            {isOwner && m.role !== 'owner' && (
              <button
                onClick={() => setConfirmingRemove(m.id)}
                aria-label={`Quitar a ${m.email}`}
                className="p-1.5 rounded-lg hover:bg-ink-800 text-mist-500 hover:text-live-500 transition-colors shrink-0"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        ))}
      </div>

      <Modal open={showInvite} onClose={() => { setShowInvite(false); setEmail('') }} title="Invitar al equipo">
        <form onSubmit={handleInvite} className="space-y-4">
          <p className="text-sm text-mist-500">
            Le mandamos un correo de invitación — puede entrar a administrar este negocio en cuanto defina su contraseña.
          </p>
          <Input label="Correo" type="email" value={email} onChange={e => setEmail(e.target.value)} required />
          {formError && <p className="text-xs text-live-500">{formError}</p>}
          <Button type="submit" loading={inviting} fullWidth>Enviar invitación</Button>
        </form>
      </Modal>

      {confirmingRemove && (
        <ConfirmDialog
          title="Quitar del equipo"
          message="Esta persona dejará de poder administrar el negocio de inmediato."
          confirmLabel="Quitar"
          danger
          onConfirm={() => { remove.mutate(confirmingRemove); setConfirmingRemove(null) }}
          onCancel={() => setConfirmingRemove(null)}
        />
      )}
    </div>
  )
}
