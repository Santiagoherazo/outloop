'use client'

import { useQuery } from '@tanstack/react-query'
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid,
  Tooltip, ResponsiveContainer, BarChart, Bar,
} from 'recharts'
import { StatCard } from '@/shared/components/StatCard'
import { Spinner } from '@outloop/ui'
import { createClient } from '@/shared/supabase/client'
import { SupabaseMetricsRepository } from '@/modules/dashboard/infrastructure/SupabaseMetricsRepository'
import { GetDashboardStats, GetUserGrowth, GetPinActivity } from '@/modules/dashboard/application'

// ─── Dependency composition (Poor Man's DI) ───────────────────────
function useAdminDeps() {
  const supabase = createClient()
  const metricsRepo = new SupabaseMetricsRepository(supabase)
  return {
    getDashboardStats: new GetDashboardStats(metricsRepo),
    getUserGrowth: new GetUserGrowth(metricsRepo),
    getPinActivity: new GetPinActivity(metricsRepo),
  }
}

export default function DashboardPage() {
  const deps = useAdminDeps()

  const { data: stats, isLoading: loadingStats } = useQuery({
    queryKey: ['admin', 'dashboard', 'stats'],
    queryFn: () => deps.getDashboardStats.execute(),
    refetchInterval: 60_000,
  })

  const { data: growth = [] } = useQuery({
    queryKey: ['admin', 'dashboard', 'growth'],
    queryFn: () => deps.getUserGrowth.execute(30),
  })

  const { data: activity = [] } = useQuery({
    queryKey: ['admin', 'dashboard', 'activity'],
    queryFn: () => deps.getPinActivity.execute(14),
  })

  if (loadingStats) {
    return <div className="flex justify-center py-20"><Spinner size="lg" /></div>
  }

  return (
    <div className="space-y-8">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold text-zinc-900">Dashboard</h1>
        <p className="text-sm text-zinc-500 mt-1">
          {new Date().toLocaleDateString('es-CO', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}
        </p>
      </div>

      {/* Stats grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          label="Usuarios totales"
          value={stats?.totalUsers ?? 0}
          icon="👥"
          variant="teal"
          trend={{ value: stats?.newUsersThisWeek ?? 0, label: 'esta semana' }}
        />
        <StatCard
          label="Activos hoy"
          value={stats?.activeUsersToday ?? 0}
          icon="🟢"
        />
        <StatCard
          label="Outloops activos"
          value={stats?.activePins ?? 0}
          icon="📍"
          variant="amber"
          trend={{ value: stats?.pinsCreatedToday ?? 0, label: 'creados hoy' }}
        />
        <StatCard
          label="Mensajes hoy"
          value={stats?.messagesToday ?? 0}
          icon="💬"
          variant="purple"
        />
      </div>

      {/* Charts row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* User growth */}
        <div className="bg-white rounded-2xl p-6 border border-zinc-100">
          <h2 className="text-sm font-semibold text-zinc-700 mb-4">Nuevos usuarios (30 días)</h2>
          <ResponsiveContainer width="100%" height={200}>
            <AreaChart data={growth}>
              <defs>
                <linearGradient id="teal" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#0d9488" stopOpacity={0.15} />
                  <stop offset="95%" stopColor="#0d9488" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#f4f4f5" />
              <XAxis dataKey="formattedDate" tick={{ fontSize: 11, fill: '#a1a1aa' }} tickLine={false} axisLine={false} />
              <YAxis tick={{ fontSize: 11, fill: '#a1a1aa' }} tickLine={false} axisLine={false} />
              <Tooltip contentStyle={{ borderRadius: 12, border: '1px solid #e4e4e7', fontSize: 12 }} />
              <Area type="monotone" dataKey="count" stroke="#0d9488" strokeWidth={2} fill="url(#teal)" name="Usuarios" />
            </AreaChart>
          </ResponsiveContainer>
        </div>

        {/* Pin activity */}
        <div className="bg-white rounded-2xl p-6 border border-zinc-100">
          <h2 className="text-sm font-semibold text-zinc-700 mb-4">Outloops creados (14 días)</h2>
          <ResponsiveContainer width="100%" height={200}>
            <BarChart data={activity}>
              <CartesianGrid strokeDasharray="3 3" stroke="#f4f4f5" />
              <XAxis dataKey="formattedDate" tick={{ fontSize: 11, fill: '#a1a1aa' }} tickLine={false} axisLine={false} />
              <YAxis tick={{ fontSize: 11, fill: '#a1a1aa' }} tickLine={false} axisLine={false} />
              <Tooltip contentStyle={{ borderRadius: 12, border: '1px solid #e4e4e7', fontSize: 12 }} />
              <Bar dataKey="count" fill="#0d9488" radius={[4, 4, 0, 0]} name="Outloops" />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Top categories */}
      {stats?.topCategories && stats.topCategories.length > 0 && (
        <div className="bg-white rounded-2xl p-6 border border-zinc-100">
          <h2 className="text-sm font-semibold text-zinc-700 mb-4">Categorías más activas</h2>
          <div className="space-y-3">
            {stats.topCategories.map((cat, i) => {
              const max = stats.topCategories[0].count
              const pct = Math.round((cat.count / max) * 100)
              return (
                <div key={cat.category} className="flex items-center gap-3">
                  <span className="text-lg w-6 text-center">{cat.emoji}</span>
                  <div className="flex-1">
                    <div className="flex justify-between mb-1">
                      <span className="text-xs font-medium text-zinc-700 capitalize">{cat.category}</span>
                      <span className="text-xs text-zinc-400">{cat.count} outloops</span>
                    </div>
                    <div className="h-1.5 bg-zinc-100 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-teal-500 rounded-full transition-all duration-500"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}
