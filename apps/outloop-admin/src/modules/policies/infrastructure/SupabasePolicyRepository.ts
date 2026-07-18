import type { SupabaseClient } from '@supabase/supabase-js'
import type { IPolicyRepository, LegalPolicy, LegalPolicySection } from '@outloop/domain'

function toLegalPolicy(row: Record<string, unknown>): LegalPolicy {
  return {
    slug: row.slug as string,
    title: row.title as string,
    disclaimer: (row.disclaimer as string) ?? null,
    sections: (row.sections as LegalPolicySection[]) ?? [],
    updatedAt: (row.updated_at as string) ?? null,
  }
}

export class SupabasePolicyRepository implements IPolicyRepository {
  constructor(private readonly supabase: SupabaseClient) {}

  async findAll(): Promise<LegalPolicy[]> {
    const { data, error } = await this.supabase
      .from('legal_policies')
      .select('*')
      .order('slug', { ascending: true })
    if (error) throw new Error(error.message)
    return (data ?? []).map(toLegalPolicy)
  }

  async findBySlug(slug: string): Promise<LegalPolicy | null> {
    const { data, error } = await this.supabase
      .from('legal_policies')
      .select('*')
      .eq('slug', slug)
      .maybeSingle()
    if (error) throw new Error(error.message)
    return data ? toLegalPolicy(data) : null
  }

  async upsertPolicy(
    slug: string,
    updates: Partial<{ title: string; disclaimer: string | null; sections: LegalPolicySection[] }>
  ): Promise<void> {
    const { data: userData } = await this.supabase.auth.getUser()

    const mapped: Record<string, unknown> = {
      slug,
      updated_at: new Date().toISOString(),
      updated_by: userData?.user?.id ?? null,
    }
    if (updates.title !== undefined) mapped.title = updates.title
    if (updates.disclaimer !== undefined) mapped.disclaimer = updates.disclaimer
    if (updates.sections !== undefined) mapped.sections = updates.sections

    const { error } = await this.supabase.from('legal_policies').upsert(mapped, { onConflict: 'slug' })
    if (error) throw new Error(error.message)
  }
}
