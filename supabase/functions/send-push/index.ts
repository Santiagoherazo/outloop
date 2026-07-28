// supabase/functions/send-push/index.ts
//
// Se dispara vía Database Webhook (configurado desde el dashboard de
// Supabase, no desde una migración SQL — los webhooks no son un
// objeto que se pueda crear con CREATE algo) cada vez que se inserta
// una fila en `public.notifications`. Busca los push_tokens del
// destinatario y le manda el push real a través de FCM HTTP v1.
//
// Por qué FCM y no otra cosa: es el único canal por el que Android
// puede despertar la app cuando el proceso ya está muerto — ver la
// nota completa en capacitor.config.ts del lado de la app. FCM en sí
// es gratis y sin límite de mensajes (lo que cobra Firebase son OTROS
// productos — Firestore, Cloud Functions más allá de la capa
// gratuita, Hosting — no el envío de push).
//
// ── Setup manual necesario (no lo puede hacer un script) ──────────
// 1. Crear un proyecto en https://console.firebase.google.com (plan
//    Spark, gratis) y agregarle una app Android con el package name
//    exacto `com.outloop.app` (ver applicationId en
//    apps/outloop-app/android/app/build.gradle).
// 2. Descargar `google-services.json` desde la consola de Firebase y
//    ponerlo en `apps/outloop-app/android/app/google-services.json`
//    (no se sube al repo — agregarlo a .gitignore si no está ya).
// 3. Generar una clave de cuenta de servicio: Firebase console →
//    ⚙️ Configuración del proyecto → Cuentas de servicio → Generar
//    nueva clave privada. Baja un archivo JSON.
// 4. Guardar ESE JSON completo (como un solo string) como secret de
//    este Edge Function:
//      supabase secrets set FIREBASE_SERVICE_ACCOUNT_JSON='{...}'
// 5. Deployar la función:
//      supabase functions deploy send-push
// 6. Crear el Database Webhook (dashboard → Database → Webhooks →
//    Create a new hook): tabla `notifications`, evento INSERT,
//    tipo "Supabase Edge Functions", apuntando a esta función.
//
// Sin los pasos 1-3, esta función no tiene cómo autenticarse contra
// Google y falla — pero el resto de la app (notificaciones in-app,
// notificaciones locales) sigue funcionando igual sin esto.

import { GoogleAuth } from 'npm:google-auth-library@9'
import { createClient } from 'npm:@supabase/supabase-js@2'

const FIREBASE_SERVICE_ACCOUNT_JSON = Deno.env.get('FIREBASE_SERVICE_ACCOUNT_JSON')
const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!

interface NotificationRow {
  id: string
  title: string
  body: string | null
  data: Record<string, unknown> | null
  target_type: 'all' | 'user'
  target_user_id: string | null
}

interface WebhookPayload {
  type: 'INSERT'
  table: string
  record: NotificationRow
}

async function getAccessToken(): Promise<string> {
  if (!FIREBASE_SERVICE_ACCOUNT_JSON) {
    throw new Error(
      'FIREBASE_SERVICE_ACCOUNT_JSON no configurado — ver los pasos 1-4 en el comentario de arriba de este archivo.'
    )
  }
  const credentials = JSON.parse(FIREBASE_SERVICE_ACCOUNT_JSON)
  const auth = new GoogleAuth({
    credentials,
    scopes: ['https://www.googleapis.com/auth/firebase.messaging'],
  })
  const client = await auth.getClient()
  const { token } = await client.getAccessToken()
  if (!token) throw new Error('No se pudo obtener un access token de Google')
  return token
}

Deno.serve(async (req) => {
  try {
    const payload: WebhookPayload = await req.json()
    if (payload.table !== 'notifications' || payload.type !== 'INSERT') {
      return new Response('ignorado', { status: 200 })
    }

    const notif = payload.record
    // Notificaciones 'all' (broadcast del admin a todo el mundo) no
    // se mandan como push individual acá — mandarle un push nativo a
    // TODA la base de usuarios de una sola inserción sería fácil de
    // usar mal (spam) y además FCM tiene mejores mecanismos para eso
    // (topics) que están fuera del alcance de este fix puntual. Solo
    // se manda push real para notificaciones dirigidas a un usuario
    // específico — que es exactamente el caso de los 3 triggers
    // nuevos (DM, invitación, solicitud de amistad).
    if (notif.target_type !== 'user' || !notif.target_user_id) {
      return new Response('no es una notificación dirigida a un usuario, se omite', { status: 200 })
    }

    const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY)
    const { data: tokens, error } = await supabase
      .from('push_tokens')
      .select('id, token')
      .eq('user_id', notif.target_user_id)

    if (error) throw error
    if (!tokens || tokens.length === 0) {
      return new Response('el usuario no tiene ningún dispositivo registrado', { status: 200 })
    }

    const credentials = JSON.parse(FIREBASE_SERVICE_ACCOUNT_JSON!)
    const projectId = credentials.project_id
    const accessToken = await getAccessToken()

    const staleTokenIds: string[] = []

    await Promise.all(
      tokens.map(async (row) => {
        const res = await fetch(
          `https://fcm.googleapis.com/v1/projects/${projectId}/messages:send`,
          {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${accessToken}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              message: {
                token: row.token,
                notification: {
                  title: notif.title,
                  body: notif.body ?? '',
                },
                data: notif.data
                  ? Object.fromEntries(Object.entries(notif.data).map(([k, v]) => [k, String(v)]))
                  : undefined,
                android: { priority: 'high' },
              },
            }),
          }
        )

        if (!res.ok) {
          const body = await res.text()
          // UNREGISTERED / NOT_FOUND: el token ya no es válido (app
          // desinstalada, token rotado) — se limpia de la tabla para
          // no seguir intentando mandarle nada en vano cada vez.
          if (res.status === 404 || body.includes('UNREGISTERED')) {
            staleTokenIds.push(row.id)
          } else {
            console.error(`FCM error para token ${row.id}:`, res.status, body)
          }
        }
      })
    )

    if (staleTokenIds.length > 0) {
      await supabase.from('push_tokens').delete().in('id', staleTokenIds)
    }

    return new Response('ok', { status: 200 })
  } catch (err) {
    console.error('send-push error:', err)
    return new Response(String(err), { status: 500 })
  }
})
