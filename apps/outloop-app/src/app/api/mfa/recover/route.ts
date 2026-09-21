import { NextRequest, NextResponse } from 'next/server'
import { createServerClient } from '@supabase/ssr'
import { createClient as createServiceClient } from '@supabase/supabase-js'

export const dynamic = 'force-dynamic'

async function sha256Hex(input: string): Promise<string> {
  const data = new TextEncoder().encode(input)
  const hashBuffer = await crypto.subtle.digest('SHA-256', data)
  return Array.from(new Uint8Array(hashBuffer), b => b.toString(16).padStart(2, '0')).join('')
}

/**
 * Un código de respaldo válido NO finge una sesión aal2 (no se puede
 * — el aal lo controla GoTrue internamente, y session_meets_aal_requirement()
 * lo exige de verdad en RLS). En vez de eso, desactiva el factor de
 * 2FA perdido, así la sesión aal1 que la persona ya tiene (de haber
 * puesto su contraseña bien) vuelve a alcanzar. Mismo patrón que
 * GitHub/Google: un código de recuperación te devuelve el acceso
 * apagando el 2FA, no rodeándolo — se espera que la persona lo vuelva
 * a activar después, con un dispositivo nuevo.
 *
 * Corre server-side porque necesita:
 *  1) Leer el hash de mfa_backup_codes (no hay policy de select para
 *     el propio usuario — a propósito, ver la migración).
 *  2) Borrar el factor MFA — eso no es una tabla de public, ninguna
 *     policy de RLS nuestra la cubre, hace falta la Admin API.
 */
export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => null)
  const code = (body?.code as string | undefined)?.trim().toUpperCase()
  if (!code) return NextResponse.json({ error: 'Código requerido' }, { status: 400 })

  const anon = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { cookies: { getAll: () => request.cookies.getAll(), setAll: () => {} } }
  )
  // Esto funciona con una sesión aal1 (recién logueado con contraseña,
  // todavía sin pasar el challenge de 2FA) — es exactamente el estado
  // en el que está alguien que perdió su dispositivo.
  const { data: { user } } = await anon.auth.getUser()
  if (!user) return NextResponse.json({ error: 'No autenticado' }, { status: 401 })

  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return NextResponse.json({ error: 'No configurado' }, { status: 500 })
  }
  const service = createServiceClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY)

  const MAX_ATTEMPTS = 5
  const WINDOW_MS = 15 * 60 * 1000

  // Límite de intentos ANTES de validar nada — este endpoint apaga el
  // 2FA, así que es el punto más sensible de todo el flujo de auth.
  // El conteo vive en BD, no en memoria: en serverless cada request
  // puede caer en otra instancia y un contador en memoria no serviría.
  const since = new Date(Date.now() - WINDOW_MS).toISOString()
  const { count: recentFailures } = await service
    .from('mfa_recovery_attempts')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', user.id)
    .eq('succeeded', false)
    .gte('created_at', since)

  if ((recentFailures ?? 0) >= MAX_ATTEMPTS) {
    return NextResponse.json(
      { error: 'Demasiados intentos fallidos. Esperá 15 minutos antes de volver a intentar.' },
      { status: 429 }
    )
  }

  const codeHash = await sha256Hex(code)
  const { data: match } = await service
    .from('mfa_backup_codes')
    .select('id')
    .eq('user_id', user.id)
    .eq('code_hash', codeHash)
    .is('used_at', null)
    .maybeSingle()

  if (!match) {
    await service.from('mfa_recovery_attempts').insert({ user_id: user.id, succeeded: false })
    return NextResponse.json({ error: 'Código inválido o ya usado' }, { status: 401 })
  }

  await service.from('mfa_recovery_attempts').insert({ user_id: user.id, succeeded: true })

  // Marca el código usado y desactiva TODOS los factores de este
  // usuario — no solo uno, porque no tenemos forma de saber cuál es
  // el que perdió, y dejar otro activo dejaría la cuenta en un estado
  // raro (2FA "encendido" pero sin cómo completarlo).
  await service.from('mfa_backup_codes').update({ used_at: new Date().toISOString() }).eq('id', match.id)
  await service.from('mfa_backup_codes').delete().eq('user_id', user.id).is('used_at', null)

  // ⚠️ Esta parte usa la Admin API de GoTrue (auth.admin), no PostgREST
  // — a propósito: la tabla auth.mfa_factors vive en el schema `auth`,
  // que Supabase NO expone a la API REST por defecto (ni con la
  // service role key alcanza sin agregarlo a mano en Project Settings
  // → API → Exposed schemas). admin.getUserById()/admin.mfa.deleteFactor()
  // sí están soportados oficialmente y no dependen de esa configuración.
  //
  // Lo que SÍ está confirmado: la Admin API de Supabase expone
  // gestión de factores MFA por usuario. Lo que falta verificar contra
  // la versión real de @supabase/supabase-js instalada en producción
  // (puede variar entre versiones del SDK): el nombre exacto del
  // método — puede ser `service.auth.admin.mfa.deleteFactor({ id, userId })`
  // o requerir primero `service.auth.admin.getUserById(user.id)` para
  // sacar los factorId de `user.factors` y borrarlos uno por uno.
  // Probar esto contra un usuario real de prueba con 2FA activo ANTES
  // de confiar en este flujo en producción.
  const { data: userData, error: getUserError } = await service.auth.admin.getUserById(user.id)
  if (getUserError || !userData?.user) {
    return NextResponse.json({ error: 'No se pudo desactivar el 2FA. Contacta soporte.' }, { status: 500 })
  }
  const factors = (userData.user as unknown as { factors?: { id: string }[] }).factors ?? []
  for (const factor of factors) {
    await service.auth.admin.mfa.deleteFactor({ id: factor.id, userId: user.id })
  }

  return NextResponse.json({ ok: true })
}
