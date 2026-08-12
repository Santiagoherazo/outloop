'use client'

import { useEffect, useRef, useState, useCallback } from 'react'
import { Download, RefreshCw, Moon } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { SupabaseUpdateSource } from '@/modules/updates/infrastructure/SupabaseUpdateSource'
import { CheckForUpdate, type UpdateDecision } from '@/modules/updates/application'
import { APP_VERSION } from '@/shared/version'
import type { ReleasePlatform } from '@outloop/domain'

const RECHECK_MS = 5 * 60 * 1000 // cada 5 min mientras hay una actualización pesada en espera
const APPLIED_KEY = 'outloop_update_applied_version'
const RELOAD_GUARD_KEY = 'outloop_update_reload_guard'

function detectPlatform(): ReleasePlatform {
  if (typeof window === 'undefined') return 'web'
  // @ts-expect-error -- Capacitor se inyecta en runtime en el shell nativo, no existe en los tipos de window
  if (window.Capacitor?.isNativePlatform?.()) {
    // @ts-expect-error -- mismo motivo: Capacitor no está tipado en window
    return window.Capacitor.getPlatform?.() === 'ios' ? 'ios' : 'android'
  }
  return 'web'
}

/**
 * Pantalla de carga que valida si hay una versión nueva de la app (web,
 * PWA, o el APK de Android) antes de mostrar el contenido:
 *  - Obligatoria o liviana  → se aplica de inmediato (reload en web,
 *    descarga automática del APK en Android).
 *  - Pesada y no obligatoria → se descarga/aplica en la próxima ventana
 *    de horas de bajo uso configurada en el panel admin (/releases),
 *    sin interrumpir al usuario ahora.
 * El chequeo se puede apagar por completo desde /modules ("app_updates")
 * sin tocar código — es la misma arquitectura de módulos configurables
 * que el resto de la plataforma, pensada para poder ajustar rápido.
 */
export function UpdateGate({ children }: { children: React.ReactNode }) {
  const [checking, setChecking] = useState(true)
  const [decision, setDecision] = useState<UpdateDecision | null>(null)
  const [dismissedOptional, setDismissedOptional] = useState(false)
  const recheckTimer = useRef<ReturnType<typeof setInterval> | null>(null)

  const applyUpdate = useCallback((result: UpdateDecision, platform: ReleasePlatform) => {
    if (!result.release) return
    if (typeof window === 'undefined') return

    if (platform === 'web') {
      // Evita loops de reload: solo una vez por versión detectada.
      const guard = sessionStorage.getItem(RELOAD_GUARD_KEY)
      if (guard === result.release.version) return
      sessionStorage.setItem(RELOAD_GUARD_KEY, result.release.version)
      localStorage.setItem(APPLIED_KEY, result.release.version)
      window.location.reload()
      return
    }

    // Android/iOS: el shell nativo carga el sitio en vivo (siempre al día
    // en contenido); lo que hace falta actualizar acá es el binario del
    // APK. Disparamos la descarga automáticamente; la instalación final
    // requiere UNA confirmación del sistema operativo Android (no se
    // puede saltar sin firma/permiso a nivel de plugin nativo), así que
    // dejamos un aviso claro en vez de fingir que fue 100% silenciosa.
    if (result.release.downloadUrl) {
      localStorage.setItem(APPLIED_KEY, result.release.version)
      const a = document.createElement('a')
      a.href = result.release.downloadUrl
      a.setAttribute('download', '')
      document.body.appendChild(a)
      a.click()
      document.body.removeChild(a)
    }
  }, [])

  const applyOrSchedule = useCallback((result: UpdateDecision, platform: ReleasePlatform) => {
    if (!result.release) return
    const alreadyApplied = typeof window !== 'undefined' && localStorage.getItem(APPLIED_KEY) === result.release.version

    if (result.action === 'immediate' || result.action === 'optional') {
      if (alreadyApplied) return
      applyUpdate(result, platform)
      return
    }

    if (result.action === 'deferred') {
      // Reintenta cada pocos minutos: en cuanto entremos a la ventana de
      // bajo uso configurada, se aplica sola sin que el usuario haga nada.
      recheckTimer.current = setInterval(async () => {
        if (!result.release) return
        const nowResult = new CheckForUpdate().execute({
          platform, currentVersion: APP_VERSION, release: result.release,
          lightUpdateMaxMb: 15, // conservador si no se puede releer la config
        })
        if (nowResult.action === 'optional' || nowResult.action === 'immediate') {
          if (recheckTimer.current) clearInterval(recheckTimer.current)
          applyUpdate(nowResult, platform)
        }
      }, RECHECK_MS)
    }
  }, [applyUpdate])

  useEffect(() => {
    let cancelled = false
    const platform = detectPlatform()

    async function run() {
      try {
        const supabase = createClient()
        const source = new SupabaseUpdateSource(supabase)
        const [{ enabled, lightUpdateMaxMb }, release] = await Promise.all([
          source.getModuleConfig(),
          source.getLatestRelease(platform),
        ])
        if (cancelled) return

        if (!enabled) {
          setChecking(false)
          return
        }

        const result = new CheckForUpdate().execute({
          platform, currentVersion: APP_VERSION, release, lightUpdateMaxMb,
        })
        setDecision(result)
        applyOrSchedule(result, platform)
      } catch {
        // Si falla el chequeo (offline, etc.) no bloqueamos el uso de la app
      } finally {
        if (!cancelled) setChecking(false)
      }
    }

    run()
    return () => {
      cancelled = true
      if (recheckTimer.current) clearInterval(recheckTimer.current)
    }
  }, [applyOrSchedule])

  // Solo bloqueamos la pantalla para actualizaciones obligatorias sin las
  // cuales la app no debe seguir funcionando. Todo lo demás pasa en
  // segundo plano y el usuario sigue usando la app con normalidad.
  const blocking = decision?.action === 'immediate' && decision.release?.mandatory

  if (checking) {
    return (
      <div className="fixed inset-0 z-[100] flex flex-col items-center justify-center bg-ink-950 gap-3">
        <div className="w-10 h-10 rounded-full border-2 border-cyan-500 border-t-transparent animate-spin" />
        <p className="text-xs text-mist-500">Verificando actualizaciones…</p>
      </div>
    )
  }

  if (blocking && decision?.release) {
    return (
      <div className="fixed inset-0 z-[100] flex flex-col items-center justify-center bg-ink-950 gap-4 px-6 text-center">
        <RefreshCw className="w-10 h-10 text-accent-500" />
        <div>
          <p className="text-base font-semibold text-mist-050">Actualización requerida</p>
          <p className="text-sm text-mist-500 mt-1 max-w-xs">
            {decision.reason}. Necesitas la versión {decision.release.version} para seguir usando Outloop.
          </p>
        </div>
        {decision.release.downloadUrl && (
          <a
            href={decision.release.downloadUrl}
            download
            className="bg-accent-500 hover:bg-accent-400 active:scale-95 transition-all text-ink-950 text-sm font-bold rounded-full px-5 py-3 flex items-center gap-2"
          >
            <Download className="w-4 h-4" /> Descargar ahora
          </a>
        )}
      </div>
    )
  }

  return (
    <>
      {children}
      {decision?.action === 'deferred' && !dismissedOptional && (
        <div className="fixed bottom-24 left-0 right-0 z-40 px-3">
          <div className="max-w-md mx-auto bg-ink-900 border border-ink-700 text-mist-050 rounded-3xl shadow-xl flex items-center gap-3 px-4 py-3">
            <Moon className="w-5 h-5 text-cyan-400 shrink-0" />
            <div className="flex-1 min-w-0">
              <p className="text-xs font-semibold leading-tight">Nueva versión disponible</p>
              <p className="text-[11px] text-mist-500 mt-0.5">{decision.reason}, para no gastar tus datos ahora</p>
            </div>
            <button
              onClick={() => setDismissedOptional(true)}
              className="text-mist-500 hover:text-mist-300 transition-colors shrink-0 text-xs"
            >
              Ok
            </button>
          </div>
        </div>
      )}
    </>
  )
}
