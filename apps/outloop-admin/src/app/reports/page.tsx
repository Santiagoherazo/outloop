'use client'

import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { CheckCircle, XCircle, ChevronLeft, ChevronRight } from 'lucide-react'
import { Badge, Avatar, Button, Spinner, EmptyState } from '@outloop/ui'
import { createClient } from '@/shared/supabase/client'

type ReportStatus = 'pending' | 'reviewed' | 'dismissed'

interface Report {
  id: string
  reporter_id: string
  target_id: string
  pin_id: string | null
  reason: string
  details: string | null
  status: ReportStatus
  created_at: string
  reporter: { id: string; display_name: string; avatar_url: string | null } | null
  target: { id: string; display_name: string; avatar_url: string | null } | null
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
  const [page, setPage] = useState(1)
  const [status, setStatus] = useState<ReportStatus | ''>('pending')
  const LIMIT = 25

  const { data, isLoading } = useQuery({
    queryKey: ['admin', 'reports', page, status],
    queryFn: async () => {
      const supabase = createClient()
      let query = supabase
        .from('reports')
        .select(`
          id, reporter_id, target_id, pin_id, reason, details, status, created_at,
          reporter:profiles!reports_reporter_id_fkey(id, display_name, avatar_url),
          target:profiles!reports_target_id_fkey(id, display_name, avatar_url)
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

  const updateStatus = useMutation({
    mutationFn: async ({ id, newStatus }: { id: string; newStatus: ReportStatus }) => {
      const supabase = createClient()
      const { error } = await supabase
        .from('reports')
        .update({ status: newStatus })
        .eq('id', id)
      if (error) throw new Error(error.message)
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin', 'reports'] }),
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
                <tr key={report.id} className="hover:bg-ink-950 transition-colors">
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
                    <p className="text-sm text-mist-050 font-medium truncate">{report.reason}</p>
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
                    {report.status === 'pending' && (
                      <div className="flex items-center gap-1">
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
                      </div>
                    )}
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
    </div>
  )
}
