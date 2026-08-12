'use client'

import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import { usePolicy } from '@/lib/hooks/usePolicy'

// Slug propio para venues ('terms_venues') — separado de las políticas
// de la app de usuarios, porque el contenido (comisiones, alta de
// negocio, publicidad) no tiene nada que ver con privacidad de datos
// de un usuario final. Se administra desde /policies en el panel admin.
export default function TerminosPage() {
  const { policy, isLoading, isError } = usePolicy('terms_venues')

  return (
    <div className="min-h-screen bg-ink-950">
      <div className="bg-ink-900/90 backdrop-blur-md border-b border-ink-700 sticky top-0 z-10">
        <div className="flex items-center gap-3 px-4 py-3 max-w-2xl mx-auto">
          <Link href="/" aria-label="Volver" className="p-2 -ml-2 rounded-xl hover:bg-ink-800">
            <ArrowLeft className="w-5 h-5 text-mist-300" />
          </Link>
          <h1 className="text-base font-semibold text-mist-050">
            {policy?.title ?? 'Términos y condiciones'}
          </h1>
        </div>
      </div>

      <div className="max-w-2xl mx-auto px-4 py-6">
        {isLoading && (
          <div className="flex justify-center py-12">
            <div className="w-6 h-6 border-2 border-cyan-500 border-t-transparent rounded-full animate-spin" />
          </div>
        )}

        {isError && (
          <p className="text-sm text-live-500 text-center py-12">
            No pudimos cargar los términos ahora mismo. Intenta de nuevo en un momento.
          </p>
        )}

        {!isLoading && !isError && !policy && (
          <p className="text-sm text-mist-500 text-center py-12">
            Todavía no publicamos los términos y condiciones para negocios. Escríbenos si tienes
            preguntas antes de registrarte.
          </p>
        )}

        {policy && (
          <div className="space-y-6">
            {policy.disclaimer && (
              <p className="text-sm text-mist-400">{policy.disclaimer}</p>
            )}
            {policy.sections.map((section, i) => (
              <div key={i} className="space-y-2">
                <h2 className="text-sm font-semibold text-mist-050">{section.title}</h2>
                {section.body.map((p, j) => (
                  <p key={j} className="text-sm text-mist-400 leading-relaxed">{p}</p>
                ))}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
