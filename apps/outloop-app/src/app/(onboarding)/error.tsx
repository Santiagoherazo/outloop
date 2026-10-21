'use client'

import { useEffect } from 'react'
import { RefreshCw, AlertTriangle } from 'lucide-react'
import { logModuleHealthEvent } from '@/shared/lib/logModuleHealthEvent'

export default function OnboardingError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error('[OnboardingError]', error)
    logModuleHealthEvent('route:(onboarding)', error)
  }, [error])

  return (
    <div className="flex flex-col items-center justify-center min-h-screen aurora text-center p-8">
      <div className="w-14 h-14 mx-auto mb-3 rounded-full glass flex items-center justify-center text-ember-500"><AlertTriangle className="w-6 h-6" /></div>
      <p className="text-sm font-semibold text-mist-050">Algo salió mal</p>
      <p className="text-xs text-mist-500 mt-1.5 max-w-xs">
        No perdiste tu progreso — probá de nuevo.
      </p>
      <button
        onClick={reset}
        className="mt-5 flex items-center gap-1.5 text-sm font-medium bg-grad text-ink-950 rounded-full px-4 py-2"
      >
        <RefreshCw className="w-3.5 h-3.5" /> Reintentar
      </button>
    </div>
  )
}
