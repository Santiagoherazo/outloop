import type { SupabaseClient } from '@supabase/supabase-js'
import type { IIdentityVerificationRepository, VerificationRequest } from '../domain'

function toRequest(row: Record<string, unknown>): VerificationRequest {
  const profile = row.profile as Record<string, unknown> | null
  return {
    id: row.id as string,
    userId: row.user_id as string,
    method: row.method as 'manual' | 'third_party',
    status: row.status as VerificationRequest['status'],
    selfiePath: (row.selfie_path as string) ?? null,
    provider: (row.provider as string) ?? null,
    providerReferenceId: (row.provider_reference_id as string) ?? null,
    submittedAt: row.submitted_at as string,
    reviewedAt: (row.reviewed_at as string) ?? null,
    reviewedBy: (row.reviewed_by as string) ?? null,
    rejectionReason: (row.rejection_reason as string) ?? null,
    userDisplayName: (profile?.display_name as string) ?? 'Usuario',
    userAvatarUrl: (profile?.avatar_url as string) ?? null,
    userUsername: (profile?.username as string) ?? null,
  }
}

export class SupabaseIdentityVerificationRepository implements IIdentityVerificationRepository {
  constructor(private readonly supabase: SupabaseClient) {}

  async listPending(): Promise<VerificationRequest[]> {
    const { data } = await this.supabase
      .from('identity_verifications')
      .select('*, profile:profiles!identity_verifications_user_id_fkey(display_name, avatar_url, username)')
      .eq('status', 'pending')
      .order('submitted_at', { ascending: true })
    return (data ?? []).map(toRequest)
  }

  async findById(id: string): Promise<VerificationRequest | null> {
    const { data } = await this.supabase
      .from('identity_verifications')
      .select('*, profile:profiles!identity_verifications_user_id_fkey(display_name, avatar_url, username)')
      .eq('id', id)
      .maybeSingle()
    return data ? toRequest(data) : null
  }

  async getSelfieSignedUrl(path: string): Promise<string> {
    const { data, error } = await this.supabase.storage
      .from('identity-verifications')
      .createSignedUrl(path, 300) // 5 minutos — solo para la revisión puntual
    if (error || !data) throw new Error(error?.message ?? 'No se pudo generar la URL de la selfie')
    return data.signedUrl
  }

  async approve(id: string, reviewedBy: string): Promise<void> {
    const { error } = await this.supabase
      .from('identity_verifications')
      .update({ status: 'approved', reviewed_by: reviewedBy, reviewed_at: new Date().toISOString() })
      .eq('id', id)
    if (error) throw new Error(error.message)
  }

  async reject(id: string, reviewedBy: string, reason: string): Promise<void> {
    const { error } = await this.supabase
      .from('identity_verifications')
      .update({ status: 'rejected', reviewed_by: reviewedBy, reviewed_at: new Date().toISOString(), rejection_reason: reason })
      .eq('id', id)
    if (error) throw new Error(error.message)
  }
}
