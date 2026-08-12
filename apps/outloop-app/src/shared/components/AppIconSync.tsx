'use client'

import { useEffect } from 'react'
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

// Aplicar el ícono implica matar el proceso del lado nativo (ver
// AppIconPlugin.java) — no hay forma de refrescar el ícono del launcher
// en Samsung/MIUI/etc sin eso. Con la app VISIBLE, ese kill se siente
// como "la app se cerró sola" por más que se auto-relance después. Con
// la app en BACKGROUND es 100% invisible: el usuario no está mirando la
// pantalla, y si vuelve a abrirla más tarde arranca en frío con el
// ícono nuevo ya puesto — indistinguible de una apertura normal.
//
// Por eso acá NUNCA se aplica el cambio con `document.visibilityState
// === 'visible'`: si hay un cambio pendiente y la app está visible, se
// deja pasar (se vuelve a chequear en el próximo poll o, más importante,
// en cuanto la pestaña pase a 'hidden' — ver el listener de
// `visibilitychange` más abajo, que es el disparador real en la
// práctica; el intervalo de 30 min es solo una red de seguridad).
function isAppVisible(): boolean {
  return typeof document === 'undefined' || document.visibilityState === 'visible'
}

/**
 * Aplica en segundo plano el ícono del launcher que corresponda según
 * `app_icon_variants` (manual o por ventana de fechas — ver
 * ResolveActiveIconKey). No bloquea ni muestra nada: si falla (offline,
 * módulo apagado, variante no empaquetada aún) simplemente no cambia
 * nada y lo reintenta en el próximo chequeo. Sin efecto en web/iOS.
 *
 * El cambio real (que implica matar el proceso nativo, ver
 * AppIconPlugin.java) solo se dispara con la app en BACKGROUND — nunca
 * mientras el usuario la está mirando. Chequeamos si hace falta un
 * cambio al montar y cada RECHECK_MS, pero el disparador real de
 * "aplicar ahora" es el evento `visibilitychange` pasando a 'hidden'.
 * Si detectamos un cambio pendiente con la app visible, no hacemos
 * nada más que loguearlo — queda pendiente hasta que el usuario salga
 * de la app (a otra app, al home, apague pantalla, etc).
 *
 * No renderiza UI a propósito — este componente corre siempre que la app
 * está abierta, así que no debe agregar nada visible a la pantalla. Si
 * hace falta diagnosticar el flujo sin ADB/remote debugging, mirar la
 * consola del WebView (los mensajes quedan bajo el prefijo
 * "[AppIconSync]").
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

        if (isAppVisible()) {
          // Hay un cambio pendiente, pero aplicarlo ahora implicaría
          // matar el proceso con la app en pantalla — se posterga. Se
          // vuelve a intentar en el próximo poll, y sobre todo en
          // cuanto dispare el listener de visibilitychange de abajo.
          console.debug('[AppIconSync] cambio pendiente, esperando a que la app pase a background', { targetKey, currentKey })
          return
        }

        const result = await AppIcon.setIcon({ key: targetKey, silent: true })
        if (!result?.success) {
          // No es un error: la variante activa todavía no está
          // empaquetada en este build — se reintenta solo cuando una
          // nueva versión la incluya.
          console.debug('[AppIconSync] no se aplicó el ícono:', result?.reason ?? 'sin razón', { targetKey, currentKey })
        }
      } catch (err) {
        console.warn('[AppIconSync] sync falló:', err)
      }
    }

    function handleVisibilityChange() {
      if (document.visibilityState === 'hidden') {
        // La app acaba de pasar a background — es el momento ideal
        // (invisible para el usuario) para aplicar cualquier cambio de
        // ícono pendiente. Re-corremos sync() completo en vez de
        // guardar la key pendiente en una variable aparte: así siempre
        // se aplica el estado más fresco de Supabase, no uno que pudo
        // haber quedado stale desde el último poll (hasta 30 min atrás).
        sync()
      }
    }

    sync()
    const interval = setInterval(sync, RECHECK_MS)
    document.addEventListener('visibilitychange', handleVisibilityChange)
    return () => {
      cancelled = true
      clearInterval(interval)
      document.removeEventListener('visibilitychange', handleVisibilityChange)
    }
  }, [])

  return null
}
