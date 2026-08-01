
import type { SupabaseClient } from '@supabase/supabase-js'
import type { IUserRepository, PaginatedResult, UserGoalValue } from '@outloop/domain'
import { User } from '@outloop/domain'
import { toIlikePattern } from '@/shared/supabase/postgrestFilter'

function toUser(row: Record<string, unknown>): User {
  return User.create({
    id: row.id as string,
    username: (row.username as string) ?? null,
    displayName: (row.display_name as string) ?? '',
    avatarUrl: (row.avatar_url as string) ?? null,
    bio: (row.bio as string) ?? null,
    languages: (row.languages as string[]) ?? [],
    interests: (row.interests as string[]) ?? [],
    moodTags: (row.mood_tags as string[]) ?? [],
    isLocal: (row.is_local as boolean) ?? false,
    homeCountry: (row.home_country as string) ?? null,
    verified: (row.verified as boolean) ?? false,
    isRealEstateAgent: (row.is_real_estate_agent as boolean) ?? false,
    proUntil: row.pro_until ? new Date(row.pro_until as string) : null,
    goals: (row.goals as UserGoalValue[]) ?? [],
    onboardingCompleted: (row.onboarding_completed as boolean) ?? false,
    deactivated: (row.deactivated as boolean) ?? false,
    deactivatedAt: row.deactivated_at ? new Date(row.deactivated_at as string) : null,
    deactivationReason: (row.deactivation_reason as string) ?? null,
    createdAt: new Date(row.created_at as string),
  })
}

export class SupabaseUserRepository implements IUserRepository {
  constructor(private readonly supabase: SupabaseClient) {}

  async findById(id: string): Promise<User | null> {
    const { data, error } = await this.supabase
      .from('profiles')
      .select('*')
      .eq('id', id)
      .single()

    if (error || !data) return null
    return toUser(data)
  }

  async findByUsername(username: string): Promise<User | null> {
    const { data, error } = await this.supabase
      .from('profiles')
      .select('*')
      .eq('username', username)
      .single()

    if (error || !data) return null
    return toUser(data)
  }

  async save(user: User): Promise<User> {
    const props = user.toPlain()
    const { data, error } = await this.supabase
      .from('profiles')
      .upsert({
        id: props.id,
        username: props.username,
        display_name: props.displayName,
        avatar_url: props.avatarUrl,
        bio: props.bio,
        languages: props.languages,
        interests: props.interests,
        mood_tags: props.moodTags,
        is_local: props.isLocal,
        home_country: props.homeCountry,
        verified: props.verified,
        is_real_estate_agent: props.isRealEstateAgent,
        pro_until: props.proUntil?.toISOString() ?? null,
        goals: props.goals,
        onboarding_completed: props.onboardingCompleted,
      })
      .select()
      .single()

    if (error || !data) throw new Error(error?.message ?? 'Save failed')
    return toUser(data)
  }

  async update(id: string, updates: Parameters<IUserRepository['update']>[1]): Promise<User> {
    const mapped: Record<string, unknown> = {}
    if (updates.username !== undefined) mapped.username = updates.username
    if (updates.displayName !== undefined) mapped.display_name = updates.displayName
    if (updates.avatarUrl !== undefined) mapped.avatar_url = updates.avatarUrl
    if (updates.bio !== undefined) mapped.bio = updates.bio
    if (updates.languages !== undefined) mapped.languages = updates.languages
    if (updates.interests !== undefined) mapped.interests = updates.interests
    if (updates.moodTags !== undefined) mapped.mood_tags = updates.moodTags
    if (updates.isLocal !== undefined) mapped.is_local = updates.isLocal
    if (updates.homeCountry !== undefined) mapped.home_country = updates.homeCountry
    if (updates.goals !== undefined) mapped.goals = updates.goals
    if (updates.onboardingCompleted !== undefined) mapped.onboarding_completed = updates.onboardingCompleted

    const { data, error } = await this.supabase
      .from('profiles')
      .update(mapped)
      .eq('id', id)
      .select()
      .single()

    if (error || !data) throw new Error(error?.message ?? 'Update failed')
    return toUser(data)
  }

  async findCompatibleUsers(userId: string, limit = 20) {
    const me = await this.findById(userId)
    if (!me) return []

    const { data, error } = await this.supabase
      .from('profiles')
      .select('*')
      .neq('id', userId)
      .eq('onboarding_completed', true)
      .limit(100)

    if (error || !data) return []

    return data
      .map((row) => {
        const user = toUser(row)
        const score = me.calculateCompatibilityWith(user)
        return { user, score: score.value }
      })
      .filter((r) => r.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, limit)
  }

  async list(opts: Parameters<IUserRepository['list']>[0] = {}): Promise<PaginatedResult<User>> {
    const page = opts?.page ?? 1
    const limit = opts?.limit ?? 25
    const from = (page - 1) * limit
    const to = from + limit - 1

    let query = this.supabase.from('profiles').select('*', { count: 'exact' })

    if (opts?.search) {
      // toIlikePattern escapa `,`/`(`/`)` (separadores estructurales del
      // filtro de PostgREST) y `%`/`_` (comodines de ilike) antes de
      // interpolar el input del admin — evita que un valor de búsqueda
      // altere la estructura del .or() que se arma acá.
      const pattern = toIlikePattern(opts.search)
      query = query.or(
        `display_name.ilike.${pattern},username.ilike.${pattern}`
      )
    }
    if (opts?.verified !== undefined) query = query.eq('verified', opts.verified)
    if (opts?.isLocal !== undefined) query = query.eq('is_local', opts.isLocal)
    if (opts?.deactivated !== undefined) query = query.eq('deactivated', opts.deactivated)
    if (opts?.isRealEstateAgent !== undefined) query = query.eq('is_real_estate_agent', opts.isRealEstateAgent)

    const { data, count, error } = await query
      .order('created_at', { ascending: false })
      .range(from, to)

    if (error) throw new Error(error.message)

    return {
      data: (data ?? []).map(toUser),
      total: count ?? 0,
      page,
      limit,
      hasMore: (count ?? 0) > to + 1,
    }
  }

  /** Deja constancia en `user_status_history` de cualquier cambio de estado
   * de cuenta hecho desde el admin. No bloquea la acción principal si falla
   * el registro del historial: se loguea el error pero no se revierte nada. */
  private async logHistory(
    userId: string,
    action: 'banned' | 'verified' | 'pro_granted' | 'pro_revoked' | 'deactivated' | 'reactivated'
      | 'real_estate_agent_granted' | 'real_estate_agent_revoked',
    actorId?: string | null,
    reason?: string | null
  ): Promise<void> {
    const { error } = await this.supabase.from('user_status_history').insert({
      user_id: userId,
      action,
      reason: reason ?? null,
      actor_id: actorId ?? null,
    })
    if (error) console.error('No se pudo registrar el historial de usuario:', error.message)
  }

  async ban(id: string, reason: string, actorId?: string | null): Promise<void> {
    const { error } = await this.supabase
      .from('profiles')
      .update({ banned: true, ban_reason: reason, banned_at: new Date().toISOString() })
      .eq('id', id)
    if (error) throw new Error(error.message)
    await this.logHistory(id, 'banned', actorId, reason)
  }

  async grantPro(id: string, until: Date, actorId?: string | null): Promise<void> {
    const { error } = await this.supabase
      .from('profiles')
      .update({ pro_until: until.toISOString() })
      .eq('id', id)
    if (error) throw new Error(error.message)
    await this.logHistory(id, 'pro_granted', actorId, `hasta ${until.toISOString()}`)
  }

  async revokePro(id: string, actorId?: string | null): Promise<void> {
    const { error } = await this.supabase
      .from('profiles')
      .update({ pro_until: null })
      .eq('id', id)
    if (error) throw new Error(error.message)
    await this.logHistory(id, 'pro_revoked', actorId)
  }

  async verify(id: string, actorId?: string | null): Promise<void> {
    const { error } = await this.supabase
      .from('profiles')
      .update({ verified: true })
      .eq('id', id)
    if (error) throw new Error(error.message)
    await this.logHistory(id, 'verified', actorId)
  }

  async setRealEstateAgent(id: string, value: boolean, actorId?: string | null): Promise<void> {
    const { error } = await this.supabase
      .from('profiles')
      .update({ is_real_estate_agent: value })
      .eq('id', id)
    if (error) throw new Error(error.message)
    await this.logHistory(id, value ? 'real_estate_agent_granted' : 'real_estate_agent_revoked', actorId)
  }

  async deactivate(id: string, reason: string | null, actorId?: string | null): Promise<void> {
    const { error } = await this.supabase
      .from('profiles')
      .update({
        deactivated: true,
        deactivated_at: new Date().toISOString(),
        deactivation_reason: reason,
      })
      .eq('id', id)
    if (error) throw new Error(error.message)
    await this.logHistory(id, 'deactivated', actorId, reason)
  }

  async reactivate(id: string, actorId?: string | null): Promise<void> {
    const { error } = await this.supabase
      .from('profiles')
      .update({ deactivated: false, deactivated_at: null, deactivation_reason: null })
      .eq('id', id)
    if (error) throw new Error(error.message)
    await this.logHistory(id, 'reactivated', actorId)
  }
}
