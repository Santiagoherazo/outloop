'use client'

import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { BadgeCheck, XCircle, Clock } from 'lucide-react'
import { Avatar, Button, Spinner, EmptyState, Modal } from '@outloop/ui'
import { createClient } from '@/shared/supabase/client'
import { useCurrentAdmin } from '@/shared/hooks/useCurrentAdmin'
import { SupabaseIdentityVerificationRepository } from '@/modules/identity-verification/infrastructure/SupabaseIdentityVerificationRepository'
import { ListPendingVerifications, ApproveVerification, RejectVerification, GetVerificationSelfieUrl } from '@/modules/identity-verification/application'
import { SupabaseUserRepository } from '@/modules/users/infrastructure/SupabaseUserRepository'
import type { VerificationRequest } from '@/modules/identity-verification/domain'

function useDeps() {
  const supabase = createClient()
  const verificationRepo = new SupabaseIdentityVerificationRepository(supabase)
  const userRepo = new SupabaseUserRepository(supabase)
  return {
    listPending: new ListPendingVerifications(verificationRepo),
    approve: new ApproveVerification(verificationRepo, userRepo),
    reject: new RejectVerification(verificationRepo),
    getSelfieUrl: new GetVerificationSelfieUrl(verificationRepo),
  }
}

export default function VerificationsPage() {
  const deps = useDeps()
  const { admin } = useCurrentAdmin()
  const qc = useQueryClient()

  const { data: requests = [], isLoading } = useQuery({
    queryKey: ['admin', 'verifications'],
    queryFn: () => deps.listPending.execute(),
  })

  const [viewing, setViewing] = useState<VerificationRequest | null>(null)
  const [selfieUrl, setSelfieUrl] = useState('')
  const [loadingSelfie, setLoadingSelfie] = useState(false)
  const [rejectModal, setRejectModal] = useState<VerificationRequest | null>(null)
  const [rejectReason, setRejectReason] = useState('')
  const [actionError, setActionError] = useState('')

  const openViewer = async (req: VerificationRequest) => {
    setViewing(req)
    setSelfieUrl('')
    if (!req.selfiePath) return
    setLoadingSelfie(true)
    try {
      const url = await deps.getSelfieUrl.execute(req.selfiePath)
      setSelfieUrl(url)
    } catch {
      setActionError('No se pudo cargar la selfie')
    } finally {
      setLoadingSelfie(false)
    }
  }

  const approveMut = useMutation({
    mutationFn: (id: string) => deps.approve.execute(id, admin?.id ?? ''),
    onSuccess: () => {
      setActionError('')
      setViewing(null)
      qc.invalidateQueries({ queryKey: ['admin', 'verifications'] })
    },
    onError: (err: Error) => setActionError(err.message),
  })

  const rejectMut = useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) => deps.reject.execute(id, admin?.id ?? '', reason),
    onSuccess: () => {
      setRejectModal(null)
      setRejectReason('')
      setViewing(null)
      qc.invalidateQueries({ queryKey: ['admin', 'verifications'] })
    },
    onError: (err: Error) => setActionError(err.message),
  })

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-mist-050">Verificación de identidad</h1>
        <p className="text-sm text-mist-500 mt-0.5">
          Selfies pendientes de revisión — al aprobar, el usuario queda verificado (check azul) automáticamente.
        </p>
      </div>

      {isLoading ? (
        <div className="flex justify-center py-16"><Spinner size="lg" /></div>
      ) : requests.length === 0 ? (
        <EmptyState icon="🪪" title="No hay solicitudes pendientes" description="La cola de verificación está al día." />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {requests.map((req) => (
            <button
              key={req.id}
              onClick={() => openViewer(req)}
              className="bg-ink-900 rounded-2xl border border-ink-800 p-4 text-left hover:border-brand-500/40 transition-colors"
            >
              <div className="flex items-center gap-3">
                <Avatar src={req.userAvatarUrl ?? undefined} displayName={req.userDisplayName} size="md" />
                <div className="min-w-0">
                  <p className="text-sm font-medium text-mist-050 truncate">{req.userDisplayName}</p>
                  {req.userUsername && <p className="text-xs text-mist-500 truncate">@{req.userUsername}</p>}
                </div>
              </div>
              <div className="flex items-center gap-1.5 mt-3 text-[11px] text-mist-500">
                <Clock className="w-3 h-3" />
                Enviada {new Date(req.submittedAt).toLocaleDateString('es-CO', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}
              </div>
            </button>
          ))}
        </div>
      )}

      <Modal open={!!viewing} onClose={() => setViewing(null)} title={viewing ? `Revisar — ${viewing.userDisplayName}` : ''}>
        {viewing && (
          <div className="space-y-4">
            <div className="rounded-2xl overflow-hidden bg-ink-800 aspect-square flex items-center justify-center">
              {loadingSelfie ? (
                <Spinner />
              ) : selfieUrl ? (
                // eslint-disable-next-line @next/next/no-img-element -- URL firmada temporal, no vale la pena el pipeline de next/image para esto
                <img src={selfieUrl} alt={`Selfie de ${viewing.userDisplayName}`} className="w-full h-full object-cover" />
              ) : (
                <p className="text-xs text-mist-500">No se pudo cargar la imagen</p>
              )}
            </div>

            {actionError && <p className="text-xs text-live-500">{actionError}</p>}

            <div className="flex gap-2">
              <Button
                variant="secondary"
                onClick={() => { setRejectModal(viewing); setRejectReason(''); }}
                fullWidth
              >
                <XCircle className="w-4 h-4 mr-1.5" /> Rechazar
              </Button>
              <Button
                onClick={() => approveMut.mutate(viewing.id)}
                loading={approveMut.isPending}
                fullWidth
              >
                <BadgeCheck className="w-4 h-4 mr-1.5" /> Aprobar
              </Button>
            </div>
          </div>
        )}
      </Modal>

      <Modal open={!!rejectModal} onClose={() => setRejectModal(null)} title="Rechazar solicitud">
        <div className="space-y-4">
          <p className="text-sm text-mist-500">
            El usuario va a ver este motivo — sé específico para que sepa qué corregir si quiere volver a intentar.
          </p>
          <textarea
            value={rejectReason}
            onChange={(e) => setRejectReason(e.target.value)}
            rows={3}
            placeholder="Ej: la foto está borrosa, no se ve tu cara con claridad."
            className="w-full text-sm rounded-xl border border-ink-700 p-2.5 bg-ink-900 focus:outline-none focus:ring-2 focus:ring-brand-500"
          />
          {actionError && <p className="text-xs text-live-500">{actionError}</p>}
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setRejectModal(null)}>Cancelar</Button>
            <Button
              variant="danger"
              onClick={() => rejectModal && rejectMut.mutate({ id: rejectModal.id, reason: rejectReason })}
              loading={rejectMut.isPending}
            >
              Rechazar
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  )
}
