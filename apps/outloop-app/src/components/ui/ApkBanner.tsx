'use client'

import { useState, useEffect } from 'react'
import { X, Download, Smartphone } from 'lucide-react'

const APK_URL = `${process.env.NEXT_PUBLIC_SUPABASE_URL ?? ''}/storage/v1/object/public/apk/outloop-latest.apk`
const DISMISS_KEY = 'outloop_apk_banner_dismissed'

function isAndroidBrowser(): boolean {
  if (typeof navigator === 'undefined') return false
  const ua = navigator.userAgent
  const win = window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }
  if (win.Capacitor?.isNativePlatform?.()) return false
  return /android/i.test(ua)
}

export function ApkBanner() {
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    if (!isAndroidBrowser()) return
    if (sessionStorage.getItem(DISMISS_KEY)) return
    const t = setTimeout(() => setVisible(true), 1500)
    return () => clearTimeout(t)
  }, [])

  function dismiss() {
    sessionStorage.setItem(DISMISS_KEY, '1')
    setVisible(false)
  }

  if (!visible) return null

  return (
    <div className="fixed bottom-24 left-0 right-0 z-40 px-3 animate-slide-up">
      <div className="max-w-md mx-auto bg-ink-900 border border-ink-700 text-mist-050 rounded-3xl shadow-xl flex items-center gap-3 px-4 py-3">
        {/* Ícono */}
        <div className="bg-accent-500 rounded-2xl p-2 shrink-0">
          <Smartphone className="w-5 h-5 text-ink-950" />
        </div>

        {/* Texto */}
        <div className="flex-1 min-w-0">
          <p className="text-sm font-semibold leading-tight">Instala la app de Outloop</p>
          <p className="text-xs text-mist-500 mt-0.5">Mejor experiencia en Android</p>
        </div>

        {/* Botón descargar */}
        <a
          href={APK_URL}
          onClick={dismiss}
          className="bg-accent-500 hover:bg-accent-400 active:scale-95 transition-all text-ink-950 text-xs font-bold rounded-full px-3 py-2 flex items-center gap-1.5 shrink-0"
          download
        >
          <Download className="w-3.5 h-3.5" />
          Descargar
        </a>

        {/* Cerrar */}
        <button
          onClick={dismiss}
          className="text-mist-500 hover:text-mist-300 transition-colors shrink-0 -mr-1"
          aria-label="Cerrar"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  )
}
