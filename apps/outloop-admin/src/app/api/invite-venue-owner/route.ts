import { NextRequest, NextResponse } from 'next/server'
import { createClient as createServiceClient } from '@supabase/supabase-js'
import { createClient } from '@/shared/supabase/server'

export const dynamic = 'force-dynamic'

/**
 * Complementa el auto-registro de outloop-venues: un admin también
 * puede invitar directamente al dueño de un venue que ya existía en
 * el sistema (ej. cargado a mano) o que perdió el correo original de
 * invitación. Igual que el invite del propio dashboard de negocios —
 * ver apps/outloop-venues/src/app/api/invite-member — pero acá el
 * check de permiso es is_admin en vez de dueño del venue.
 */
export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => null)
  const email = (body?.email as string | undefined)?.trim().toLowerCase()
  const venueId = body?.venueId as string | undefined
  const role = (body?.role as string | undefined) === 'staff' ? 'staff' : 'owner'
  if (!email || !email.includes('@') || !venueId) {
    return NextResponse.json({ error: 'Correo o negocio inválido' }, { status: 400 })
  }

  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'No autenticado' }, { status: 401 })

  const { data: adminRow } = await supabase.from('admin_users').select('user_id').eq('user_id', user.id).single()
  if (!adminRow) return NextResponse.json({ error: 'Solo administradores pueden invitar' }, { status: 403 })

  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return NextResponse.json({ error: 'Invitaciones no configuradas en este entorno' }, { status: 500 })
  }
  const admin = createServiceClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY)

  const { error: rowError } = await admin
    .from('venue_members')
    .insert({ venue_id: venueId, email, role, invited_by: user.id })
  if (rowError) {
    if (rowError.code === '23505') {
      return NextResponse.json({ error: 'Esa persona ya está invitada a este negocio' }, { status: 409 })
    }
    return NextResponse.json({ error: rowError.message }, { status: 500 })
  }

  const venuesUrl = process.env.NEXT_PUBLIC_VENUES_URL ?? 'http://localhost:3002'
  const { error: inviteError } = await admin.auth.admin.inviteUserByEmail(email, { redirectTo: `${venuesUrl}/invite` })
  if (inviteError) {
    return NextResponse.json({ error: 'La invitación se registró, pero no pudimos mandar el correo. Intenta de nuevo.' }, { status: 502 })
  }

  return NextResponse.json({ ok: true })
}
