'use client'

import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { LogOut, ChevronRight } from 'lucide-react'
import { cn } from '@outloop/ui'
import { createClient } from '@/shared/supabase/client'
import { ADMIN_NAV } from '@/shared/constants/nav'
import { usePendingReportsCount } from '@/shared/hooks/usePendingReportsCount'
import { usePendingVerificationsCount } from '@/shared/hooks/usePendingVerificationsCount'
import { useRecentHealthAlertsCount } from '@/shared/hooks/useRecentHealthAlertsCount'

export function AdminSidebar() {
  const pathname = usePathname()
  const router = useRouter()
  const pendingReports = usePendingReportsCount()
  const pendingVerifications = usePendingVerificationsCount()
  const recentAlerts = useRecentHealthAlertsCount()

  // Un solo lugar para agregar el próximo badge sin repetir el
  // condicional de renderizado en el JSX de abajo.
  const badgeCounts: Record<string, number> = {
    '/reports': pendingReports,
    '/verifications': pendingVerifications,
    '/monitoring': recentAlerts,
  }

  const handleLogout = async () => {
    const supabase = createClient()
    await supabase.auth.signOut()
    router.push('/login')
  }

  return (
    <aside className="w-60 shrink-0 bg-ink-900 border-r border-ink-800 text-white flex flex-col h-full">
      {/* Logo */}
      <div className="px-5 py-5">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-full p-[2px]" style={{ background: 'conic-gradient(var(--color-glow-end), var(--color-glow-start), var(--color-glow-end))' }}>
            <div className="w-full h-full rounded-full bg-ink-900 flex items-center justify-center text-[11px] font-bold text-brand-400">O</div>
          </div>
          <div>
            <p className="text-sm font-semibold tracking-tight text-mist-050">Outloop</p>
            <p className="text-[10px] text-mist-500 uppercase tracking-widest">Admin</p>
          </div>
        </div>
      </div>

      {/* Nav */}
      <nav className="flex-1 min-h-0 overflow-y-auto px-3 py-2 space-y-1">
        {ADMIN_NAV.map(({ href, label, icon: Icon }) => {
          const active = pathname.startsWith(href)
          const badgeCount = badgeCounts[href] ?? 0
          return (
            <Link
              key={href}
              href={href}
              className={cn(
                'flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors',
                active
                  ? 'bg-brand-500 text-white'
                  : 'text-mist-500 hover:bg-ink-800 hover:text-mist-050'
              )}
            >
              <Icon className="w-4 h-4 shrink-0" />
              {label}
              {badgeCount > 0 ? (
                <span className="ml-auto bg-live-500 text-white text-[10px] font-bold rounded-full min-w-[18px] h-[18px] px-1 flex items-center justify-center">
                  {badgeCount > 99 ? '99+' : badgeCount}
                </span>
              ) : (
                active && <ChevronRight className="w-3.5 h-3.5 ml-auto" />
              )}
            </Link>
          )
        })}
      </nav>

      {/* Footer */}
      <div className="px-3 py-4 border-t border-ink-800">
        <button
          onClick={handleLogout}
          className="flex items-center gap-3 px-3 py-2.5 w-full rounded-xl text-sm text-mist-500 hover:bg-ink-800 hover:text-mist-050 transition-colors"
        >
          <LogOut className="w-4 h-4" />
          Cerrar sesión
        </button>
      </div>
    </aside>
  )
}
