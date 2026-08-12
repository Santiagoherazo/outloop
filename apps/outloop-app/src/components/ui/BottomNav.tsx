'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Map, Users, User, Sparkles, Home } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useModules } from '@/lib/hooks/useModules'

interface BottomNavProps {
  notifCount?: number
}

const BASE_TABS = [
  { href: '/map', label: 'Mapa', icon: Map },
  { href: '/friends', label: 'Amigos', icon: Users },
] as const

const COMMUNITIES_TAB = { href: '/communities', label: 'Comunidades', icon: Sparkles } as const
const PROPERTIES_TAB = { href: '/properties', label: 'Inmuebles', icon: Home } as const
const PROFILE_TAB = { href: '/profile', label: 'Perfil', icon: User } as const

/**
 * Nav inferior — fiel a la barra sólida del mockup de referencia: una sola
 * píldora contenedora con icono + etiqueta por tab, el activo en amarillo
 * de acento (el mismo tono del CTA principal), sobre fondo navy translúcido.
 * "Comunidades" e "Inmuebles" solo aparecen si sus módulos (`communities`,
 * `real_estate`) están activos (ver /modules en el panel admin).
 */
export function BottomNav({ notifCount = 0 }: BottomNavProps) {
  const pathname = usePathname()
  const { isEnabled } = useModules()

  const tabs = [
    ...BASE_TABS,
    ...(isEnabled('communities') ? [COMMUNITIES_TAB] : []),
    ...(isEnabled('real_estate') ? [PROPERTIES_TAB] : []),
    PROFILE_TAB,
  ]

  return (
    <div className="fixed bottom-0 left-0 right-0 z-30 flex justify-center pb-[max(0.6rem,env(safe-area-inset-bottom))] px-3 pointer-events-none">
      <div className="pointer-events-auto flex items-stretch gap-1 bg-ink-900/95 backdrop-blur-md border border-ink-800 rounded-[28px] px-2 py-2 shadow-lg shadow-black/40">
        {tabs.map(({ href, label, icon: Icon }) => {
          const active = pathname.startsWith(href)
          return (
            <Link
              key={href}
              href={href}
              aria-label={label}
              className={cn(
                'relative flex flex-col items-center justify-center gap-0.5 w-16 py-1.5 rounded-3xl transition-colors',
                active ? 'text-accent-500' : 'text-mist-500 hover:text-mist-300'
              )}
            >
              <Icon className="w-[19px] h-[19px]" strokeWidth={active ? 2.4 : 2} />
              <span className={cn('text-[10px] leading-none', active ? 'font-semibold' : 'font-medium')}>
                {label}
              </span>
              {active && <span className="absolute -top-0.5 w-1 h-1 rounded-full bg-accent-500" />}
              {href === '/friends' && notifCount > 0 && (
                <span className="absolute top-0.5 right-3 bg-live-500 text-mist-050 text-[9px] font-bold rounded-full w-4 h-4 flex items-center justify-center border-2 border-ink-900">
                  {notifCount > 9 ? '9+' : notifCount}
                </span>
              )}
            </Link>
          )
        })}
      </div>
    </div>
  )
}
