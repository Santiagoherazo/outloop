import type { SupabaseClient } from '@supabase/supabase-js'
import type { IdentityVerification } from '../domain'

const MAX_SELFIE_BYTES = 8 * 1024 * 1024
const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp']

function toVerification(row: Record<string, unknown>): IdentityVerification {
  return {
    id: row.id as string,
    userId: row.user_id as string,
    method: row.method as 'manual' | 'third_party',
    status: row.status as IdentityVerification['status'],
    selfiePath: (row.selfie_path as string) ?? null,
    rejectionReason: (row.rejection_reason as string) ?? null,
    provider: (row.provider as string) ?? null,
    submittedAt: row.submitted_at as string,
    reviewedAt: (row.reviewed_at as string) ?? null,
  }
}

export class SupabaseIdentityVerificationRepository {
  constructor(private readonly supabase: SupabaseClient) {}

  /** La solicitud más reciente del usuario actual (si tiene alguna). */
  async findMine(userId: string): Promise<IdentityVerification | null> {
    const { data } = await this.supabase
      .from('identity_verifications')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle()
    return data ? toVerification(data) : null
  }

  /** Sube la selfie y crea la solicitud pendiente, en un solo paso. */
  async submit(userId: string, file: File): Promise<void> {
    if (!ALLOWED_TYPES.includes(file.type)) {
      throw new Error('Formato no soportado. Usa JPG, PNG o WEBP.')
    }
    if (file.size > MAX_SELFIE_BYTES) {
      throw new Error('La imagen es muy pesada (máx. 8MB).')
    }

    const ext = file.name.split('.').pop() ?? 'jpg'
    const path = `verify/${userId}/${Date.now()}.${ext}`

    const { error: uploadError } = await this.supabase.storage
      .from('identity-verifications')
      .upload(path, file, { contentType: file.type })
    if (uploadError) throw new Error(uploadError.message)

    const { error: insertError } = await this.supabase
      .from('identity_verifications')
      .insert({ user_id: userId, method: 'manual', status: 'pending', selfie_path: path })
    if (insertError) {
      if (insertError.code === '23505') {
        throw new Error('Ya tienes una solicitud pendiente de revisión.')
      }
      throw new Error(insertError.message)
    }
  }
}
