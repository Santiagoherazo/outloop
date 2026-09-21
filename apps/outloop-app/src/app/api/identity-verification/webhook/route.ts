import { NextRequest, NextResponse } from 'next/server'
import { createClient as createServiceClient } from '@supabase/supabase-js'
import { TruoraIdentityVerificationProvider } from '@/modules/identity-verification/infrastructure/TruoraIdentityVerificationProvider'

export const dynamic = 'force-dynamic'

/**
 * Webhook de Truora — no hay sesión de usuario acá (lo llama Truora,
 * no un navegador), así que todo pasa con la service role key. La
 * verificación de que el payload realmente vino de Truora ocurre
 * DENTRO de provider.parseWebhook (valida la firma JWT) — si eso
 * falla, ni llegamos a tocar la base de datos.
 */
export async function POST(request: NextRequest) {
  if (!process.env.TRUORA_API_KEY || !process.env.TRUORA_WEBHOOK_PUBLIC_KEY || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return NextResponse.json({ error: 'No configurado' }, { status: 501 })
  }

  const rawBody = await request.text()
  const headers = Object.fromEntries(request.headers.entries())

  const provider = new TruoraIdentityVerificationProvider(
    process.env.TRUORA_API_KEY,
    process.env.TRUORA_WEBHOOK_PUBLIC_KEY,
    `${request.nextUrl.origin}/security`
  )

  let result
  try {
    result = await provider.parseWebhook(rawBody, headers)
  } catch {
    // Firma inválida o payload corrupto — no es un webhook legítimo de
    // Truora. 401 en vez de 500 para que quede claro en los logs que
    // fue un intento de payload falso, no un bug nuestro.
    return NextResponse.json({ error: 'Firma inválida' }, { status: 401 })
  }

  if (result.status === 'pending') {
    // Truora también manda eventos intermedios (ej. "el usuario empezó
    // el flujo") — no hay nada que resolver todavía.
    return NextResponse.json({ ok: true })
  }

  const service = createServiceClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY)

  const { data: verification, error: findError } = await service
    .from('identity_verifications')
    .select('id, user_id, status')
    .eq('provider_reference_id', result.referenceId)
    .eq('provider', provider.name)
    .maybeSingle()

  if (findError || !verification) {
    return NextResponse.json({ error: 'No se encontró la solicitud correspondiente' }, { status: 404 })
  }
  if (verification.status !== 'pending') {
    return NextResponse.json({ ok: true }) // ya se resolvió antes — evita doble procesamiento si Truora reintenta el webhook
  }

  await service
    .from('identity_verifications')
    .update({
      status: result.status,
      provider_result: result.raw,
      reviewed_at: new Date().toISOString(),
    })
    .eq('id', verification.id)

  // Igual que la aprobación manual — el flag verified de profiles es
  // la ÚNICA fuente de verdad para el check azul en toda la app, sin
  // importar qué método se usó para verificar.
  if (result.status === 'approved') {
    await service.from('profiles').update({ verified: true }).eq('id', verification.user_id)
  }

  return NextResponse.json({ ok: true })
}
