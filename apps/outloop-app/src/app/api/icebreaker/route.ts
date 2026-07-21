import { NextRequest, NextResponse } from 'next/server'

export const dynamic = 'force-dynamic'

const cooldownMap = new Map<string, number>()
const COOLDOWN_MS = 10 * 60 * 1000

export async function POST(req: NextRequest) {
  try {
    const { pinId } = await req.json()
    if (!pinId) return NextResponse.json({ error: 'pinId requerido' }, { status: 400 })

    const { createClient } = await import('@/lib/supabase/server')
    const { GoogleGenerativeAI } = await import('@google/generative-ai')

    const supabase = await createClient()

    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return NextResponse.json({ error: 'No autorizado' }, { status: 401 })

    const { data: membership } = await supabase
      .from('pin_members')
      .select('pin_id')
      .eq('pin_id', pinId)
      .eq('user_id', user.id)
      .eq('status', 'active')
      .single()

    if (!membership) return NextResponse.json({ error: 'No eres miembro' }, { status: 403 })

    // VIP (plan `user_vip_monthly`, ver 2026-advertising-and-vip.sql)
    // omite el cooldown por completo — puede forzar un icebreaker
    // nuevo para todo el grupo aunque otro miembro lo haya generado
    // hace poco. El cooldown sigue aplicando para el resto.
    const { data: requesterProfile } = await supabase
      .from('profiles')
      .select('pro_until')
      .eq('id', user.id)
      .single()

    const isVip = !!requesterProfile?.pro_until && new Date(requesterProfile.pro_until) > new Date()

    if (!isVip) {
      const lastGen = cooldownMap.get(pinId)
      if (lastGen && Date.now() - lastGen < COOLDOWN_MS) {
        const mins = Math.ceil((COOLDOWN_MS - (Date.now() - lastGen)) / 60000)
        return NextResponse.json({ error: `Espera ${mins} min para generar otro` }, { status: 429 })
      }

      const { data: cached } = await supabase
        .from('icebreakers')
        .select('content, generated_at')
        .eq('pin_id', pinId)
        .single()

      if (cached) {
        const age = Date.now() - new Date(cached.generated_at).getTime()
        if (age < COOLDOWN_MS) return NextResponse.json({ content: cached.content, cached: true })
      }
    }

    const { data: pin } = await supabase
      .from('pins')
      .select(`title, category, description,
        members:pin_members(
          profile:profiles(display_name, interests, is_local, home_country)
        )`)
      .eq('id', pinId)
      .single()

    if (!pin) return NextResponse.json({ error: 'Pin no encontrado' }, { status: 404 })

    const members = (pin.members as unknown as { profile: { display_name: string; interests: string[]; is_local: boolean; home_country?: string } | null }[])
      .filter((m) => m.profile)
      .map((m) => ({
        name: m.profile!.display_name,
        interests: (m.profile!.interests ?? []).join(', ') || 'variados',
        origin: m.profile!.is_local ? 'local de Medellín' : `visitante de ${m.profile!.home_country ?? 'otro país'}`,
      }))

    const geminiKey = process.env.GEMINI_API_KEY
    if (!geminiKey) throw new Error('GEMINI_API_KEY no configurada')
    const genAI = new GoogleGenerativeAI(geminiKey)
    const model = genAI.getGenerativeModel({
      model: 'gemini-1.5-flash',
      generationConfig: { maxOutputTokens: 200, temperature: 0.85 },
    })

    const result = await model.generateContent(
      `Eres el asistente de Outloop, app de conexión social en Medellín.
Genera UN icebreaker en ESPAÑOL para este grupo que se va a encontrar en persona.

Outloop: "${pin.title}" (${pin.category})${pin.description ? `\nContexto: ${pin.description}` : ''}

Miembros:
${members.map(m => `- ${m.name} (${m.origin}): ${m.interests}`).join('\n')}

Una sola pregunta o dinámica concreta. Máximo 2-3 oraciones. Solo el icebreaker.`
    )

    const content = result.response.text().trim()
    if (!content) throw new Error('Respuesta vacía')

    cooldownMap.set(pinId, Date.now())

    await supabase.from('pin_messages').insert({
      pin_id: pinId, sender_id: user.id, content, type: 'icebreaker',
    })
    await supabase.from('icebreakers').upsert({
      pin_id: pinId, content,
      generated_at: new Date().toISOString(),
      model_used: 'gemini-1.5-flash',
    })

    return NextResponse.json({ content })
  } catch (err: any) {
    console.error('Icebreaker error:', err)
    if (err?.status === 429) {
      return NextResponse.json({ error: 'Límite alcanzado. Intenta en unos minutos.' }, { status: 429 })
    }
    return NextResponse.json({ error: 'Error generando icebreaker' }, { status: 500 })
  }
}
