'use client'

import { usePathname } from 'next/navigation'
import { ADMIN_NAV } from '@/shared/constants/nav'
import { useCurrentAdmin } from '@/shared/hooks/useCurrentAdmin'
import { Avatar } from '@outloop/ui'

/**
 * Topbar del panel admin — antes no existía ninguno; el contenido caía
 * directo bajo el sidebar. Da contexto de sección y de quién tiene la
 * sesión abierta, con el mismo lenguaje visual (anillo degradado) que la
 * app de consumidor.
 */
export function AdminTopbar() {
  const pathname = usePathname()
  const { admin } = useCurrentAdmin()
  const current = ADMIN_NAV.find(n => pathname.startsWith(n.href))

  return (
    <div className="sticky top-0 z-10 flex items-center justify-between px-6 py-3.5 bg-ink-950/90 backdrop-blur-md border-b border-ink-800">
      <div className="flex items-center gap-2 text-sm">
        <span className="text-mist-500">Outloop Admin</span>
        {current && (
          <>
            <span className="text-mist-500">/</span>
            <span className="text-mist-050 font-medium">{current.label}</span>
          </>
        )}
      </div>

      {admin && (
        <div className="flex items-center gap-2.5">
          <div className="text-right hidden sm:block">
            <p className="text-xs font-medium text-mist-050 leading-tight">{admin.displayName}</p>
            <p className="text-[10px] text-mist-500 leading-tight">{admin.email}</p>
          </div>
          <Avatar displayName={admin.displayName} src={admin.avatarUrl} size="sm" />
        </div>
      )}
    </div>
  )
}
