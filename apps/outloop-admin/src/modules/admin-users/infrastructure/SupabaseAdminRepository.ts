import type { SupabaseClient } from '@supabase/supabase-js'
import type { IAdminRepository, AdminUser } from '@outloop/domain'
import { toIlikePattern } from '@/shared/supabase/postgrestFilter'

export class SupabaseAdminRepository implements IAdminRepository {
  constructor(private readonly supabase: SupabaseClient) {}

  async listAdmins(): Promise<AdminUser[]> {
    const { data: rows, error } = await this.supabase
      .from('admin_users')
      .select('user_id, granted_by, created_at')
      .order('created_at', { ascending: true })
    if (error) throw new Error(error.message)
    if (!rows || rows.length === 0) return []

    const userIds = rows.map(r => r.user_id as string)
    const granterIds = [...new Set(rows.map(r => r.granted_by).filter(Boolean))] as string[]
    const allIds = [...new Set([...userIds, ...granterIds])]

    const { data: profiles, error: profilesError } = await this.supabase
      .from('profiles')
      .select('id, display_name, username, avatar_url')
      .in('id', allIds)
    if (profilesError) throw new Error(profilesError.message)

    const profileById = new Map((profiles ?? []).map(p => [p.id as string, p]))

    return rows.map((row): AdminUser => {
      const profile = profileById.get(row.user_id as string)
      const granterProfile = row.granted_by ? profileById.get(row.granted_by as string) : undefined
      return {
        userId: row.user_id as string,
        displayName: (profile?.display_name as string) ?? '(perfil no encontrado)',
        username: (profile?.username as string) ?? null,
        avatarUrl: (profile?.avatar_url as string) ?? null,
        grantedBy: (row.granted_by as string) ?? null,
        grantedByName: (granterProfile?.display_name as string) ?? null,
        createdAt: row.created_at as string,
      }
    })
  }

  async searchUsers(query: string) {
    const pattern = toIlikePattern(query)
    const { data, error } = await this.supabase
      .from('profiles')
      .select('id, display_name, username, avatar_url')
      .or(`display_name.ilike.${pattern},username.ilike.${pattern}`)
      .limit(10)
    if (error) throw new Error(error.message)
    return (data ?? []).map(p => ({
      id: p.id as string,
      displayName: p.display_name as string,
      username: (p.username as string) ?? null,
      avatarUrl: (p.avatar_url as string) ?? null,
    }))
  }

  async grantAdmin(userId: string, grantedBy: string): Promise<void> {
    const { error } = await this.supabase
      .from('admin_users')
      .insert({ user_id: userId, granted_by: grantedBy })
    if (error) throw new Error(error.message)
  }

  async revokeAdmin(userId: string): Promise<void> {
    const { error } = await this.supabase
      .from('admin_users')
      .delete()
      .eq('user_id', userId)
    if (error) throw new Error(error.message)
  }
}
