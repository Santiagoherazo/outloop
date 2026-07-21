'use client'

import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { SupabaseAppIconRepository } from '@/modules/app-icon/infrastructure/SupabaseAppIconRepository'
import { ResolveActiveIconKey } from '@/modules/app-icon/application'
import { AppIcon } from '@/lib/native/appIcon'

const RECHECK_MS = 30 * 60 * 1000 // cada 30 min — no es urgente, no vale la pena chequear más seguido
// Este poll solo corre con la app ABIERTA (al montar + este intervalo).
// El caso de la app cerrada (ej. una ventana programada que arranca sin
// que nadie la abra) lo cubre AppIconWorker.java vía WorkManager, nativo,
// aparte de esto — ver ese archivo. Ninguno de los dos depende de Firebase.

function isNativeAndroid(): boolean {
  if (typeof window === 'undefined') return false
  // @ts-expect-error — Capacitor se inyecta en runtime en el shell nativo
  const capacitor = window.Capacitor
  return !!capacitor?.isNativePlatform?.() && capacitor.getPlatform?.() === 'android'
}

// TODO: quitar este badge una vez que quede confirmado que el switch de
// ícono funciona en dispositivo real — es solo para diagnosticar sin
// necesitar ADB ni remote debugging, se ve en la esquina de la pantalla.
type DebugState = {
  step: string
  native: boolean
  moduleEnabled?: boolean
  variantsCount?: number
  targetKey?: string
  currentKey?: string
  result?: string
}

/**
 * Aplica en segundo plano el ícono del launcher que corresponda según
 * `app_icon_variants` (manual o por ventana de fechas — ver
 * ResolveActiveIconKey). No bloquea ni muestra nada: si falla (offline,
 * módulo apagado, variante no empaquetada aún) simplemente no cambia
 * nada y lo reintenta en el próximo chequeo. Sin efecto en web/iOS.
 */
export function AppIconSync() {
  const [debug, setDebug] = useState<DebugState>({ step: 'iniciando', native: isNativeAndroid() })

  useEffect(() => {
    const native = isNativeAndroid()
    if (!native) {
      setDebug({ step: 'no es Android nativo — no aplica', native })
      return
    }

    let cancelled = false

    async function sync() {
      try {
        const supabase = createClient()

        // El módulo se puede apagar desde /modules sin tocar código,
        // mismo patrón que `app_updates`.
        const { data: moduleRow } = await supabase
          .from('modules')
          .select('enabled')
          .eq('key', 'app_icon')
          .maybeSingle()
        setDebug((d) => ({ ...d, step: 'módulo revisado', moduleEnabled: moduleRow?.enabled ?? true }))
        if (moduleRow && moduleRow.enabled === false) {
          setDebug((d) => ({ ...d, step: 'módulo app_icon apagado — no aplica' }))
          return
        }

        const repo = new SupabaseAppIconRepository(supabase)
        const variants = await repo.findAll()
        setDebug((d) => ({ ...d, step: 'variantes leídas', variantsCount: variants.length }))
        if (cancelled || variants.length === 0) return

        const targetKey = new ResolveActiveIconKey().execute(variants)
        const { key: currentKey } = await AppIcon.getIcon()
        setDebug((d) => ({ ...d, step: 'comparando', targetKey, currentKey }))
        if (targetKey === currentKey) {
          setDebug((d) => ({ ...d, step: 'ya coincide, nada que hacer' }))
          return
        }

        const result = await AppIcon.setIcon({ key: targetKey })
        setDebug((d) => ({
          ...d,
          step: result?.success ? 'setIcon OK (la app puede cerrarse ahora)' : 'setIcon falló',
          result: result?.success ? 'success' : `reason=${result?.reason ?? 'desconocida'}`,
        }))
        if (!result?.success) {
          // No es un error: la variante activa todavía no está
          // empaquetada en este build — se reintenta solo cuando una
          // nueva versión la incluya.
          console.warn('[AppIconSync] no se aplicó el ícono:', result?.reason ?? 'sin razón', { targetKey, currentKey })
        }
      } catch (err) {
        setDebug((d) => ({ ...d, step: 'excepción', result: String(err) }))
        console.warn('[AppIconSync] sync falló:', err)
      }
    }

    sync()
    const interval = setInterval(sync, RECHECK_MS)
    return () => {
      cancelled = true
      clearInterval(interval)
    }
  }, [])

  return (
    <div
      style={{
        position: 'fixed',
        bottom: 4,
        left: 4,
        zIndex: 9999,
        fontSize: 9,
        lineHeight: 1.3,
        fontFamily: 'monospace',
        color: '#0f0',
        background: 'rgba(0,0,0,0.75)',
        padding: '4px 6px',
        borderRadius: 6,
        maxWidth: '90vw',
        pointerEvents: 'none',
      }}
    >
      icon-debug: {debug.step}
      {debug.moduleEnabled !== undefined && ` | módulo=${debug.moduleEnabled}`}
      {debug.variantsCount !== undefined && ` | variantes=${debug.variantsCount}`}
      {debug.targetKey && ` | target=${debug.targetKey}`}
      {debug.currentKey && ` | actual=${debug.currentKey}`}
      {debug.result && ` | ${debug.result}`}
    </div>
  )
}
