import { NotificationBell } from '@/shared/components/NotificationBell'
import { FeatureBoundary } from '@/shared/components/FeatureBoundary'

// Antes: `export const dynamic = 'force-dynamic'`. Esto forzaba a
// Next.js a re-renderizar en el servidor CADA vista bajo (main)/ en
// CADA navegación, sin ningún cacheo posible — para una app donde
// todos los datos reales se cargan del lado del cliente (React
// Query + Supabase), esto era puro costo sin ningún beneficio: el
// middleware (proxy.ts) ya protege estas rutas en cada request de
// forma independiente al modo de renderizado de la página, así que
// nada dependía de este force-dynamic para la seguridad del auth.
// Quitarlo deja que Next.js cachee/optimice el shell de cada vista,
// que es exactamente el tipo de cosa que hace que la navegación se
// sienta lenta cuando falta.

export default function MainLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      {/* Montado en TODAS las pantallas bajo (main)/ — sin este
          FeatureBoundary, un error de render acá (una notificación
          con `data` malformado, por ejemplo) tumbaba la app entera
          sin importar en qué pantalla estuviera el usuario. */}
      <FeatureBoundary name="notification-bell">
        <NotificationBell />
      </FeatureBoundary>
      {children}
    </>
  )
}
