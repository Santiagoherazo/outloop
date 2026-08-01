'use client'

import { useEffect, useRef } from 'react'
import { createClient } from '@/lib/supabase/client'

/**
 * Pide permiso de notificaciones push y registra el token FCM del
 * dispositivo en `push_tokens`. Sin esto, la Edge Function
 * `send-push` no tiene a quién mandarle nada — este hook es el lado
 * cliente de esa cadena.
 *
 * No hace nada si:
 * - no está corriendo en una plataforma nativa (Capacitor web/SSR), o
 * - el proyecto de Firebase todavía no está conectado (no hay
 *   `google-services.json` en el build de Android) — en ese caso
 *   `PushNotifications.register()` directamente no dispara el
 *   listener 'registration' y esto queda en silencio sin romper nada
 *   más de la app.
 */
export function usePushRegistration(userId: string | undefined | null) {
  const registeredRef = useRef(false)

  useEffect(() => {
    if (!userId || registeredRef.current) return

    ;(async () => {
      const { Capacitor } = await import('@capacitor/core')
      if (!Capacitor.isNativePlatform()) return

      const { PushNotifications } = await import('@capacitor/push-notifications')

      let permStatus = await PushNotifications.checkPermissions()
      if (permStatus.receive === 'prompt') {
        permStatus = await PushNotifications.requestPermissions()
      }
      if (permStatus.receive !== 'granted') return

      registeredRef.current = true

      PushNotifications.addListener('registration', async (token) => {
        const supabase = createClient()
        // upsert por token (no por user_id): el mismo usuario puede
        // tener la app en más de un dispositivo, cada uno con su
        // propio token — y si reinstala la app, Android puede
        // reasignarle un token que ya estaba guardado a nombre de
        // otra persona (poco común, pero pasa); el `unique(token)` de
        // la tabla + este upsert evitan filas duplicadas o huérfanas.
        await supabase.from('push_tokens').upsert(
          {
            user_id: userId,
            token: token.value,
            platform: Capacitor.getPlatform() === 'ios' ? 'ios' : 'android',
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'token' }
        )
      })

      PushNotifications.addListener('registrationError', (err) => {
        console.error('Error registrando push notifications:', err)
      })

      await PushNotifications.register()
    })()
  }, [userId])
}
