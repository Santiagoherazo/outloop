import type { SupabaseClient } from '@supabase/supabase-js'
import type { IUserNotificationRepository, UserNotification, Notification } from '@outloop/domain'

function toNotification(row: Record<string, unknown>): Notification {
  return {
    id: row.id as string,
    title: row.title as string,
    body: row.body as string,
    data: (row.data as Record<string, unknown>) ?? null,
    imageUrl: (row.image_url as string) ?? null,
    targetType: row.target_type as Notification['targetType'],
    targetUserId: (row.target_user_id as string) ?? null,
    createdBy: (row.created_by as string) ?? null,
    createdAt: (row.created_at as string) ?? '',
  }
}

/**
 * Lado app (solo lectura + marcar leído) de `notifications` /
 * `notification_reads`. La creación/borrado vive en outloop-admin —
 * ver apps/outloop-admin/src/modules/notifications.
 *
 * RLS ya filtra a nivel de fila (target_type='all' OR target_user_id
 * = auth.uid()), así que `findForUser` no necesita filtrar client-side
 * por destinatario — pero sí necesita cruzar con `notification_reads`
 * para saber cuáles ya leyó *este* usuario (esa tabla si está scopeada
 * por RLS a `user_id = auth.uid()`, así que un segundo select trae
 * solo sus propias lecturas).
 */
export class SupabaseNotificationRepository implements IUserNotificationRepository {
  constructor(private readonly supabase: SupabaseClient) {}

  async findForUser(userId: string): Promise<UserNotification[]> {
    const [{ data: notifs, error: notifErr }, { data: reads, error: readsErr }] = await Promise.all([
      this.supabase.from('notifications').select('*').order('created_at', { ascending: false }).limit(50),
      this.supabase.from('notification_reads').select('notification_id, read_at').eq('user_id', userId),
    ])
    if (notifErr) throw new Error(notifErr.message)
    if (readsErr) throw new Error(readsErr.message)

    const readMap = new Map((reads ?? []).map((r) => [r.notification_id as string, r.read_at as string]))
    return (notifs ?? []).map((row) => {
      const base = toNotification(row)
      const readAt = readMap.get(base.id) ?? null
      return { ...base, read: readAt !== null, readAt }
    })
  }

  async unreadCount(userId: string): Promise<number> {
    // head:true + count:'exact' pide solo el total, no las filas —
    // evita bajar los 50 registros solo para contarlos.
    const [{ count: total, error: totalErr }, { data: reads, error: readsErr }] = await Promise.all([
      this.supabase.from('notifications').select('id', { count: 'exact', head: true }),
      this.supabase.from('notification_reads').select('notification_id').eq('user_id', userId),
    ])
    if (totalErr) throw new Error(totalErr.message)
    if (readsErr) throw new Error(readsErr.message)
    return Math.max(0, (total ?? 0) - (reads?.length ?? 0))
  }

  async markRead(notificationId: string, userId: string): Promise<void> {
    const { error } = await this.supabase
      .from('notification_reads')
      .upsert({ notification_id: notificationId, user_id: userId }, { onConflict: 'notification_id,user_id' })
    if (error) throw new Error(error.message)
  }

  async markAllRead(userId: string): Promise<void> {
    const { data: notifs, error: notifErr } = await this.supabase.from('notifications').select('id')
    if (notifErr) throw new Error(notifErr.message)
    if (!notifs || notifs.length === 0) return

    const rows = notifs.map((n) => ({ notification_id: n.id as string, user_id: userId }))
    const { error } = await this.supabase
      .from('notification_reads')
      .upsert(rows, { onConflict: 'notification_id,user_id' })
    if (error) throw new Error(error.message)
  }

  async markReadByData(userId: string, matchKey: string, matchValue: string): Promise<void> {
    // ->> compara el valor jsonb como texto — sirve tanto para el
    // 'type' ('direct_message', 'friend_request', 'pin_invite') como
    // para el id de referencia (sender_id, requester_id, invite_id).
    // Solo se buscan entre las dirigidas a este usuario — 'all' no
    // aplica acá, esas se marcan a mano desde la campana.
    const { data: notifs, error: notifErr } = await this.supabase
      .from('notifications')
      .select('id')
      .eq('target_user_id', userId)
      .eq('target_type', 'user')
      .filter('data->>' + matchKey, 'eq', matchValue)
    if (notifErr) throw new Error(notifErr.message)
    if (!notifs || notifs.length === 0) return

    const rows = notifs.map((n) => ({ notification_id: n.id as string, user_id: userId }))
    const { error } = await this.supabase
      .from('notification_reads')
      .upsert(rows, { onConflict: 'notification_id,user_id' })
    if (error) throw new Error(error.message)
  }
}
