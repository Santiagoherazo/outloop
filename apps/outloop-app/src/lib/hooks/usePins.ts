'use client'

import { useEffect } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { createClient } from '@/lib/supabase/client'
import { Pin, PinCategory, PinDuration } from '@/types'
import { getExpiryDate } from '@/lib/utils'
import { LIABILITY_VERSION } from '@/lib/legal'

export function usePins(category?: PinCategory | null, city?: string) {
  const qc = useQueryClient()

  const query = useQuery({
    queryKey: ['pins', category, city],
    queryFn: async (): Promise<Pin[]> => {
      const supabase = createClient()
      let query = supabase
        .from('pins')
        .select(`
          id, title, description, category,
          lat, lng, city, venue_name, max_members,
          expires_at, status, meeting_point, created_at, creator_id,
          featured_until,
          creator:profiles!pins_creator_id_fkey(
            id, display_name, avatar_url, is_local, home_country
          ),
          member_count:pin_members(count)
        `)
        .eq('status', 'active')
        .gt('expires_at', new Date().toISOString())
        .order('featured_until', { ascending: false, nullsFirst: false })
        .order('created_at', { ascending: false })
        .limit(50)

      if (category) query = query.eq('category', category)
      if (city) query = query.eq('city', city)

      const { data, error } = await query
      if (error) throw error

      // Fila cruda tal cual la trae este select — no incluye venue_id
      // (este hook no lo necesita en ningún lado). El cliente de
      // Supabase a veces infiere las relaciones a-uno como array
      // (aunque en runtime, por ser una FK a-uno, venga como objeto) —
      // normalizamos acá para no arrastrar esa ambigüedad al resto de
      // la app.
      type PinRow = Omit<Pin, 'member_count' | 'venue_id' | 'creator'> & {
        member_count: { count: number }[] | null
        creator: NonNullable<Pin['creator']> | NonNullable<Pin['creator']>[] | null
      }
      return ((data ?? []) as unknown as PinRow[]).map((p) => ({
        ...p,
        venue_id: null,
        creator: (Array.isArray(p.creator) ? p.creator[0] : p.creator) ?? undefined,
        member_count: p.member_count?.[0]?.count ?? 0,
      }))
    },
    staleTime: 45_000,
    gcTime: 120_000,
    // Antes esto era la ÚNICA forma de que un pin nuevo apareciera
    // para otra persona — sondeaba cada 60s, así que en el peor caso
    // (alguien publica un pin justo después de la última corrida)
    // tardaba casi un minuto en aparecerle a los demás. Se deja como
    // respaldo (por si el canal de Realtime se cae) pero ya no es el
    // mecanismo principal — ver el useEffect de abajo.
    refetchInterval: 60_000,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: false,
  })

  // Sync casi instantánea: cualquier insert/update/delete en `pins` o
  // `pin_members` (esto último para que member_count/featured se
  // actualice cuando alguien se une) invalida la query — el próximo
  // render pide los datos frescos. `pins` y `pin_members` ya estaban
  // agregados a la publicación `supabase_realtime` desde el schema
  // (ver setup.sql, sección REALTIME); acá solo faltaba suscribirse
  // desde el cliente.
  useEffect(() => {
    const supabase = createClient()
    const channel = supabase
      .channel('pins-sync')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'pins' }, () => {
        qc.invalidateQueries({ queryKey: ['pins'] })
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'pin_members' }, () => {
        qc.invalidateQueries({ queryKey: ['pins'] })
      })
      .subscribe()

    return () => { supabase.removeChannel(channel) }
  }, [qc])

  return query
}

export function usePin(id: string) {
  return useQuery({
    queryKey: ['pin', id],
    queryFn: async (): Promise<Pin | null> => {
      const supabase = createClient()
      const { data, error } = await supabase
        .from('pins')
        .select(`
          *,
          creator:profiles!pins_creator_id_fkey(*),
          members:pin_members(
            *,
            profile:profiles(id, display_name, avatar_url, is_local, home_country)
          )
        `)
        .eq('id', id)
        .single()

      if (error) throw error
      return data as Pin
    },
    staleTime: 30_000,
    refetchOnWindowFocus: true,
  })
}

interface CreatePinInput {
  title: string
  description?: string
  category: PinCategory
  lat: number
  lng: number
  city?: string
  venue_name?: string
  max_members: number
  duration: PinDuration
  meeting_point?: string
  /** Debe venir en true — la mutación rechaza el intento si no. El
   * checkbox real vive en <LiabilityConsent /> dentro de NewPinForm;
   * esto es la segunda barrera, no la única. */
  consented: boolean
}

async function ensureProfile(
  supabase: ReturnType<typeof createClient>,
  userId: string,
  meta?: Record<string, unknown>
) {
  const { data: existing } = await supabase
    .from('profiles')
    .select('id')
    .eq('id', userId)
    .maybeSingle()

  if (!existing) {
    const displayName =
      (meta?.full_name as string) ??
      (meta?.name as string) ??
      'Usuario'
    await supabase.from('profiles').upsert(
      {
        id: userId,
        display_name: displayName,
        avatar_url: (meta?.avatar_url as string) ?? null,
        onboarding_completed: false,
      },
      { onConflict: 'id', ignoreDuplicates: true }
    )
  }
}

export function useCreatePin() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (input: CreatePinInput) => {
      const supabase = createClient()
      const { data: { user }, error: authErr } = await supabase.auth.getUser()
      if (authErr || !user) throw new Error('Debes iniciar sesión para crear un outloop')

      if (!input.consented) {
        throw new Error('Debes aceptar que el plan es bajo tu responsabilidad')
      }

      await ensureProfile(supabase, user.id, user.user_metadata)

      const expiresAt = getExpiryDate(input.duration).toISOString()

      // Validación client-side, en espejo del `check` a nivel de DB
      // (supabase/migrations/setup.sql). No reemplaza el constraint del
      // servidor —que es la barrera real— pero evita depender solo del
      // 400 crudo de Postgres y le da al usuario feedback inmediato.
      const title = input.title.trim()
      const description = input.description?.trim() || null
      const meetingPoint = input.meeting_point?.trim() || null

      if (title.length < 1 || title.length > 80) {
        throw new Error('El título debe tener entre 1 y 80 caracteres')
      }
      if (description && description.length > 500) {
        throw new Error('La descripción no puede superar los 500 caracteres')
      }
      if (meetingPoint && meetingPoint.length > 200) {
        throw new Error('El punto de encuentro no puede superar los 200 caracteres')
      }

      // Antes esto eran 4 inserts separados desde el cliente: fila de
      // consentimiento, pin, pin_member, mensaje de sistema. Cada
      // llamada de Supabase JS es su propia transacción vía
      // PostgREST, y la FK de plan_liability_acceptances.pin_id →
      // pins(id) hacía que fuera imposible satisfacer a la vez esa FK
      // y el trigger `enforce_liability_consent_on_pin_create` (que
      // exige el consentimiento ANTES de crear el pin) — ver
      // 20260723_fix_liability_consent_pin_create.sql.
      //
      // Ahora todo pasa en una sola función Postgres
      // (create_pin_with_consent, security definer) que corre como
      // una única transacción: la FK quedó DEFERRABLE INITIALLY
      // DEFERRED, así que su validación se pospone hasta el commit,
      // momento en el que el pin ya existe.
      const { data, error } = await supabase
        .rpc('create_pin_with_consent', {
          p_title: title,
          p_description: description,
          p_category: input.category,
          p_lat: input.lat,
          p_lng: input.lng,
          p_city: input.city ?? 'medellin',
          p_venue_name: input.venue_name || null,
          p_max_members: input.max_members,
          p_expires_at: expiresAt,
          p_meeting_point: meetingPoint,
          p_legal_version: LIABILITY_VERSION,
        })
        .single()

      if (error) {
        if (error.message.includes('consentimiento')) {
          throw new Error('No se pudo registrar el consentimiento de responsabilidad')
        }
        throw new Error(error.message)
      }

      return data as Pin
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['pins'] })
    },
    onError: (err) => {
      console.error('Error creating pin:', err)
    },
  })
}

export function useJoinPin() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ pinId, consented }: { pinId: string; consented: boolean }) => {
      const supabase = createClient()
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) throw new Error('Not authenticated')

      if (!consented) {
        throw new Error('Debes aceptar que el plan es bajo tu responsabilidad')
      }

      await ensureProfile(supabase, user.id, user.user_metadata)

      const { data: pin } = await supabase
        .from('pins')
        .select('status, max_members, member_count:pin_members(count)')
        .eq('id', pinId)
        .single()

      if (!pin || pin.status !== 'active') throw new Error('El outloop ya no está disponible')

      // Igual que en useCreatePin: el registro de consentimiento va
      // ANTES del insert de membresía — el trigger
      // `enforce_liability_consent_on_pin_join` rechaza el insert si
      // no existe (ver setup.sql / reset.sql, tabla
      // plan_liability_acceptances).
      const { error: consentErr } = await supabase.from('plan_liability_acceptances').insert({
        user_id: user.id,
        pin_id: pinId,
        action: 'join_pin',
        legal_version: LIABILITY_VERSION,
      })
      if (consentErr && consentErr.code !== '23505') {
        throw new Error('No se pudo registrar el consentimiento de responsabilidad')
      }

      const { error } = await supabase.from('pin_members').insert({
        pin_id: pinId,
        user_id: user.id,
        status: 'active',
        confirmed_attendance: false,
      })
      if (error) {
        if (error.code === '23505') throw new Error('Ya eres miembro de este outloop')
        // Antes esto no podía pasar acá — check_pin_capacity() corría
        // AFTER INSERT, así que el insert siempre pasaba y recién
        // después se marcaba el pin como 'full'. Ahora corre BEFORE
        // INSERT y puede rechazar el insert mismo si alguien más ganó
        // la carrera por el último cupo — ver checklist de lanzamiento,
        // sección 10.
        if (error.message.includes('ya está lleno')) throw new Error('Alguien más se unió justo antes que tú — este outloop ya está lleno')
        throw new Error(error.message)
      }

      const { data: profile } = await supabase
        .from('profiles')
        .select('display_name')
        .eq('id', user.id)
        .single()

      await supabase.from('pin_messages').insert({
        pin_id: pinId,
        sender_id: user.id,
        content: `👋 ${profile?.display_name ?? 'Alguien'} se unió al outloop`,
        type: 'system',
      })
    },
    onSuccess: (_, pinId) => {
      qc.invalidateQueries({ queryKey: ['pin', pinId] })
      qc.invalidateQueries({ queryKey: ['pins'] })
    },
  })
}

export function useLeavePin() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (pinId: string) => {
      const supabase = createClient()
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) throw new Error('Not authenticated')
      const { error } = await supabase
        .from('pin_members')
        .update({ status: 'left' })
        .eq('pin_id', pinId)
        .eq('user_id', user.id)
      if (error) throw new Error(error.message)
    },
    onSuccess: (_, pinId) => {
      qc.invalidateQueries({ queryKey: ['pin', pinId] })
      qc.invalidateQueries({ queryKey: ['pins'] })
    },
  })
}

export function useIsMember(pinId: string, userId?: string) {
  return useQuery({
    queryKey: ['membership', pinId, userId],
    enabled: !!userId && !!pinId,
    staleTime: 30_000,
    queryFn: async () => {
      const supabase = createClient()
      const { data } = await supabase
        .from('pin_members')
        .select('pin_id')
        .eq('pin_id', pinId)
        .eq('user_id', userId!)
        .eq('status', 'active')
        .maybeSingle()
      return !!data
    },
  })
}

export function useInviteToPin() {
  return useMutation({
    mutationFn: async ({ pinId, friendId }: { pinId: string; friendId: string }) => {
      const supabase = createClient()
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) throw new Error('Not authenticated')

      const { error } = await supabase.from('pin_invites').insert({
        pin_id: pinId,
        inviter_id: user.id,
        invitee_id: friendId,
        status: 'pending',
      })
      if (error) {
        if (error.code === '23505') throw new Error('Ya invitaste a esta persona')
        throw new Error(error.message)
      }
    },
  })
}

/**
 * Destaca un pin — gratis solo para creadores con VIP activo. El
 * chequeo real vive en el trigger `enforce_pin_feature_requires_vip`
 * (supabase/migrations/2026-vip-perks.sql); acá solo se manda la
 * intención, el servidor es quien decide si se permite.
 *
 * La compra suelta de `pin_destacado` para usuarios sin VIP no está
 * conectada todavía — depende de la integración de pasarela de pago
 * (ver MODELO_DE_NEGOCIO.md).
 */
export function useFeaturePin() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (pinId: string) => {
      const supabase = createClient()
      const { data: pin, error: fetchErr } = await supabase
        .from('pins')
        .select('expires_at')
        .eq('id', pinId)
        .single()
      if (fetchErr || !pin) throw new Error('Outloop no encontrado')

      const { error } = await supabase
        .from('pins')
        .update({ featured_until: pin.expires_at })
        .eq('id', pinId)

      if (error) throw new Error(error.message)
    },
    onSuccess: (_, pinId) => {
      qc.invalidateQueries({ queryKey: ['pin', pinId] })
      qc.invalidateQueries({ queryKey: ['pins'] })
    },
  })
}

/** "Ya llegué": marca la asistencia propia en el outloop. La policy de
 * update de pin_members solo deja modificar la fila propia. */
export function useConfirmArrival() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (pinId: string) => {
      const supabase = createClient()
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) throw new Error('No autenticado')
      const { error } = await supabase
        .from('pin_members')
        .update({ confirmed_attendance: true })
        .eq('pin_id', pinId)
        .eq('user_id', user.id)
      if (error) throw new Error(error.message)
    },
    onSuccess: (_d, pinId) => qc.invalidateQueries({ queryKey: ['pin', pinId] }),
  })
}
