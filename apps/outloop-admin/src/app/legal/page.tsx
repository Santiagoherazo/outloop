'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { Scale, Plus, Download, ShieldAlert, ExternalLink } from 'lucide-react'
import { Badge, Button, Spinner, EmptyState, Modal, Input } from '@outloop/ui'
import { createClient } from '@/shared/supabase/client'
import { useCurrentAdmin } from '@/shared/hooks/useCurrentAdmin'

type RequestType = 'preservation' | 'disclosure' | 'emergency'

interface LegalRequest {
  id: string
  target_user_id: string | null
  request_type: RequestType
  authority: string
  reference_code: string | null
  received_at: string
  responded_at: string | null
  response_note: string | null
  user_notified: boolean
  target: { id: string; display_name: string } | null
}

const TYPE_LABEL: Record<RequestType, string> = {
  preservation: 'Preservación',
  disclosure: 'Entrega de información',
  emergency: 'Emergencia',
}

const TYPE_VARIANT: Record<RequestType, 'info' | 'warning' | 'danger'> = {
  preservation: 'info',
  disclosure: 'warning',
  emergency: 'danger',
}

export default function LegalPage() {
  const qc = useQueryClient()
  const { admin } = useCurrentAdmin()

  const { data: requests = [], isLoading } = useQuery({
    queryKey: ['admin', 'legal-requests'],
    queryFn: async () => {
      const supabase = createClient()
      const { data, error } = await supabase
        .from('legal_requests')
        .select('*, target:profiles!legal_requests_target_user_id_fkey(id, display_name)')
        .order('received_at', { ascending: false })
      if (error) throw new Error(error.message)
      return (data ?? []) as unknown as LegalRequest[]
    },
  })

  const [newModal, setNewModal] = useState(false)
  const [form, setForm] = useState({ authority: '', referenceCode: '', requestType: 'preservation' as RequestType, targetUserId: '' })
  const [error, setError] = useState('')
  const [exporting, setExporting] = useState<string | null>(null)

  const createMut = useMutation({
    mutationFn: async () => {
      const supabase = createClient()
      const { error: insertError } = await supabase.from('legal_requests').insert({
        authority: form.authority.trim(),
        reference_code: form.referenceCode.trim() || null,
        request_type: form.requestType,
        target_user_id: form.targetUserId.trim() || null,
        handled_by: admin?.id ?? null,
      })
      if (insertError) throw new Error(insertError.message)
    },
    onSuccess: () => {
      setNewModal(false)
      setForm({ authority: '', referenceCode: '', requestType: 'preservation', targetUserId: '' })
      setError('')
      qc.invalidateQueries({ queryKey: ['admin', 'legal-requests'] })
    },
    onError: (err: Error) => setError(err.message),
  })

  const toggleHold = useMutation({
    mutationFn: async ({ userId, hold }: { userId: string; hold: boolean }) => {
      const supabase = createClient()
      const { error: updateError } = await supabase
        .from('profiles')
        .update({ legal_hold: hold, legal_hold_reason: hold ? 'Proceso legal en curso' : null })
        .eq('id', userId)
      if (updateError) throw new Error(updateError.message)
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin', 'legal-requests'] }),
    onError: (err: Error) => setError(err.message),
  })

  const handleExport = async (req: LegalRequest) => {
    if (!req.target_user_id) return
    setExporting(req.id)
    setError('')
    try {
      const res = await fetch('/api/legal-export', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: req.target_user_id, legalRequestId: req.id }),
      })
      if (!res.ok) {
        const body = await res.json().catch(() => ({}))
        throw new Error(body.error ?? 'No se pudo exportar')
      }
      const blob = await res.blob()
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `outloop-legal-export-${req.target_user_id}.json`
      document.body.appendChild(a)
      a.click()
      document.body.removeChild(a)
      URL.revokeObjectURL(url)
      qc.invalidateQueries({ queryKey: ['admin', 'legal-requests'] })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo exportar')
    } finally {
      setExporting(null)
    }
  }

  return (
    <div className="space-y-6 max-w-4xl">
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div>
          <h1 className="text-2xl font-bold text-mist-050 flex items-center gap-2">
            <Scale className="w-6 h-6 text-mist-500" /> Solicitudes legales
          </h1>
          <p className="text-sm text-mist-500 mt-0.5 max-w-xl">
            Registro de pedidos de autoridades. Solo responder a solicitudes en membrete oficial
            desde un correo de gobierno verificado — nunca a un email suelto que dice ser policía.
          </p>
        </div>
        <Button onClick={() => setNewModal(true)} size="sm" className="gap-1.5">
          <Plus className="w-4 h-4" /> Registrar solicitud
        </Button>
      </div>

      {error && <p className="text-xs text-live-500">{error}</p>}

      {isLoading ? (
        <div className="flex justify-center py-16"><Spinner size="lg" /></div>
      ) : requests.length === 0 ? (
        <EmptyState icon="⚖️" title="Sin solicitudes registradas" description="Cuando llegue un pedido de una autoridad, registralo acá para que quede constancia del proceso." />
      ) : (
        <div className="space-y-3">
          {requests.map((req) => (
            <div key={req.id} className="bg-ink-900 rounded-2xl border border-ink-800 p-4 space-y-3">
              <div className="flex items-start justify-between gap-3 flex-wrap">
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <Badge variant={TYPE_VARIANT[req.request_type]}>{TYPE_LABEL[req.request_type]}</Badge>
                    {req.responded_at
                      ? <Badge variant="success">Respondida</Badge>
                      : <Badge variant="default">Pendiente</Badge>}
                  </div>
                  <p className="text-sm font-medium text-mist-050 mt-1.5">{req.authority}</p>
                  {req.reference_code && <p className="text-xs text-mist-500">Ref: {req.reference_code}</p>}
                  <p className="text-[11px] text-mist-500 mt-1">
                    Recibida {new Date(req.received_at).toLocaleDateString('es-CO', { day: '2-digit', month: 'short', year: 'numeric' })}
                    {req.responded_at && ` · Respondida ${new Date(req.responded_at).toLocaleDateString('es-CO', { day: '2-digit', month: 'short', year: 'numeric' })}`}
                  </p>
                </div>

                {req.target && (
                  <Link href={`/users/${req.target.id}`} className="flex items-center gap-1 text-xs text-brand-400 hover:underline shrink-0">
                    {req.target.display_name} <ExternalLink className="w-3 h-3" />
                  </Link>
                )}
              </div>

              {req.target_user_id && (
                <div className="flex gap-2 flex-wrap pt-1 border-t border-ink-800">
                  <Button
                    size="sm" variant="secondary"
                    loading={exporting === req.id}
                    onClick={() => handleExport(req)}
                  >
                    <Download className="w-3.5 h-3.5 mr-1" /> Exportar datos del usuario
                  </Button>
                  <Button
                    size="sm" variant="secondary"
                    loading={toggleHold.isPending}
                    onClick={() => toggleHold.mutate({ userId: req.target_user_id!, hold: true })}
                  >
                    <ShieldAlert className="w-3.5 h-3.5 mr-1" /> Activar legal hold
                  </Button>
                  <Button
                    size="sm" variant="secondary"
                    loading={toggleHold.isPending}
                    onClick={() => toggleHold.mutate({ userId: req.target_user_id!, hold: false })}
                  >
                    Levantar hold
                  </Button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      <Modal open={newModal} onClose={() => setNewModal(false)} title="Registrar solicitud legal">
        <div className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-mist-300 mb-1.5">Tipo</label>
            <div className="grid grid-cols-3 gap-2">
              {(['preservation', 'disclosure', 'emergency'] as RequestType[]).map((t) => (
                <button
                  key={t} type="button"
                  onClick={() => setForm(f => ({ ...f, requestType: t }))}
                  className={`py-2 rounded-xl text-xs font-medium border transition-colors ${
                    form.requestType === t ? 'border-brand-500 bg-brand-500/10 text-brand-400' : 'border-ink-700 text-mist-500'
                  }`}
                >
                  {TYPE_LABEL[t]}
                </button>
              ))}
            </div>
          </div>
          <Input
            label="Autoridad solicitante"
            placeholder="Ej: Fiscalía General de la Nación"
            value={form.authority}
            onChange={(e) => setForm(f => ({ ...f, authority: e.target.value }))}
          />
          <Input
            label="Código de referencia (opcional)"
            placeholder="Número de radicado / orden"
            value={form.referenceCode}
            onChange={(e) => setForm(f => ({ ...f, referenceCode: e.target.value }))}
          />
          <Input
            label="ID del usuario afectado (opcional)"
            placeholder="UUID — dejar vacío si todavía no está identificado"
            value={form.targetUserId}
            onChange={(e) => setForm(f => ({ ...f, targetUserId: e.target.value }))}
          />
          {error && <p className="text-xs text-live-500">{error}</p>}
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setNewModal(false)}>Cancelar</Button>
            <Button onClick={() => createMut.mutate()} loading={createMut.isPending} disabled={!form.authority.trim()}>
              Registrar
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  )
}
