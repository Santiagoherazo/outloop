'use client'

import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { XCircle, ChevronLeft, ChevronRight } from 'lucide-react'
import { Badge, Button, Spinner, EmptyState, Countdown } from '@outloop/ui'
import { createClient } from '@/shared/supabase/client'
import { SupabasePinRepository } from '@/modules/pins/infrastructure/SupabasePinRepository'
import { ListPins, CancelPin } from '@/modules/pins/application'
import type { PinStatusValue, PinCategoryValue } from '@outloop/domain'

const STATUS_OPTIONS: { value: PinStatusValue | ''; label: string }[] = [
  { value: '', label: 'Todos' },
  { value: 'active', label: 'Activos' },
  { value: 'full', label: 'Llenos' },
  { value: 'expired', label: 'Expirados' },
  { value: 'cancelled', label: 'Cancelados' },
]

const CATEGORY_EMOJI: Record<string, string> = {
  tech: '💻', arte: '🎨', naturaleza: '🌿',
  social: '🎉', food: '☕', nuevos_comienzos: '🌱',
}

const STATUS_VARIANT: Record<string, 'success' | 'warning' | 'danger' | 'default' | 'info'> = {
  active: 'success', full: 'warning', expired: 'default', cancelled: 'danger',
}

function useDeps() {
  const supabase = createClient()
  const repo = new SupabasePinRepository(supabase)
  return { listPins: new ListPins(repo), cancelPin: new CancelPin(repo) }
}

export default function PinsPage() {
  const deps = useDeps()
  const qc = useQueryClient()
  const [page, setPage] = useState(1)
  const [status, setStatus] = useState<PinStatusValue | ''>('')

  const { data, isLoading } = useQuery({
    queryKey: ['admin', 'pins', page, status],
    queryFn: () => deps.listPins.execute({
      page, limit: 25,
      status: status || undefined,
    }),
    placeholderData: (p) => p,
  })

  const cancel = useMutation({
    mutationFn: (id: string) => deps.cancelPin.execute(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin', 'pins'] }),
  })

  return (
    <div className="space-y-6">
          <div className="flex items-center justify-between flex-wrap gap-3">
            <div>
              <h1 className="text-2xl font-bold text-mist-050">Outloops</h1>
              <p className="text-sm text-mist-500 mt-0.5">
                {data?.total.toLocaleString('es-CO') ?? '—'} en total
              </p>
            </div>
            <div className="flex gap-2 flex-wrap">
              {STATUS_OPTIONS.map(({ value, label }) => (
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

          <div className="bg-ink-900 rounded-2xl border border-ink-800 overflow-hidden">
            {isLoading ? (
              <div className="py-20"><Spinner /></div>
            ) : !data?.data.length ? (
              <EmptyState icon="📍" title="Sin outloops" description="No hay outloops con ese filtro" />
            ) : (
              <table className="w-full">
                <thead>
                  <tr className="border-b border-ink-800">
                    {['Título', 'Categoría', 'Miembros', 'Estado', 'Expira', 'Acciones'].map((h) => (
                      <th key={h} className="px-4 py-3 text-left text-xs font-semibold text-mist-500 uppercase tracking-wide">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-ink-800">
                  {data.data.map((pin) => (
                    <tr key={pin.id} className="hover:bg-ink-950 transition-colors">
                      <td className="px-4 py-3 max-w-[200px]">
                        <p className="text-sm font-medium text-mist-050 truncate">{pin.title}</p>
                        {pin.venueName && (
                          <p className="text-xs text-mist-500 truncate">{pin.venueName}</p>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <span className="text-lg">{CATEGORY_EMOJI[pin.category.value] ?? '📍'}</span>
                        <span className="text-xs text-mist-500 ml-1 capitalize">{pin.category.value}</span>
                      </td>
                      <td className="px-4 py-3">
                        <div className="text-sm text-mist-300">
                          <span className="font-medium">{pin.memberCount}</span>
                          <span className="text-mist-500"> / {pin.maxMembers}</span>
                        </div>
                        <div className="w-16 h-1 bg-ink-800 rounded-full mt-1">
                          <div
                            className="h-full bg-brand-500 rounded-full"
                            style={{ width: `${(pin.memberCount / pin.maxMembers) * 100}%` }}
                          />
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <Badge variant={STATUS_VARIANT[pin.status.value] ?? 'default'}>
                          {pin.status.value}
                        </Badge>
                      </td>
                      <td className="px-4 py-3">
                        {pin.status.isActive() || pin.status.isFull()
                          ? <Countdown expiresAt={pin.expiresAt.toISOString()} />
                          : <span className="text-xs text-mist-500">—</span>
                        }
                      </td>
                      <td className="px-4 py-3">
                        {(pin.status.isActive() || pin.status.isFull()) && (
                          <button
                            onClick={() => cancel.mutate(pin.id)}
                            title="Cancelar outloop"
                            className="p-1.5 rounded-lg text-mist-500 hover:text-live-500 hover:bg-live-500/10 transition-colors"
                          >
                            <XCircle className="w-4 h-4" />
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>

          {data && data.total > 25 && (
            <div className="flex items-center justify-between">
              <p className="text-sm text-mist-500">
                {((page - 1) * 25) + 1}–{Math.min(page * 25, data.total)} de {data.total}
              </p>
              <div className="flex gap-2">
                <Button variant="secondary" size="sm" onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={page === 1}>
                  <ChevronLeft className="w-4 h-4" />
                </Button>
                <Button variant="secondary" size="sm" onClick={() => setPage((p) => p + 1)} disabled={!data.hasMore}>
                  <ChevronRight className="w-4 h-4" />
                </Button>
              </div>
            </div>
          )}
    </div>
  )
}
