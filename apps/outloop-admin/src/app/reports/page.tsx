'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { CheckCircle, XCircle, ChevronLeft, ChevronRight, Eye, MapPin, Ban, UserX, ExternalLink } from 'lucide-react'
import { Badge, Avatar, Button, Spinner, EmptyState, Modal } from '@outloop/ui'
import { createClient } from '@/shared/supabase/client'
import { useCurrentAdmin } from '@/shared/hooks/useCurrentAdmin'
import { SupabaseUserRepository } from '@/modules/users/infrastructure/SupabaseUserRepository'
import { BanUser, DeactivateUser } from '@/modules/users/application'

type ReportStatus = 'pending' | 'reviewed' | 'dismissed'
type ReportReason =
  | 'harassment' | 'inappropriate_content' | 'fake_profile'
  | 'scam' | 'spam' | 'safety_concern' | 'other'

// Espejo de REPORT_REASON_META en apps/outloop-app/src/types/index.ts —
// duplicado a propósito (son apps separadas, sin un paquete de
// vocabulario compartido todavía) pero debe mantenerse igual a mano
// si se agrega/renombra un motivo ahí.
const REASON_META: Record<ReportReason, { label: string; emoji: string }> = {
  harassment:            { label: 'Acoso o comportamiento abusivo', emoji: '🚫' },
  inappropriate_content: { label: 'Contenido inapropiado', emoji: '🔞' },
  fake_profile:          { label: 'Perfil falso o suplantación', emoji: '🎭' },
  scam:                  { label: 'Estafa o fraude', emoji: '💸' },
  spam:                  { label: 'Spam o publicidad no deseada', emoji: '📢' },
  safety_concern:        { label: 'Inseguridad / riesgo físico', emoji: '⚠️' },
  other:                 { label: 'Otro motivo', emoji: '💬' },
}

function reasonMeta(reason: string) {
  return REASON_META[reason as ReportReason] ?? { label: reason, emoji: '💬' }
}

interface Report {
  id: string
  reporter_id: string
  target_id: string
  pin_id: string | null
  reason: string
  details: string | null
  status: ReportStatus
  reviewed_at: string | null
  resolution_note: string | null
  created_at: string
  reporter: { id: string; display_name: string; avatar_url: string | null } | null
  target: { id: string; display_name: string; avatar_url: string | null } | null
  pin: { id: string; title: string } | null
}

const STATUS_FILTER: { value: ReportStatus | ''; label: string }[] = [
  { value: '', label: 'Todos' },
  { value: 'pending', label: 'Pendientes' },
  { value: 'reviewed', label: 'Revisados' },
  { value: 'dismissed', label: 'Descartados' },
]

const STATUS_VARIANT: Record<ReportStatus, 'danger' | 'success' | 'default'> = {
  pending: 'danger',
  reviewed: 'success',
  dismissed: 'default',
}

export default function ReportsPage() {
  const qc = useQueryClient()
  const { admin } = useCurrentAdmin()
  const [page, setPage] = useState(1)
  const [status, setStatus] = useState<ReportStatus | ''>('pending')
  const [detailReport, setDetailReport] = useState<Report | null>(null)
  const [note, setNote] = useState('')
  const LIMIT = 25

  const { data, isLoading } = useQuery({
    queryKey: ['admin', 'reports', page, status],
    queryFn: async () => {
      const supabase = createClient()
      let query = supabase
        .from('reports')
        .select(`
          id, reporter_id, target_id, pin_id, reason, details, status,
          reviewed_at, resolution_note, created_at,
          reporter:profiles!reports_reporter_id_fkey(id, display_name, avatar_url),
          target:profiles!reports_target_id_fkey(id, display_name, avatar_url),
          pin:pins(id, title)
        `, { count: 'exact' })
        .order('created_at', { ascending: false })
        .range((page - 1) * LIMIT, page * LIMIT - 1)

      if (status) query = query.eq('status', status)

      const { data, count, error } = await query
      if (error) throw new Error(error.message)
      return { data: data as unknown as Report[], total: count ?? 0 }
    },
    placeholderData: (p) => p,
  })

  // Cuántos reportes más tiene el mismo target (aparte del que se está
  // viendo) — ayuda a distinguir "un roce puntual" de "patrón
  // repetido", sin tener que ir a buscarlo a mano filtrando la tabla.
  const { data: priorReportsCount } = useQuery({
    queryKey: ['admin', 'reports', 'prior-count', detailReport?.target_id, detailReport?.id],
    enabled: !!detailReport,
    queryFn: async () => {
      const supabase = createClient()
      const { count, error } = await supabase
        .from('reports')
        .select('id', { count: 'exact', head: true })
        .eq('target_id', detailReport!.target_id)
        .neq('id', detailReport!.id)
      if (error) throw new Error(error.message)
      return count ?? 0
    },
  })

  const updateStatus = useMutation({
    mutationFn: async ({ id, newStatus, resolutionNote }: {
      id: string; newStatus: ReportStatus; resolutionNote?: string
    }) => {
      const supabase = createClient()
      const { error } = await supabase
        .from('reports')
        .update({
          status: newStatus,
          reviewed_by: admin?.id ?? null,
          reviewed_at: new Date().toISOString(),
          resolution_note: resolutionNote?.trim() || null,
        })
        .eq('id', id)
      if (error) throw new Error(error.message)
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin', 'reports'] })
      setDetailReport(null)
      setNote('')
    },
  })

  // Moderación directa desde acá — antes había que salir a /users a
  // buscar a la persona por nombre. Marca el reporte como "reviewed"
  // de una vez, con la acción tomada como nota de resolución.
  const [banModal, setBanModal] = useState<Report | null>(null)
  const [banReason, setBanReason] = useState('')
  const [moderationError, setModerationError] = useState('')

  const banMut = useMutation({
    mutationFn: async ({ userId, reason }: { userId: string; reason: string }) => {
      const supabase = createClient()
      const repo = new SupabaseUserRepository(supabase)
      await new BanUser(repo).execute(userId, reason, admin?.id ?? null)
    },
    onSuccess: () => {
      setModerationError('')
      const reportId = banModal?.id
      setBanModal(null)
      setBanReason('')
      if (reportId) updateStatus.mutate({ id: reportId, newStatus: 'reviewed', resolutionNote: `Usuario baneado: ${banReason}` })
    },
    onError: (err: Error) => setModerationError(err.message),
  })

  const deactivateMut = useMutation({
    mutationFn: async (userId: string) => {
      const supabase = createClient()
      const repo = new SupabaseUserRepository(supabase)
      await new DeactivateUser(repo).execute(userId, 'Desactivado desde un reporte', admin?.id ?? null)
    },
    onSuccess: () => {
      setModerationError('')
      if (detailReport) updateStatus.mutate({ id: detailReport.id, newStatus: 'reviewed', resolutionNote: 'Usuario desactivado' })
    },
    onError: (err: Error) => setModerationError(err.message),
  })

  const totalPages = Math.ceil((data?.total ?? 0) / LIMIT)

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-bold text-mist-050">Reportes</h1>
          <p className="text-sm text-mist-500 mt-0.5">
            {data?.total.toLocaleString('es-CO') ?? '—'} reportes en total
          </p>
        </div>
        <div className="flex gap-2 flex-wrap">
          {STATUS_FILTER.map(({ value, label }) => (
            <button
              key={label}
              onClick={() => { setStatus(value); setPage(1) }}
              className={`px-3 py-1.5 rounded-xl text-xs font-medium transition-colors ${
                status === value
                  ? 'bg-brand-500 text-white'
                  : 'bg-ink-900 border border-ink-700 text-mist-300 hover:border-brand-400'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Table */}
      <div className="bg-ink-900 rounded-2xl border border-ink-800 overflow-hidden">
        {isLoading ? (
          <div className="py-20"><Spinner /></div>
        ) : !data?.data.length ? (
          <EmptyState
            icon="🚩"
            title="Sin reportes"
            description={status === 'pending' ? 'No hay reportes pendientes por revisar' : 'No hay reportes con este filtro'}
          />
        ) : (
          <table className="w-full">
            <thead>
              <tr className="border-b border-ink-800">
                {['Reportado por', 'Usuario reportado', 'Razón', 'Estado', 'Fecha', 'Acciones'].map((h) => (
                  <th key={h} className="px-4 py-3 text-left text-xs font-semibold text-mist-500 uppercase tracking-wide">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-ink-800">
              {data.data.map((report) => (
                <tr
                  key={report.id}
                  className="hover:bg-ink-950 transition-colors cursor-pointer"
                  onClick={() => { setDetailReport(report); setNote(report.resolution_note ?? '') }}
                >
                  {/* Reporter */}
                  <td className="px-4 py-3">
                    {report.reporter ? (
                      <div className="flex items-center gap-2">
                        <Avatar
                          src={report.reporter.avatar_url}
                          displayName={report.reporter.display_name}
                          size="xs"
                        />
                        <span className="text-sm text-mist-300">{report.reporter.display_name}</span>
                      </div>
                    ) : <span className="text-xs text-mist-500">—</span>}
                  </td>

                  {/* Target */}
                  <td className="px-4 py-3">
                    {report.target ? (
                      <div className="flex items-center gap-2">
                        <Avatar
                          src={report.target.avatar_url}
                          displayName={report.target.display_name}
                          size="xs"
                        />
                        <span className="text-sm font-medium text-mist-050">{report.target.display_name}</span>
                      </div>
                    ) : <span className="text-xs text-mist-500">—</span>}
                  </td>

                  {/* Reason */}
                  <td className="px-4 py-3 max-w-[200px]">
                    <p className="text-sm text-mist-050 font-medium truncate">
                      {reasonMeta(report.reason).emoji} {reasonMeta(report.reason).label}
                    </p>
                    {report.details && (
                      <p className="text-xs text-mist-500 truncate mt-0.5">{report.details}</p>
                    )}
                  </td>

                  {/* Status */}
                  <td className="px-4 py-3">
                    <Badge variant={STATUS_VARIANT[report.status]}>
                      {report.status === 'pending' ? '⏳ Pendiente'
                        : report.status === 'reviewed' ? '✓ Revisado'
                        : '✕ Descartado'}
                    </Badge>
                  </td>

                  {/* Date */}
                  <td className="px-4 py-3">
                    <p className="text-xs text-mist-500">
                      {new Date(report.created_at).toLocaleDateString('es-CO', {
                        day: '2-digit', month: 'short', year: 'numeric',
                      })}
                    </p>
                  </td>

                  {/* Actions */}
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                      <button
                        onClick={() => { setDetailReport(report); setNote(report.resolution_note ?? '') }}
                        title="Ver detalle"
                        className="p-1.5 rounded-lg text-mist-500 hover:text-mist-300 hover:bg-ink-800 transition-colors"
                      >
                        <Eye className="w-4 h-4" />
                      </button>
                      {report.status === 'pending' && (
                        <>
                          <button
                            onClick={() => updateStatus.mutate({ id: report.id, newStatus: 'reviewed' })}
                            title="Marcar como revisado"
                            className="p-1.5 rounded-lg text-mist-500 hover:text-brand-400 hover:bg-brand-500/10 transition-colors"
                          >
                            <CheckCircle className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => updateStatus.mutate({ id: report.id, newStatus: 'dismissed' })}
                            title="Descartar reporte"
                            className="p-1.5 rounded-lg text-mist-500 hover:text-mist-300 hover:bg-ink-800 transition-colors"
                          >
                            <XCircle className="w-4 h-4" />
                          </button>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between">
          <p className="text-sm text-mist-500">
            Página {page} de {totalPages} · {data?.total} reportes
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
              disabled={page >= totalPages}
            >
              <ChevronRight className="w-4 h-4" />
            </Button>
          </div>
        </div>
      )}

      {/* Detalle */}
      <Modal
        open={!!detailReport}
        onClose={() => { setDetailReport(null); setNote('') }}
        title="Detalle del reporte"
      >
        {detailReport && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div className="bg-ink-950 rounded-xl p-3">
                <p className="text-[11px] text-mist-500 uppercase tracking-wide mb-1.5">Reportado por</p>
                {detailReport.reporter ? (
                  <div className="flex items-center gap-2">
                    <Avatar src={detailReport.reporter.avatar_url} displayName={detailReport.reporter.display_name} size="xs" />
                    <span className="text-sm text-mist-300">{detailReport.reporter.display_name}</span>
                  </div>
                ) : <span className="text-xs text-mist-500">—</span>}
              </div>
              <div className="bg-ink-950 rounded-xl p-3">
                <p className="text-[11px] text-mist-500 uppercase tracking-wide mb-1.5">Usuario reportado</p>
                {detailReport.target ? (
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Avatar src={detailReport.target.avatar_url} displayName={detailReport.target.display_name} size="xs" />
                      <span className="text-sm font-medium text-mist-050">{detailReport.target.display_name}</span>
                    </div>
                    <Link
                      href={`/users/${detailReport.target.id}`}
                      className="flex items-center gap-1 text-[11px] text-brand-400 hover:underline shrink-0"
                    >
                      Ver ficha completa <ExternalLink className="w-3 h-3" />
                    </Link>
                  </div>
                ) : <span className="text-xs text-mist-500">—</span>}
                {priorReportsCount !== undefined && priorReportsCount > 0 && (
                  <p className="text-[11px] text-live-500 mt-1.5">
                    ⚠️ {priorReportsCount} reporte{priorReportsCount === 1 ? '' : 's'} más sobre esta persona
                  </p>
                )}
              </div>
            </div>

            <div>
              <p className="text-[11px] text-mist-500 uppercase tracking-wide mb-1.5">Motivo</p>
              <p className="text-sm text-mist-050 font-medium">
                {reasonMeta(detailReport.reason).emoji} {reasonMeta(detailReport.reason).label}
              </p>
            </div>

            {detailReport.details && (
              <div>
                <p className="text-[11px] text-mist-500 uppercase tracking-wide mb-1.5">Detalles del reportante</p>
                <p className="text-sm text-mist-300 bg-ink-950 rounded-xl p-3 whitespace-pre-wrap">{detailReport.details}</p>
              </div>
            )}

            {detailReport.pin && (
              <div>
                <p className="text-[11px] text-mist-500 uppercase tracking-wide mb-1.5">Contexto</p>
                <div className="flex items-center gap-1.5 text-sm text-mist-300 bg-ink-950 rounded-xl p-3">
                  <MapPin className="w-3.5 h-3.5 text-mist-500" />
                  Ocurrió en el outloop &quot;{detailReport.pin.title}&quot;
                </div>
              </div>
            )}

            <div>
              <p className="text-[11px] text-mist-500 uppercase tracking-wide mb-1.5">Nota de resolución (opcional)</p>
              <textarea
                value={note}
                onChange={(e) => setNote(e.target.value.slice(0, 1000))}
                placeholder="Por qué se resolvió así — queda para el historial del piloto"
                rows={3}
                className="w-full bg-ink-950 border border-ink-800 rounded-xl px-3 py-2 text-sm text-mist-050 placeholder:text-mist-500 focus:outline-none focus:border-brand-400 resize-none"
              />
              {detailReport.reviewed_at && (
                <p className="text-[11px] text-mist-500 mt-1.5">
                  Revisado el {new Date(detailReport.reviewed_at).toLocaleString('es-CO')}
                </p>
              )}
            </div>

            {moderationError && <p className="text-xs text-live-500">{moderationError}</p>}

            {detailReport.target && detailReport.status === 'pending' && (
              <div className="flex gap-2">
                <Button
                  variant="danger" size="sm" className="flex-1"
                  onClick={() => setBanModal(detailReport)}
                >
                  <Ban className="w-4 h-4 mr-1.5" /> Banear usuario
                </Button>
                <Button
                  variant="secondary" size="sm" className="flex-1"
                  loading={deactivateMut.isPending}
                  onClick={() => detailReport.target && deactivateMut.mutate(detailReport.target.id)}
                >
                  <UserX className="w-4 h-4 mr-1.5" /> Desactivar usuario
                </Button>
              </div>
            )}

            {detailReport.status === 'pending' ? (
              <div className="flex gap-2 pt-1">
                <Button
                  variant="primary" size="sm" className="flex-1"
                  loading={updateStatus.isPending}
                  onClick={() => updateStatus.mutate({ id: detailReport.id, newStatus: 'reviewed', resolutionNote: note })}
                >
                  <CheckCircle className="w-4 h-4 mr-1.5" /> Marcar revisado
                </Button>
                <Button
                  variant="secondary" size="sm" className="flex-1"
                  loading={updateStatus.isPending}
                  onClick={() => updateStatus.mutate({ id: detailReport.id, newStatus: 'dismissed', resolutionNote: note })}
                >
                  <XCircle className="w-4 h-4 mr-1.5" /> Descartar
                </Button>
              </div>
            ) : (
              <Button
                variant="secondary" size="sm" className="w-full"
                loading={updateStatus.isPending}
                onClick={() => updateStatus.mutate({ id: detailReport.id, newStatus: detailReport.status, resolutionNote: note })}
              >
                Guardar nota
              </Button>
            )}
          </div>
        )}
      </Modal>

      <Modal open={!!banModal} onClose={() => setBanModal(null)} title={banModal?.target ? `Banear a ${banModal.target.display_name}` : 'Banear'}>
        <div className="space-y-4">
          <textarea
            value={banReason}
            onChange={(e) => setBanReason(e.target.value)}
            rows={3}
            placeholder="Motivo del ban (mínimo 5 caracteres)"
            className="w-full text-sm rounded-xl border border-ink-800 p-2.5 bg-ink-950 focus:outline-none focus:ring-2 focus:ring-live-500"
          />
          {moderationError && <p className="text-xs text-live-500">{moderationError}</p>}
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setBanModal(null)}>Cancelar</Button>
            <Button
              variant="danger"
              loading={banMut.isPending}
              onClick={() => banModal?.target && banMut.mutate({ userId: banModal.target.id, reason: banReason })}
            >
              Banear
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  )
}
