'use client'

import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { Map, Users, User, Zap, Plus } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useMapStore } from '@/lib/stores'

interface BottomNavProps {
  notifCount?: number
}

const LEFT_TABS = [
  { href: '/home', label: 'Ahora', icon: Zap },
  { href: '/map', label: 'Mapa', icon: Map },
] as const

const RIGHT_TABS = [
  { href: '/friends', label: 'Gente', icon: Users },
  { href: '/profile', label: 'Perfil', icon: User },
] as const

/**
 * Barra inferior flotante de vidrio con el "+" de crear al centro.
 * Comunidades, Experiencias e Inmuebles ya no ocupan una pestaña: viven
 * en "Ahora" (carriles) y siguen respetando sus módulos en /modules.
 * El "+" abre el formulario de nuevo outloop, que vive en /map: si estás
 * en otra pantalla te lleva ahí con el formulario ya abierto.
 */
export function BottomNav({ notifCount = 0 }: BottomNavProps) {
  const pathname = usePathname()
  const router = useRouter()
  const setShowNewPinModal = useMapStore((s) => s.setShowNewPinModal)

  const openCreate = () => {
    setShowNewPinModal(true)
    if (!pathname.startsWith('/map')) router.push('/map')
  }

  const renderTab = ({ href, label, icon: Icon }: { href: string; label: string; icon: typeof Map }) => {
    const active = pathname.startsWith(href)
    return (
      <Link
        key={href}
        href={href}
        aria-label={label}
        aria-current={active ? 'page' : undefined}
        className={cn(
          'relative flex flex-col items-center justify-center gap-0.5 w-[58px] h-[58px] rounded-3xl transition-colors',
          active ? 'text-brand-500' : 'text-mist-300/80 hover:text-mist-050'
        )}
      >
        <Icon className="w-[22px] h-[22px]" strokeWidth={active ? 2.4 : 2} />
        <span className={cn('text-[10.5px] leading-none', active ? 'font-extrabold' : 'font-bold')}>{label}</span>
        {href === '/friends' && notifCount > 0 && (
          <span className="absolute top-1 right-2.5 bg-live-500 text-ink-950 text-[9px] font-extrabold rounded-full min-w-4 h-4 px-1 flex items-center justify-center border-2 border-ink-900">
            {notifCount > 9 ? '9+' : notifCount}
          </span>
        )}
      </Link>
    )
  }

  return (
    <div className="fixed bottom-0 left-0 right-0 z-30 flex justify-center pb-[max(1.25rem,env(safe-area-inset-bottom))] px-5 pointer-events-none">
      <nav
        aria-label="Principal"
        className="pointer-events-auto glass-strong w-full max-w-[420px] h-[70px] rounded-[35px] flex items-center justify-between px-2.5 shadow-2xl shadow-black/50"
      >
        {LEFT_TABS.map(renderTab)}
        <button
          type="button"
          onClick={openCreate}
          aria-label="Crear outloop"
          className="w-[58px] h-[58px] rounded-full bg-grad flex items-center justify-center shadow-lg shadow-accent-500/50 active:scale-95 transition-transform"
        >
          <Plus className="w-6 h-6" strokeWidth={2.7} />
        </button>
        {RIGHT_TABS.map(renderTab)}
      </nav>
    </div>
  )
}
