'use client'

import { useEffect } from 'react'
import { RefreshCw } from 'lucide-react'

/**
 * Se activa solo para errores dentro del contenido de ESTA sección
 * (page.tsx) — el layout.tsx del mismo nivel (que trae el sidebar y
 * el topbar) NO queda cubierto por este boundary, así que sigue vivo:
 * el admin puede seguir navegando a otra sección aunque esta se haya
 * roto. Antes no existía ningún error.tsx en el admin — un error acá
 * tumbaba todo, sidebar incluido.
 *
 * Duplicado a propósito en cada carpeta de sección, igual que ya se
 * hace con layout.tsx en este proyecto — no hay un route group
 * compartido para las 19 secciones.
 */
export default function SectionError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error('[SectionError]', error)
  }, [error])

  return (
    <div className="flex flex-col items-center justify-center py-24 text-center">
      <p className="text-3xl mb-3">😕</p>
      <p className="text-sm font-semibold text-mist-050">Esta sección no cargó correctamente</p>
      <p className="text-xs text-mist-500 mt-1.5 max-w-xs">
        El resto del panel sigue funcionando — probá recargar solo esta sección.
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
