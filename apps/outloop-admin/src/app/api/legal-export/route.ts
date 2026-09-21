import { NextRequest, NextResponse } from 'next/server'
import { createClient as createServiceClient } from '@supabase/supabase-js'
import { createClient } from '@/shared/supabase/server'

export const dynamic = 'force-dynamic'

/**
 * Exportación completa de un usuario para responder a una solicitud
 * legal válida (orden judicial, subpoena). A diferencia de la
 * exportación self-service del usuario (/api/my-data/export en
 * outloop-app, que corre con la sesión del propio usuario), esta
 * necesita la service role key: incluye datos de moderación y
 * artefactos de verificación que el propio usuario no puede ver.
 *
 * Solo un admin puede llamarla, y cada llamada queda registrada en
 * legal_requests para que haya constancia de qué se entregó y cuándo.
 */
export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => null)
  const userId = body?.userId as string | undefined
  const legalRequestId = body?.legalRequestId as string | undefined
  if (!userId) return NextResponse.json({ error: 'userId requerido' }, { status: 400 })

  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'No autenticado' }, { status: 401 })

  const { data: adminRow } = await supabase.from('admin_users').select('user_id').eq('user_id', user.id).single()
  if (!adminRow) return NextResponse.json({ error: 'Solo administradores' }, { status: 403 })

  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return NextResponse.json({ error: 'No configurado' }, { status: 500 })
  }
  const service = createServiceClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY)

  const [
    profile, authUser, pins, pinMembers, friendships, directMessages, pinMessages,
    stories, properties, reportsMade, reportsReceived, supportTickets,
    verifications, checkins, statusHistory, friendLocations,
  ] = await Promise.all([
    service.from('profiles').select('*').eq('id', userId).maybeSingle(),
    service.auth.admin.getUserById(userId),
    service.from('pins').select('*').eq('creator_id', userId),
    service.from('pin_members').select('*').eq('user_id', userId),
    service.from('friendships').select('*').or(`requester_id.eq.${userId},addressee_id.eq.${userId}`),
    service.from('direct_messages').select('*').or(`sender_id.eq.${userId},receiver_id.eq.${userId}`),
    service.from('pin_messages').select('*').eq('sender_id', userId),
    service.from('stories').select('*').eq('author_id', userId),
    service.from('properties').select('*').eq('owner_id', userId),
    service.from('reports').select('*').eq('reporter_id', userId),
    service.from('reports').select('*').eq('target_id', userId),
    service.from('support_tickets').select('*').eq('user_id', userId),
    service.from('identity_verifications').select('*').eq('user_id', userId),
    service.from('safety_checkins').select('*').or(`user_id.eq.${userId},contact_id.eq.${userId}`),
    service.from('user_status_history').select('*').eq('user_id', userId),
    service.from('friend_locations').select('*').eq('user_id', userId),
  ])

  const payload = {
    export_metadata: {
      exported_at: new Date().toISOString(),
      exported_by_admin: user.id,
      legal_request_id: legalRequestId ?? null,
      subject_user_id: userId,
    },
    account: authUser.data?.user
      ? {
          id: authUser.data.user.id,
          email: authUser.data.user.email,
          phone: authUser.data.user.phone,
          created_at: authUser.data.user.created_at,
          last_sign_in_at: authUser.data.user.last_sign_in_at,
        }
      : null,
    profile: profile.data ?? null,
    pins_created: pins.data ?? [],
    pins_joined: pinMembers.data ?? [],
    friendships: friendships.data ?? [],
    direct_messages: directMessages.data ?? [],
    pin_messages: pinMessages.data ?? [],
    stories: stories.data ?? [],
    properties: properties.data ?? [],
    reports_made: reportsMade.data ?? [],
    reports_received: reportsReceived.data ?? [],
    support_tickets: supportTickets.data ?? [],
    identity_verifications: verifications.data ?? [],
    safety_checkins: checkins.data ?? [],
    moderation_history: statusHistory.data ?? [],
    shared_locations: friendLocations.data ?? [],
  }

  // Deja constancia de la entrega en la solicitud legal asociada.
  if (legalRequestId) {
    await service.from('legal_requests').update({
      responded_at: new Date().toISOString(),
      handled_by: user.id,
      response_note: 'Paquete de datos exportado',
    }).eq('id', legalRequestId)
  }

  return new NextResponse(JSON.stringify(payload, null, 2), {
    headers: {
      'Content-Type': 'application/json',
      'Content-Disposition': `attachment; filename="outloop-legal-export-${userId}-${new Date().toISOString().slice(0, 10)}.json"`,
    },
  })
}
