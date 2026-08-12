'use client'

import { useEffect, useCallback, useRef } from 'react'

/**
 * Notificaciones LOCALES del sistema operativo — las dispara la app
 * misma (no un servidor de push) cuando recibe algo por Realtime
 * mientras sigue viva (foreground o background reciente). Cubre "no
 * estoy mirando la pantalla de chat en este momento, pero la app
 * sigue corriendo" — NO cubre "la app está completamente cerrada"
 * (para eso hace falta FCM/push real, ver la nota en
 * capacitor.config.ts).
 *
 * import dinámico del plugin adentro de cada función: en web (o en
 * SSR) el paquete @capacitor/local-notifications igual se resuelve,
 * pero llamarlo fuera de una plataforma nativa no debe romper nada —
 * se guarda con Capacitor.isNativePlatform() antes de cualquier
 * llamada real.
 */
export function useLocalNotifications() {
  const requestedRef = useRef(false)

  useEffect(() => {
    if (requestedRef.current) return
    requestedRef.current = true

    ;(async () => {
      const { Capacitor } = await import('@capacitor/core')
      if (!Capacitor.isNativePlatform()) return

      const { LocalNotifications } = await import('@capacitor/local-notifications')
      // En Android 13+ (API 33) esto es un permiso runtime real —
      // AndroidManifest.xml ya declara POST_NOTIFICATIONS, pero sin
      // este request explícito el sistema nunca muestra el diálogo y
      // las notificaciones quedan bloqueadas en silencio.
      const perms = await LocalNotifications.checkPermissions()
      if (perms.display !== 'granted') {
        await LocalNotifications.requestPermissions()
      }
    })()
  }, [])

  const notify = useCallback(async (title: string, body: string, extra?: Record<string, unknown>) => {
    const { Capacitor } = await import('@capacitor/core')
    if (!Capacitor.isNativePlatform()) return

    const { LocalNotifications } = await import('@capacitor/local-notifications')
    const perms = await LocalNotifications.checkPermissions()
    if (perms.display !== 'granted') return

    await LocalNotifications.schedule({
      notifications: [{
        // id numérico simple — no necesita ser único a largo plazo,
        // solo evita colisión entre notificaciones disparadas casi
        // juntas en la misma sesión.
        id: Math.floor(Math.random() * 2_147_483_647),
        title,
        body,
        extra,
        smallIcon: 'ic_stat_notify',
        iconColor: '#7c5cff',
      }],
    })
  }, [])

  return { notify }
}
