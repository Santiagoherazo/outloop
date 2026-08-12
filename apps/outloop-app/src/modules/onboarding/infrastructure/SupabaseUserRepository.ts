
import type { SupabaseClient } from '@supabase/supabase-js'
import type { IUserRepository, PaginatedResult, UserGoalValue } from '@outloop/domain'
import { User } from '@outloop/domain'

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
    const { data } = await this.supabase
      .from('profiles').select('*').eq('id', id).single()
    return data ? toUser(data) : null
  }

  async findByUsername(username: string): Promise<User | null> {
    const { data } = await this.supabase
      .from('profiles').select('*').eq('username', username).single()
    return data ? toUser(data) : null
  }

  async save(user: User): Promise<User> {
    const p = user.toPlain()
    const { data, error } = await this.supabase
      .from('profiles')
      .upsert({
        id: p.id,
        username: p.username,
        display_name: p.displayName,
        avatar_url: p.avatarUrl,
        bio: p.bio,
        languages: p.languages,
        interests: p.interests,
        mood_tags: p.moodTags,
        is_local: p.isLocal,
        home_country: p.homeCountry,
        goals: p.goals,
        onboarding_completed: p.onboardingCompleted,
      })
      .select().single()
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
      .from('profiles').update(mapped).eq('id', id).select().single()
    if (error || !data) throw new Error(error?.message ?? 'Update failed')
    return toUser(data)
  }

  async findCompatibleUsers() { return [] }
  async list(): Promise<PaginatedResult<User>> {
    return { data: [], total: 0, page: 1, limit: 25, hasMore: false }
  }
  async ban() { throw new Error('Not implemented in onboarding scope') }
  async grantPro() { throw new Error('Not implemented in onboarding scope') }
  async revokePro() { throw new Error('Not implemented in onboarding scope') }
  async verify() { throw new Error('Not implemented in onboarding scope') }
  async setRealEstateAgent() { throw new Error('Not implemented in onboarding scope') }
  async deactivate() { throw new Error('Not implemented in onboarding scope') }
  async reactivate() { throw new Error('Not implemented in onboarding scope') }
}
