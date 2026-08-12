'use client'

import { useState, useEffect, useMemo } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { AlertTriangle, Clock, MapPin } from 'lucide-react'
import { Badge, Spinner, EmptyState } from '@outloop/ui'
import { createClient } from '@/shared/supabase/client'

interface HealthEvent {
  id: string
  module_key: string
  message: string
  route: string | null
  created_at: string
}

const ONE_HOUR = 60 * 60 * 1000
const ONE_DAY = 24 * ONE_HOUR

function timeAgo(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime()
  const min = Math.floor(diffMs / 60_000)
  if (min < 1) return 'ahora mismo'
  if (min < 60) return `hace ${min} min`
  const hr = Math.floor(min / 60)
  if (hr < 24) return `hace ${hr}h`
  return `hace ${Math.floor(hr / 24)}d`
}

export default function MonitoringPage() {
  const qc = useQueryClient()
  const [selectedModule, setSelectedModule] = useState<string | null>(null)

  // 'now' vive en estado y se refresca cada minuto en vez de llamarse
  // Date.now() directo dentro del useMemo de abajo — leer el reloj
  // durante el cálculo de un memo es impuro (React puede recalcularlo
  // más de una vez por render y dar resultados distintos). Cada minuto
  // alcanza de sobra para buckets de "última hora / últimas 24h".
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 60_000)
    return () => clearInterval(id)
  }, [])

  // Últimos 500 — no hace falta paginar algo pensado para vigilar "qué
  // está pasando ahora", no para auditar el historial completo. Si un
  // módulo genera tanto ruido que se sale de 500 eventos, el problema
  // más urgente no es la paginación.
  const { data: events, isLoading } = useQuery({
    queryKey: ['admin', 'health-events'],
    queryFn: async () => {
      const supabase = createClient()
      const { data, error } = await supabase
        .from('module_health_events')
        .select('id, module_key, message, route, created_at')
        .order('created_at', { ascending: false })
        .limit(500)
      if (error) throw new Error(error.message)
      return data as HealthEvent[]
    },
    refetchOnWindowFocus: false,
  })

  useEffect(() => {
    const supabase = createClient()
    const channel = supabase
      .channel('admin-health-events-live')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'module_health_events' }, () => {
        qc.invalidateQueries({ queryKey: ['admin', 'health-events'] })
      })
      .subscribe()
    return () => { supabase.removeChannel(channel) }
  }, [qc])

  // Agrupa por módulo: cuántos en la última hora / 24h, y el mensaje
  // más reciente — es lo que responde "¿algo se está rompiendo AHORA
  // o fue un evento aislado hace 3 días?" de un vistazo.
  const byModule = useMemo(() => {
    if (!events) return []
    const groups = new Map<string, HealthEvent[]>()
    for (const e of events) {
      const list = groups.get(e.module_key) ?? []
      list.push(e)
      groups.set(e.module_key, list)
    }
    return Array.from(groups.entries())
      .map(([key, list]) => {
        const lastHour = list.filter(e => now - new Date(e.created_at).getTime() < ONE_HOUR).length
        const last24h = list.filter(e => now - new Date(e.created_at).getTime() < ONE_DAY).length
        return { key, total: list.length, lastHour, last24h, latest: list[0] }
      })
      .sort((a, b) => new Date(b.latest.created_at).getTime() - new Date(a.latest.created_at).getTime())
  }, [events, now])

  const filteredEvents = selectedModule
    ? (events ?? []).filter(e => e.module_key === selectedModule)
    : events ?? []

  const healthOf = (lastHour: number): { emoji: string; label: string; variant: 'danger' | 'default' | 'success' } => {
    if (lastHour >= 5) return { emoji: '🔴', label: 'Con problemas', variant: 'danger' }
    if (lastHour >= 1) return { emoji: '🟡', label: 'Algo de ruido', variant: 'default' }
    return { emoji: '🟢', label: 'Estable', variant: 'success' }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-mist-050">Monitoreo</h1>
        <p className="text-sm text-mist-500 mt-0.5">
          Errores que atraparon los FeatureBoundary y las pantallas de la app — se actualiza solo, sin recargar.
        </p>
      </div>

      {isLoading ? (
        <div className="py-20"><Spinner /></div>
      ) : !byModule.length ? (
        <EmptyState icon="✅" title="Sin errores registrados" description="No se capturó ningún fallo todavía — buena señal." />
      ) : (
        <>
          {/* Salud por módulo */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {byModule.map(({ key, total, lastHour, last24h, latest }) => {
              const health = healthOf(lastHour)
              const selected = selectedModule === key
              return (
                <button
                  key={key}
                  onClick={() => setSelectedModule(selected ? null : key)}
                  className={`text-left bg-ink-900 rounded-2xl border p-4 transition-colors ${
                    selected ? 'border-brand-400' : 'border-ink-800 hover:border-ink-700'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-sm font-semibold text-mist-050 font-mono">{key}</p>
                    <Badge variant={health.variant}>{health.emoji} {health.label}</Badge>
                  </div>
                  <p className="text-xs text-mist-500 mt-2 line-clamp-2">{latest.message}</p>
                  <div className="flex items-center gap-3 mt-3 text-[11px] text-mist-500">
                    <span>{lastHour} en 1h</span>
                    <span>{last24h} en 24h</span>
                    <span>{total} en total</span>
                  </div>
                </button>
              )
            })}
          </div>

          {/* Feed de eventos */}
          <div className="bg-ink-900 rounded-2xl border border-ink-800 overflow-hidden">
            <div className="flex items-center justify-between px-4 py-3 border-b border-ink-800">
              <p className="text-sm font-semibold text-mist-100">
                {selectedModule ? `Eventos de "${selectedModule}"` : 'Todos los eventos'}
              </p>
              {selectedModule && (
                <button onClick={() => setSelectedModule(null)} className="text-xs text-accent-500 font-medium">
                  Ver todos
                </button>
              )}
            </div>
            <div className="divide-y divide-ink-800 max-h-[500px] overflow-y-auto">
              {filteredEvents.slice(0, 100).map((e) => (
                <div key={e.id} className="px-4 py-3 flex items-start gap-3">
                  <AlertTriangle className="w-4 h-4 text-live-500 shrink-0 mt-0.5" />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-mono text-mist-300 bg-ink-800 rounded px-1.5 py-0.5">{e.module_key}</span>
                      {e.route && (
                        <span className="flex items-center gap-1 text-[11px] text-mist-500">
                          <MapPin className="w-3 h-3" /> {e.route}
                        </span>
                      )}
                      <span className="flex items-center gap-1 text-[11px] text-mist-500">
                        <Clock className="w-3 h-3" /> {timeAgo(e.created_at)}
                      </span>
                    </div>
                    <p className="text-sm text-mist-050 mt-1 break-words">{e.message}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  )
}
