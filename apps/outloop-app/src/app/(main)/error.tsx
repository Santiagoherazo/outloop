'use client'

import { useEffect } from 'react'
import { RefreshCw } from 'lucide-react'
import { logModuleHealthEvent } from '@/shared/lib/logModuleHealthEvent'

/**
 * Red de seguridad de Next.js para cualquier pantalla bajo (main)/ —
 * cubre lo que NO está envuelto a mano con <FeatureBoundary> (ver
 * shared/components/FeatureBoundary.tsx). Antes no existía ningún
 * error.tsx en el proyecto: un error de render en CUALQUIER parte de
 * CUALQUIER pantalla (perfil, mapa, un pin, comunidades...) tumbaba
 * toda la app con pantalla en blanco, sin ninguna forma de
 * recuperarse salvo cerrar y volver a abrir.
 *
 * Esto SOLO aísla la pantalla actual — el resto de la app (la barra
 * de notificaciones, la navegación) sigue viva porque vive en el
 * layout, un nivel por encima de este boundary.
 */
export default function MainError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error('[MainError]', error)
    logModuleHealthEvent('route:(main)', error)
  }, [error])

  return (
    <div className="flex flex-col items-center justify-center min-h-screen bg-ink-950 text-center p-8">
      <p className="text-3xl mb-3">😕</p>
      <p className="text-sm font-semibold text-mist-050">Algo salió mal en esta pantalla</p>
      <p className="text-xs text-mist-500 mt-1.5 max-w-xs">
        El resto de la app sigue funcionando — probá recargar solo esta parte.
      </p>
      <button
        onClick={reset}
        className="mt-5 flex items-center gap-1.5 text-sm font-medium bg-brand-500 text-white rounded-full px-4 py-2"
      >
        <RefreshCw className="w-3.5 h-3.5" /> Reintentar
      </button>
    </div>
  )
}
