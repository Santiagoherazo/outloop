'use client'

import { Eye, Navigation, Phone, Megaphone } from 'lucide-react'
import { AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts'
import { Spinner } from '@outloop/ui'
import { useCurrentUser } from '@/lib/hooks/useAuth'
import { useMyVenue, useVenueStats } from '@/lib/hooks/useDashboard'
import { QueryError } from '@/shared/components/QueryError'

function StatCard({ icon: Icon, label, value }: { icon: typeof Eye; label: string; value: number }) {
  return (
    <div className="bg-ink-900 rounded-2xl border border-ink-800 p-4">
      <div className="flex items-center gap-2 text-mist-500 mb-1.5">
        <Icon className="w-3.5 h-3.5" />
        <p className="text-xs">{label}</p>
      </div>
      <p className="text-2xl font-semibold text-mist-050">{value.toLocaleString('es-CO')}</p>
    </div>
  )
}

export default function DashboardOverviewPage() {
  const { userId } = useCurrentUser()
  const { data: venue } = useMyVenue(userId)
  const { data: stats, isLoading, isError, refetch } = useVenueStats(venue?.id)

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-mist-050">Resumen</h1>
        <p className="text-sm text-mist-500 mt-0.5">Últimos 30 días</p>
      </div>

      {isLoading && (
        <div className="flex justify-center py-16"><Spinner size="lg" /></div>
      )}

      {isError && <QueryError what="tus estadísticas" onRetry={refetch} compact />}

      {stats && (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <StatCard icon={Eye} label="Vistas (7 días)" value={stats.views7d} />
            <StatCard icon={Navigation} label="Cómo llegar" value={stats.directionsClicks30d} />
            <StatCard icon={Phone} label="Llamadas" value={stats.callClicks30d} />
            <StatCard icon={Megaphone} label="Impresiones de ads" value={stats.adImpressions30d} />
          </div>

          <div className="bg-ink-900 rounded-2xl border border-ink-800 p-4">
            <h2 className="text-sm font-semibold text-mist-050 mb-4">Vistas en el mapa — últimos 30 días</h2>
            {stats.viewsByDay.length === 0 ? (
              <p className="text-xs text-mist-500 text-center py-10">Todavía no hay vistas registradas.</p>
            ) : (
              <div className="h-48">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={stats.viewsByDay}>
                    <defs>
                      <linearGradient id="viewsGradient" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#1d9e75" stopOpacity={0.4} />
                        <stop offset="95%" stopColor="#1d9e75" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <XAxis
                      dataKey="date"
                      tickFormatter={(d: string) => d.slice(5)}
                      tick={{ fontSize: 11, fill: '#8b93a7' }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis hide allowDecimals={false} />
                    <Tooltip
                      contentStyle={{ background: '#161a24', border: '1px solid #2a3040', borderRadius: 12, fontSize: 12 }}
                      labelStyle={{ color: '#8b93a7' }}
                    />
                    <Area type="monotone" dataKey="count" name="Vistas" stroke="#1d9e75" fill="url(#viewsGradient)" strokeWidth={2} />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  )
}
