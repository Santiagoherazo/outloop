import type { SupabaseClient } from '@supabase/supabase-js'
import type { INotificationRepository, Notification, NotificationTargetType } from '@outloop/domain'
import { toIlikePattern } from '@/shared/supabase/postgrestFilter'

function toNotification(row: Record<string, unknown>): Notification {
  return {
    id: row.id as string,
    title: row.title as string,
    body: row.body as string,
    data: (row.data as Record<string, unknown>) ?? null,
    imageUrl: (row.image_url as string) ?? null,
    targetType: row.target_type as NotificationTargetType,
    targetUserId: (row.target_user_id as string) ?? null,
    createdBy: (row.created_by as string) ?? null,
    createdAt: (row.created_at as string) ?? '',
  }
}

export interface ProfileSearchResult {
  id: string
  displayName: string
  username: string | null
  avatarUrl: string | null
}

/**
 * Lado admin: crear/listar/borrar `notifications`. Puramente in-app —
 * el proyecto no usa Firebase, así que no hay push nativo real posible
 * en Android sin FCM. Ver `SendNotification` en application/index.ts.
 */
export class SupabaseNotificationRepository implements INotificationRepository {
  constructor(private readonly supabase: SupabaseClient) {}

  async findAll(): Promise<Notification[]> {
    const { data, error } = await this.supabase
      .from('notifications')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(100)
    if (error) throw new Error(error.message)
    return (data ?? []).map(toNotification)
  }

  async create(input: {
    title: string
    body: string
    data?: Record<string, unknown> | null
    imageUrl?: string | null
    targetType: NotificationTargetType
    targetUserId?: string | null
  }): Promise<Notification> {
    const { data: userData } = await this.supabase.auth.getUser()
    const { data, error } = await this.supabase
      .from('notifications')
      .insert({
        title: input.title,
        body: input.body,
        data: input.data ?? null,
        image_url: input.imageUrl ?? null,
        target_type: input.targetType,
        target_user_id: input.targetType === 'user' ? input.targetUserId : null,
        created_by: userData.user?.id ?? null,
      })
      .select('*')
      .single()
    if (error) throw new Error(error.message)
    return toNotification(data)
  }

  async delete(id: string): Promise<void> {
    const { error } = await this.supabase.from('notifications').delete().eq('id', id)
    if (error) throw new Error(error.message)
  }

  /** Para el selector de destinatario cuando `targetType === 'user'`. */
  async searchProfiles(query: string): Promise<ProfileSearchResult[]> {
    if (!query.trim()) return []
    const pattern = toIlikePattern(query.trim())
    const { data, error } = await this.supabase
      .from('profiles')
      .select('id, display_name, username, avatar_url')
      .or(`display_name.ilike.${pattern},username.ilike.${pattern}`)
      .limit(8)
    if (error) throw new Error(error.message)
    return (data ?? []).map((r) => ({
      id: r.id as string,
      displayName: (r.display_name as string) ?? '(sin nombre)',
      username: (r.username as string) ?? null,
      avatarUrl: (r.avatar_url as string) ?? null,
    }))
  }

  /**
   * Sube la imagen opcional al bucket público `notification-images`
   * (existía en el esquema desde antes, pero nunca se conectó a
   * ninguna pantalla — ver auditoría). Mismo patrón que
   * SupabaseAdCampaignRepository.uploadImage.
   */
  async uploadImage(file: File | Blob, filename: string): Promise<string> {
    const path = `${Date.now()}-${filename}`
    const { error: uploadErr } = await this.supabase.storage
      .from('notification-images')
      .upload(path, file, { upsert: true, cacheControl: '3600' })
    if (uploadErr) throw new Error(uploadErr.message)
    const { data } = this.supabase.storage.from('notification-images').getPublicUrl(path)
    return data.publicUrl
  }
}
