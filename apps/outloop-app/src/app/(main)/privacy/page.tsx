'use client'

import { useRouter } from 'next/navigation'
import { ArrowLeft } from 'lucide-react'
import { usePolicy } from '@/lib/hooks/usePolicy'

export default function PrivacyPage() {
  const router = useRouter()
  const { policy, isLoading } = usePolicy('privacy')

  return (
    <div className="min-h-screen bg-ink-950">
      <div className="bg-ink-900/90 backdrop-blur-md border-b border-ink-700 sticky top-0 z-10">
        <div className="flex items-center gap-3 px-4 py-3">
          <button onClick={() => router.back()} className="p-2 -ml-2 rounded-xl hover:bg-ink-800">
            <ArrowLeft className="w-5 h-5 text-mist-300" />
          </button>
          <div>
            <h1 className="text-base font-semibold text-mist-050">{policy?.title ?? 'Privacidad y datos'}</h1>
            <p className="text-xs text-mist-500">Qué recolectamos y cómo lo usamos</p>
          </div>
        </div>
      </div>

      <div className="p-4 space-y-4 max-w-md mx-auto pb-16">
        {isLoading ? (
          <div className="py-16 flex justify-center">
            <div className="w-8 h-8 border-2 border-cyan-500 border-t-transparent rounded-full animate-spin" />
          </div>
        ) : !policy ? (
          <div className="bg-ink-900/80 backdrop-blur-sm border border-ink-700 rounded-[1.5rem] p-5 text-center">
            <p className="text-sm text-mist-300">
              Esta política todavía no ha sido publicada. Vuelve a intentarlo más tarde.
            </p>
          </div>
        ) : (
          <>
            {policy.disclaimer && (
              <div className="bg-amber-400/10 border border-amber-400/25 rounded-[1.5rem] p-4">
                <p className="text-xs text-amber-300 leading-relaxed">⚠️ {policy.disclaimer}</p>
              </div>
            )}

            {policy.sections.map((section) => (
              <div key={section.title} className="bg-ink-900/80 backdrop-blur-sm border border-ink-700 rounded-[1.5rem] p-5">
                <h2 className="text-sm font-bold text-mist-050 mb-3">{section.title}</h2>
                <ul className="space-y-2">
                  {section.body.map((line, i) => (
                    <li key={i} className="text-xs text-mist-300 leading-relaxed flex gap-2">
                      <span className="text-cyan-400 mt-0.5">•</span>
                      <span>{line}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}

            <p className="text-[10px] text-mist-500 text-center pt-2">
              Última actualización:{' '}
              {policy.updatedAt
                ? new Date(policy.updatedAt).toLocaleDateString('es-CO', { day: '2-digit', month: 'long', year: 'numeric' })
                : '—'}
            </p>
          </>
        )}
      </div>
    </div>
  )
}
