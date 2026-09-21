import { NextRequest, NextResponse } from 'next/server'
import { createServerClient } from '@supabase/ssr'
import { createClient as createServiceClient } from '@supabase/supabase-js'
import { TruoraIdentityVerificationProvider } from '@/modules/identity-verification/infrastructure/TruoraIdentityVerificationProvider'

export const dynamic = 'force-dynamic'

/**
 * Arranca un proceso de verificación de identidad por cédula con
 * Truora. Server-side porque necesita la API key del proveedor
 * (secreta) y la service role key (para insertar la fila de
 * identity_verifications sin depender de qué políticas de RLS
 * apliquen a este caso puntual).
 */
export async function POST(request: NextRequest) {
  const anon = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { cookies: { getAll: () => request.cookies.getAll(), setAll: () => {} } }
  )
  const { data: { user } } = await anon.auth.getUser()
  if (!user) return NextResponse.json({ error: 'No autenticado' }, { status: 401 })

  if (!process.env.TRUORA_API_KEY || !process.env.TRUORA_WEBHOOK_PUBLIC_KEY) {
    return NextResponse.json(
      { error: 'La verificación por cédula todavía no está configurada. Usa la verificación por selfie mientras tanto.' },
      { status: 501 }
    )
  }

  const provider = new TruoraIdentityVerificationProvider(
    process.env.TRUORA_API_KEY,
    process.env.TRUORA_WEBHOOK_PUBLIC_KEY,
    `${request.nextUrl.origin}/security`
  )

  try {
    const { redirectUrl, referenceId } = await provider.startVerification(user.id)

    if (!process.env.SUPABASE_SERVICE_ROLE_KEY) {
      return NextResponse.json({ error: 'Falta configuración del servidor' }, { status: 500 })
    }
    const service = createServiceClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY)
    const { error } = await service.from('identity_verifications').insert({
      user_id: user.id,
      method: 'third_party',
      status: 'pending',
      provider: provider.name,
      provider_reference_id: referenceId,
    })
    if (error) {
      if (error.code === '23505') {
        return NextResponse.json({ error: 'Ya tienes una verificación pendiente.' }, { status: 409 })
      }
      throw new Error(error.message)
    }

    return NextResponse.json({ redirectUrl })
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'No se pudo iniciar la verificación' }, { status: 502 })
  }
}
