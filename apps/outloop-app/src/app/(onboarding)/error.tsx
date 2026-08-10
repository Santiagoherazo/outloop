'use client'

import { useEffect } from 'react'
import { RefreshCw } from 'lucide-react'
import { logModuleHealthEvent } from '@/shared/lib/logModuleHealthEvent'

export default function OnboardingError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error('[OnboardingError]', error)
    logModuleHealthEvent('route:(onboarding)', error)
  }, [error])

  return (
    <div className="flex flex-col items-center justify-center min-h-screen bg-ink-950 text-center p-8">
      <p className="text-3xl mb-3">😕</p>
      <p className="text-sm font-semibold text-mist-050">Algo salió mal</p>
      <p className="text-xs text-mist-500 mt-1.5 max-w-xs">
        No perdiste tu progreso — probá de nuevo.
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
