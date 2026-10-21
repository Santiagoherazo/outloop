'use client'

import { useSiteSettings } from '@/lib/hooks/useSiteSettings'
import { cn } from '@/lib/utils'
import { MapPin } from 'lucide-react'

interface AppLogoProps {
  className?: string
  showTagline?: boolean
}

/**
 * Wordmark de la app — antes era un emoji 📍 + "Outloop" hardcodeados
 * en cada pantalla de auth. Ahora, si hay un logo configurado en
 * /settings (panel admin), se muestra esa imagen; si no, cae en el
 * mismo emoji + nombre de siempre para no dejar la pantalla vacía
 * mientras nadie haya subido un logo todavía.
 */
export function AppLogo({ className, showTagline = true }: AppLogoProps) {
  const { settings } = useSiteSettings()
  const siteName = settings?.siteName ?? 'Outloop'
  const tagline = settings?.tagline ?? 'Conecta con personas que vibran igual'

  return (
    <div className={cn('text-center', className)}>
      {settings?.logoUrl ? (
        <img
          src={settings.logoUrl}
          alt={siteName}
          className="w-16 h-16 mx-auto mb-3 rounded-2xl object-contain"
        />
      ) : (
        <div className="w-14 h-14 mb-3 rounded-2xl bg-grad flex items-center justify-center text-ink-950"><MapPin className="w-7 h-7" /></div>
      )}
      <h1 className="text-3xl font-bold text-mist-050 tracking-tight">{siteName}</h1>
      {showTagline && tagline && (
        <p className="text-sm text-mist-500 mt-1">{tagline}</p>
      )}
    </div>
  )
}
