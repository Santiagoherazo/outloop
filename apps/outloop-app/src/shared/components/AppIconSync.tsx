'use client'

import { useEffect } from 'react'
import { createClient } from '@/lib/supabase/client'
import { SupabaseAppIconRepository } from '@/modules/app-icon/infrastructure/SupabaseAppIconRepository'
import { ResolveActiveIconKey } from '@/modules/app-icon/application'
import { AppIcon } from '@/lib/native/appIcon'

const RECHECK_MS = 30 * 60 * 1000 // cada 30 min — no es urgente, no vale la pena chequear más seguido

function isNativeAndroid(): boolean {
  if (typeof window === 'undefined') return false
  // @ts-expect-error — Capacitor se inyecta en runtime en el shell nativo
  const capacitor = window.Capacitor
  return !!capacitor?.isNativePlatform?.() && capacitor.getPlatform?.() === 'android'
}

/**
 * Aplica en segundo plano el ícono del launcher que corresponda según
 * `app_icon_variants` (manual o por ventana de fechas — ver
 * ResolveActiveIconKey). No bloquea ni muestra nada: si falla (offline,
 * módulo apagado, variante no empaquetada aún) simplemente no cambia
 * nada y lo reintenta en el próximo chequeo. Sin efecto en web/iOS.
 */
export function AppIconSync() {
  useEffect(() => {
    if (!isNativeAndroid()) return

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
        if (moduleRow && moduleRow.enabled === false) return

        const repo = new SupabaseAppIconRepository(supabase)
        const variants = await repo.findAll()
        if (cancelled || variants.length === 0) return

        const targetKey = new ResolveActiveIconKey().execute(variants)
        const { key: currentKey } = await AppIcon.getIcon()
        if (targetKey === currentKey) return

        const result = await AppIcon.setIcon({ key: targetKey })
        if (!result?.success) {
          // No es un error: la variante activa todavía no está
          // empaquetada en este build — se reintenta solo cuando una
          // nueva versión la incluya. Se deja el log para poder
          // diagnosticar desde `adb logcat` o remote debugging sin
          // tener que inspeccionar el estado a mano.
          console.warn('[AppIconSync] no se aplicó el ícono:', result?.reason ?? 'sin razón', { targetKey, currentKey })
        }
      } catch (err) {
        // No interrumpe el uso de la app — pero sí queda logueado.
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

  return null
}
