import { NextRequest, NextResponse } from 'next/server'
import { createServerClient } from '@supabase/ssr'

export const dynamic = 'force-dynamic'

/**
 * Portabilidad de datos (GDPR art. 20) — el usuario descarga TODO lo
 * suyo en un JSON legible, sin tener que pedírselo a un admin.
 *
 * Corre con la sesión del propio usuario (anon key + cookies), NO con
 * la service role key: así el RLS sigue aplicando y es imposible que
 * un bug acá filtre datos de otra persona. Cada consulta ya está
 * acotada por user_id igual, pero la defensa en profundidad importa
 * justo en el endpoint que junta todo en un solo lugar.
 */
export async function GET(request: NextRequest) {
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { cookies: { getAll: () => request.cookies.getAll(), setAll: () => {} } }
  )

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'No autenticado' }, { status: 401 })

  const uid = user.id

  const [
    profile, pins, pinMembers, friendships, directMessages, stories,
    properties, reportsMade, supportTickets, verifications, checkins, statusHistory,
  ] = await Promise.all([
    supabase.from('profiles').select('*').eq('id', uid).maybeSingle(),
    supabase.from('pins').select('*').eq('creator_id', uid),
    supabase.from('pin_members').select('*').eq('user_id', uid),
    supabase.from('friendships').select('*').or(`requester_id.eq.${uid},addressee_id.eq.${uid}`),
    supabase.from('direct_messages').select('*').or(`sender_id.eq.${uid},receiver_id.eq.${uid}`),
    supabase.from('stories').select('*').eq('author_id', uid),
    supabase.from('properties').select('*').eq('owner_id', uid),
    supabase.from('reports').select('*').eq('reporter_id', uid),
    supabase.from('support_tickets').select('*').eq('user_id', uid),
    supabase.from('identity_verifications').select('id, method, status, submitted_at, reviewed_at').eq('user_id', uid),
    supabase.from('safety_checkins').select('*').or(`user_id.eq.${uid},contact_id.eq.${uid}`),
    supabase.from('user_status_history').select('action, reason, created_at').eq('user_id', uid),
  ])

  const payload = {
    exported_at: new Date().toISOString(),
    account: { id: uid, email: user.email, created_at: user.created_at },
    profile: profile.data ?? null,
    pins_created: pins.data ?? [],
    pins_joined: pinMembers.data ?? [],
    friendships: friendships.data ?? [],
    direct_messages: directMessages.data ?? [],
    stories: stories.data ?? [],
    properties: properties.data ?? [],
    reports_made: reportsMade.data ?? [],
    support_tickets: supportTickets.data ?? [],
    // Sin selfie_path ni provider_result a propósito: son artefactos
    // internos de la revisión, no datos personales que el usuario haya
    // aportado para llevarse.
    identity_verifications: verifications.data ?? [],
    safety_checkins: checkins.data ?? [],
    moderation_history: statusHistory.data ?? [],
  }

  return new NextResponse(JSON.stringify(payload, null, 2), {
    headers: {
      'Content-Type': 'application/json',
      'Content-Disposition': `attachment; filename="outloop-mis-datos-${new Date().toISOString().slice(0, 10)}.json"`,
    },
  })
}
