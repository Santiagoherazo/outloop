'use client'

import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { LayoutDashboard, Store, Tag, Megaphone, Users, LogOut } from 'lucide-react'
import { createClient } from '@/shared/supabase/client'
import { useCurrentUser } from '@/lib/hooks/useAuth'
import { useMyVenue } from '@/lib/hooks/useDashboard'
import { Spinner, cn } from '@outloop/ui'
import { QueryError } from '@/shared/components/QueryError'

const NAV = [
  { href: '/dashboard', label: 'Resumen', icon: LayoutDashboard, exact: true },
  { href: '/dashboard/profile', label: 'Perfil', icon: Store },
  { href: '/dashboard/promotions', label: 'Promociones', icon: Tag },
  { href: '/dashboard/campaigns', label: 'Publicidad', icon: Megaphone },
  { href: '/dashboard/team', label: 'Equipo', icon: Users },
]

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const { userId, isLoading: authLoading } = useCurrentUser()
  const { data: venue, isLoading: venueLoading, isError, refetch } = useMyVenue(userId)
  const pathname = usePathname()
  const router = useRouter()

  const handleLogout = async () => {
    const supabase = createClient()
    await supabase.auth.signOut()
    router.replace('/login')
  }

  if (authLoading || venueLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Spinner size="lg" />
      </div>
    )
  }

  if (isError) {
    return (
      <div className="min-h-screen flex flex-col">
        <QueryError what="tu negocio" onRetry={refetch} />
      </div>
    )
  }

  if (!venue) {
    // El middleware ya garantiza que hay sesión — esto pasa si el
    // usuario está logueado pero ninguna fila de venue_members lo
    // vincula a un negocio todavía (invitación no reclamada, cuenta
    // huérfana, etc).
    return (
      <div className="min-h-screen flex flex-col items-center justify-center text-center px-6 gap-3">
        <p className="text-sm text-mist-300">Tu cuenta no está vinculada a ningún negocio todavía.</p>
        <p className="text-xs text-mist-500">Si te invitaron, revisa el correo de invitación. Si acabas de registrar tu negocio, esperá la aprobación.</p>
        <button onClick={handleLogout} className="text-xs text-brand-400 hover:underline mt-2">Cerrar sesión</button>
      </div>
    )
  }

  return (
    <div className="min-h-screen flex flex-col md:flex-row">
      {!venue.active && (
        <div className="md:hidden bg-brand-500/10 border-b border-brand-500/20 px-4 py-2 text-xs text-brand-400 text-center">
          Tu negocio está pendiente de aprobación — ya podés editar todo mientras revisamos tu solicitud.
        </div>
      )}

      {/* Nav lateral en desktop, inferior en mobile */}
      <nav className="md:w-56 md:min-h-screen md:border-r border-ink-800 md:flex md:flex-col md:py-6 md:px-3
                       fixed bottom-0 left-0 right-0 md:static bg-ink-950 border-t md:border-t-0 border-ink-800 z-20">
        <div className="hidden md:block px-3 mb-6">
          <Link href="/dashboard" className="text-lg font-bold text-brand-400">Outloop</Link>
          <p className="text-xs text-mist-500 mt-0.5 truncate">{venue.name}</p>
          {!venue.active && (
            <p className="text-[11px] text-brand-400 mt-1.5">Pendiente de aprobación</p>
          )}
        </div>

        <div className="flex md:flex-col justify-around md:justify-start md:gap-1 py-1.5 md:py-0">
          {NAV.map(({ href, label, icon: Icon, exact }) => {
            const active = exact ? pathname === href : pathname.startsWith(href)
            return (
              <Link
                key={href}
                href={href}
                className={cn(
                  'flex flex-col md:flex-row items-center gap-0.5 md:gap-2.5 px-2 md:px-3 py-1.5 md:py-2.5 rounded-xl text-[10px] md:text-sm font-medium transition-colors',
                  active ? 'text-brand-400 bg-brand-500/10' : 'text-mist-500 hover:text-mist-300'
                )}
              >
                <Icon className="w-5 h-5 md:w-4 md:h-4" />
                {label}
              </Link>
            )
          })}
        </div>

        <button
          onClick={handleLogout}
          className="hidden md:flex items-center gap-2.5 px-3 py-2.5 mt-auto rounded-xl text-sm font-medium text-mist-500 hover:text-live-500 transition-colors"
        >
          <LogOut className="w-4 h-4" /> Cerrar sesión
        </button>
      </nav>

      <main className="flex-1 p-4 md:p-8 pb-20 md:pb-8 max-w-4xl">
        {children}
      </main>
    </div>
  )
}
