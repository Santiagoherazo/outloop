import { NextRequest, NextResponse } from 'next/server'
import { createServerClient } from '@supabase/ssr'
import { createClient as createServiceClient } from '@supabase/supabase-js'

export const dynamic = 'force-dynamic'

/**
 * Invitar a alguien requiere supabase.auth.admin.inviteUserByEmail(),
 * que solo funciona con la SERVICE ROLE KEY — una credencial que
 * jamás debe llegar al navegador. Por eso esto vive en una ruta de
 * servidor: (1) confirma quién llama usando su sesión normal (cookies,
 * misma cuenta anon-key que el resto del cliente), (2) verifica que
 * sea dueño de ese venue, y solo entonces usa el cliente privilegiado
 * para mandar el correo real y dejar la fila de venue_members lista.
 */
export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => null)
  const email = (body?.email as string | undefined)?.trim().toLowerCase()
  const venueId = body?.venueId as string | undefined
  if (!email || !email.includes('@') || !venueId) {
    return NextResponse.json({ error: 'Correo o negocio inválido' }, { status: 400 })
  }

  const anon = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { cookies: { getAll: () => request.cookies.getAll(), setAll: () => {} } }
  )
  const { data: { user } } = await anon.auth.getUser()
  if (!user) return NextResponse.json({ error: 'No autenticado' }, { status: 401 })

  const { data: ownerRow } = await anon
    .from('venue_members')
    .select('id')
    .eq('venue_id', venueId)
    .eq('user_id', user.id)
    .eq('role', 'owner')
    .not('accepted_at', 'is', null)
    .maybeSingle()
  if (!ownerRow) {
    return NextResponse.json({ error: 'Solo el dueño del negocio puede invitar al equipo' }, { status: 403 })
  }

  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return NextResponse.json({ error: 'Invitaciones no configuradas en este entorno' }, { status: 500 })
  }
  const admin = createServiceClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY)

  const { error: rowError } = await admin
    .from('venue_members')
    .insert({ venue_id: venueId, email, role: 'staff', invited_by: user.id })
  if (rowError) {
    if (rowError.code === '23505') {
      return NextResponse.json({ error: 'Esa persona ya está invitada a este negocio' }, { status: 409 })
    }
    return NextResponse.json({ error: rowError.message }, { status: 500 })
  }

  const redirectTo = `${request.nextUrl.origin}/invite`
  const { error: inviteError } = await admin.auth.admin.inviteUserByEmail(email, { redirectTo })
  if (inviteError) {
    // La fila ya quedó creada (pendiente) aunque el correo falle — se
    // puede reintentar la invitación después sin perder el registro.
    return NextResponse.json({ error: 'La invitación se registró, pero no pudimos mandar el correo. Intenta de nuevo.' }, { status: 502 })
  }

  return NextResponse.json({ ok: true })
}
