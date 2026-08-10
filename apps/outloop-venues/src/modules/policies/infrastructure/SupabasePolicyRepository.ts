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

/**
 * Mismo patrón que apps/outloop-app — lado de solo-lectura de las
 * políticas legales configuradas desde /policies en el admin. Se
 * puede leer sin sesión, porque los términos para negocios tienen
 * que verse antes de que el negocio se registre.
 */
export class SupabasePolicyRepository implements Pick<IPolicyRepository, 'findBySlug'> {
  constructor(private readonly supabase: SupabaseClient) {}

  async findBySlug(slug: string): Promise<LegalPolicy | null> {
    const { data, error } = await this.supabase
      .from('legal_policies')
      .select('*')
      .eq('slug', slug)
      .maybeSingle()
    if (error || !data) return null
    return toLegalPolicy(data)
  }
}
