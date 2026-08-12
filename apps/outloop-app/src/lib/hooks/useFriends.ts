'use client'

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { createClient } from '@/lib/supabase/client'
import { Friendship, Profile, PinInvite } from '@/types'
import { LIABILITY_VERSION } from '@/lib/legal'
import { SupabaseNotificationRepository } from '@/modules/notifications/infrastructure/SupabaseNotificationRepository'
import { MarkNotificationsReadByData } from '@/modules/notifications/application'

// Best-effort: sincroniza la campana cuando una solicitud se resuelve
// desde CUALQUIER lado (la campana misma, o la lista de /friends) —
// si falla, no bloquea el aceptar/rechazar en sí, solo deja la
// notificación sin marcar (problema menor comparado con romper la
// acción principal).
function syncFriendRequestNotification(myUserId: string, requesterId: string) {
  const supabase = createClient()
  const repo = new SupabaseNotificationRepository(supabase)
  new MarkNotificationsReadByData(repo)
    .execute(myUserId, 'requester_id', requesterId)
    .catch((err) => console.error('No se pudo sincronizar la campana con la solicitud:', err))
}

function syncPinInviteNotification(myUserId: string, inviteId: string) {
  const supabase = createClient()
  const repo = new SupabaseNotificationRepository(supabase)
  new MarkNotificationsReadByData(repo)
    .execute(myUserId, 'invite_id', inviteId)
    .catch((err) => console.error('No se pudo sincronizar la campana con la invitación:', err))
}

export function useFriends(userId?: string) {
  return useQuery({
    queryKey: ['friends', userId],
    enabled: !!userId,
    staleTime: 60_000,
    refetchOnWindowFocus: false,
    queryFn: async (): Promise<Profile[]> => {
      const supabase = createClient()

      const [asRequester, asAddressee] = await Promise.all([
        supabase
          .from('friendships')
          .select(`addressee:profiles!friendships_addressee_id_fkey(
            id, display_name, avatar_url, is_local, home_country, bio, interests
          )`)
          .eq('requester_id', userId!)
          .eq('status', 'accepted'),
        supabase
          .from('friendships')
          .select(`requester:profiles!friendships_requester_id_fkey(
            id, display_name, avatar_url, is_local, home_country, bio, interests
          )`)
          .eq('addressee_id', userId!)
          .eq('status', 'accepted'),
      ])

      const friends: Profile[] = []
      type AddresseeRow = { addressee: Profile | null }
      type RequesterRow = { requester: Profile | null }
      ;(asRequester.data as AddresseeRow[] | null)?.forEach((f) => f.addressee && friends.push(f.addressee))
      ;(asAddressee.data as RequesterRow[] | null)?.forEach((f) => f.requester && friends.push(f.requester))
      return friends
    },
  })
}

export function useFriendRequests(userId?: string) {
  return useQuery({
    queryKey: ['friend-requests', userId],
    enabled: !!userId,
    staleTime: 20_000,
    refetchInterval: 45_000,          // menos frecuente
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: true,
    queryFn: async (): Promise<Friendship[]> => {
      const supabase = createClient()
      const { data, error } = await supabase
        .from('friendships')
        .select(`
          id, requester_id, addressee_id, status, created_at, updated_at,
          requester:profiles!friendships_requester_id_fkey(
            id, display_name, avatar_url, is_local, home_country
          )
        `)
        .eq('addressee_id', userId!)
        .eq('status', 'pending')
        .order('created_at', { ascending: false })

      if (error) throw error
      return (data ?? []) as unknown as Friendship[]
    },
  })
}

export function useFriendshipStatus(otherUserId?: string, myUserId?: string) {
  return useQuery({
    queryKey: ['friendship-status', myUserId, otherUserId],
    enabled: !!otherUserId && !!myUserId && otherUserId !== myUserId,
    staleTime: 20_000,
    refetchOnWindowFocus: false,
    queryFn: async (): Promise<'none' | 'pending_sent' | 'pending_received' | 'accepted'> => {
      const supabase = createClient()

      const [sent, received] = await Promise.all([
        supabase
          .from('friendships')
          .select('status')
          .eq('requester_id', myUserId!)
          .eq('addressee_id', otherUserId!)
          .maybeSingle(),
        supabase
          .from('friendships')
          .select('status')
          .eq('requester_id', otherUserId!)
          .eq('addressee_id', myUserId!)
          .maybeSingle(),
      ])

      if (sent.data) {
        return sent.data.status === 'accepted' ? 'accepted' : 'pending_sent'
      }
      if (received.data) {
        return received.data.status === 'accepted' ? 'accepted' : 'pending_received'
      }
      return 'none'
    },
  })
}

export function useSendFriendRequest() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (addresseeId: string) => {
      const supabase = createClient()
      const { data: { user }, error: authErr } = await supabase.auth.getUser()
      if (authErr || !user) throw new Error('Debes iniciar sesión')
      if (user.id === addresseeId) throw new Error('No puedes agregarte a ti mismo')

      const { error } = await supabase.from('friendships').insert({
        requester_id: user.id,
        addressee_id: addresseeId,
        status: 'pending',
      })

      if (error) {
        if (error.code === '23505') throw new Error('Solicitud ya enviada')
        if (error.code === '42501') throw new Error('Sin permiso. Recarga e intenta de nuevo.')
        throw new Error(error.message)
      }
    },
    onSuccess: () => {
      qc.setQueryData(
        ['friendship-status'],
        () => 'pending_sent'
      )
      qc.invalidateQueries({ queryKey: ['friendship-status'] })
    },
    onError: (err) => {
      console.error('Send friend request error:', err)
    },
  })
}

export function useAcceptFriendRequest() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (requesterId: string) => {
      const supabase = createClient()
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) throw new Error('Not authenticated')

      const { error } = await supabase
        .from('friendships')
        .update({ status: 'accepted', updated_at: new Date().toISOString() })
        .eq('requester_id', requesterId)
        .eq('addressee_id', user.id)
        .eq('status', 'pending')

      if (error) throw new Error(error.message)
      syncFriendRequestNotification(user.id, requesterId)
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['friends'] })
      qc.invalidateQueries({ queryKey: ['friend-requests'] })
      qc.invalidateQueries({ queryKey: ['friendship-status'] })
      qc.invalidateQueries({ queryKey: ['notifications'] })
    },
  })
}

export function useRemoveFriend() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (otherUserId: string) => {
      const supabase = createClient()
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) throw new Error('Not authenticated')

      await Promise.all([
        supabase.from('friendships')
          .delete()
          .eq('requester_id', user.id)
          .eq('addressee_id', otherUserId),
        supabase.from('friendships')
          .delete()
          .eq('requester_id', otherUserId)
          .eq('addressee_id', user.id),
      ])
      // Cubre tanto "dejar de ser amigos" como "rechazar una solicitud
      // pendiente" (esta misma mutation se usa para las dos cosas) —
      // en el primer caso simplemente no hay ninguna notificación que
      // coincida y no hace nada.
      syncFriendRequestNotification(user.id, otherUserId)
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['friends'] })
      qc.invalidateQueries({ queryKey: ['friend-requests'] })
      qc.invalidateQueries({ queryKey: ['friendship-status'] })
      qc.invalidateQueries({ queryKey: ['notifications'] })
    },
  })
}

/**
 * Bloquear es global — no solo "dejar de ser amigos". Una vez
 * bloqueado, esa persona deja de poder ver o unirse a tus outloops
 * (RLS de `pins`/`pin_members`, ver setup.sql), no puede mandarte DMs
 * nuevos (su policy de insert ya exigía amistad 'accepted', que este
 * bloqueo pisa), y se corta cualquier ubicación en vivo compartida en
 * las dos direcciones. Todo eso pasa atómico en el servidor vía la
 * función `block_user` — ver el comentario en supabase/migrations/setup.sql
 * sobre por qué esto no se puede resolver con updates sueltos desde acá.
 */
export function useBlockUser() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (otherUserId: string) => {
      const supabase = createClient()
      const { error } = await supabase.rpc('block_user', { p_target_id: otherUserId })
      if (error) throw new Error(error.message)
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['friends'] })
      qc.invalidateQueries({ queryKey: ['friend-requests'] })
      qc.invalidateQueries({ queryKey: ['friendship-status'] })
      qc.invalidateQueries({ queryKey: ['pins'] })
      qc.invalidateQueries({ queryKey: ['direct-messages'] })
    },
  })
}

export function useUnblockUser() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (otherUserId: string) => {
      const supabase = createClient()
      const { error } = await supabase.rpc('unblock_user', { p_target_id: otherUserId })
      if (error) throw new Error(error.message)
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['friends'] })
      qc.invalidateQueries({ queryKey: ['friend-requests'] })
      qc.invalidateQueries({ queryKey: ['friendship-status'] })
      qc.invalidateQueries({ queryKey: ['pins'] })
    },
  })
}

export function usePinInvites(userId?: string) {
  return useQuery({
    queryKey: ['pin-invites', userId],
    enabled: !!userId,
    staleTime: 20_000,
    refetchInterval: 45_000,
    refetchIntervalInBackground: false,
    queryFn: async (): Promise<PinInvite[]> => {
      const supabase = createClient()
      const { data, error } = await supabase
        .from('pin_invites')
        .select(`
          id, pin_id, inviter_id, invitee_id, status, created_at,
          pin:pins(id, title, category, expires_at, venue_name, status),
          inviter:profiles!pin_invites_inviter_id_fkey(id, display_name, avatar_url)
        `)
        .eq('invitee_id', userId!)
        .eq('status', 'pending')
        .order('created_at', { ascending: false })

      if (error) throw error
      return (data ?? []) as unknown as PinInvite[]
    },
  })
}

export function useRespondPinInvite() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({
      inviteId, pinId, accept,
    }: { inviteId: string; pinId: string; accept: boolean }) => {
      const supabase = createClient()
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) throw new Error('Not authenticated')

      if (accept) {
        // El join va ANTES de marcar la invitación como aceptada — si
        // el join falla por cualquier motivo (consentimiento, pin ya
        // lleno, etc.), la invitación se queda en 'pending' en vez de
        // marcarse 'accepted' sin que la persona haya quedado
        // realmente adentro. Antes el update de la invitación corría
        // primero e incondicional: si el insert de pin_members
        // fallaba después (como pasaba siempre por el bug del
        // consentimiento faltante), la invitación quedaba marcada
        // 'accepted' en la base aunque la persona nunca se uniera —
        // un estado inconsistente encima del bug original.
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
        if (error && error.code !== '23505') throw new Error(error.message)
      }

      await supabase
        .from('pin_invites')
        .update({ status: accept ? 'accepted' : 'declined' })
        .eq('id', inviteId)
        .eq('invitee_id', user.id)

      syncPinInviteNotification(user.id, inviteId)
    },
    onSuccess: (_, { pinId }) => {
      qc.invalidateQueries({ queryKey: ['pin-invites'] })
      qc.invalidateQueries({ queryKey: ['pin', pinId] })
      qc.invalidateQueries({ queryKey: ['pins'] })
      qc.invalidateQueries({ queryKey: ['notifications'] })
    },
  })
}
