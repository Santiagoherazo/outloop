export interface VerificationRequest {
  id: string
  userId: string
  method: 'manual' | 'third_party'
  status: 'pending' | 'approved' | 'rejected'
  selfiePath: string | null
  provider: string | null
  providerReferenceId: string | null
  submittedAt: string
  reviewedAt: string | null
  reviewedBy: string | null
  rejectionReason: string | null
  // Datos del perfil, para no tener que ir a buscarlos aparte en la cola.
  userDisplayName: string
  userAvatarUrl: string | null
  userUsername: string | null
}

export interface IIdentityVerificationRepository {
  listPending(): Promise<VerificationRequest[]>
  findById(id: string): Promise<VerificationRequest | null>
  /** URL firmada de corta duración para ver la selfie — el bucket es privado. */
  getSelfieSignedUrl(path: string): Promise<string>
  approve(id: string, reviewedBy: string): Promise<void>
  reject(id: string, reviewedBy: string, reason: string): Promise<void>
}
