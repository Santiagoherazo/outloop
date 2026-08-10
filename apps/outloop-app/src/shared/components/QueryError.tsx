'use client'

import { WifiOff, RefreshCw } from 'lucide-react'

interface QueryErrorProps {
  /** Qué se intentaba cargar (ej. "los outloops cercanos", "este perfil"). */
  what: string
  onRetry?: () => void
  /** Para casos donde el error va inline en vez de ocupar toda la pantalla (ej. una sección dentro de una página que sí cargó bien el resto). */
  compact?: boolean
}

/**
 * Antes de este componente, cuando una query de React Query fallaba
 * (backend caído, sin red, etc.), la pantalla se veía exactamente
 * igual que "no hay resultados" — sin ningún aviso ni forma de
 * reintentar. Este componente hace explícito el error y ofrece un
 * botón de reintentar cuando hay un `refetch` disponible.
 */
export function QueryError({ what, onRetry, compact = false }: QueryErrorProps) {
  if (compact) {
    return (
      <div className="flex items-center justify-between gap-3 px-4 py-3 rounded-2xl bg-live-500/10 border border-live-500/20">
        <div className="flex items-center gap-2 min-w-0">
          <WifiOff className="w-4 h-4 text-live-500 shrink-0" />
          <p className="text-xs text-mist-300 truncate">No pudimos cargar {what}.</p>
        </div>
        {onRetry && (
          <button
            onClick={onRetry}
            className="flex items-center gap-1 text-xs font-medium text-live-500 hover:brightness-110 shrink-0"
          >
            <RefreshCw className="w-3.5 h-3.5" /> Reintentar
          </button>
        )}
      </div>
    )
  }

  return (
    <div className="flex-1 flex flex-col items-center justify-center text-center px-8 py-16 gap-3">
      <WifiOff className="w-7 h-7 text-mist-500" />
      <div>
        <p className="text-sm font-medium text-mist-050">No pudimos cargar {what}</p>
        <p className="text-xs text-mist-500 mt-1">Revisa tu conexión e intenta de nuevo.</p>
      </div>
      {onRetry && (
        <button
          onClick={onRetry}
          className="flex items-center gap-1.5 text-sm font-medium bg-ink-800 hover:bg-ink-700 text-mist-050 rounded-full px-4 py-2 transition-colors"
        >
          <RefreshCw className="w-3.5 h-3.5" /> Reintentar
        </button>
      )}
    </div>
  )
}
