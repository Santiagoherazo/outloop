export type VerificationStatus = 'pending' | 'approved' | 'rejected'

export interface IdentityVerification {
  id: string
  userId: string
  method: 'manual' | 'third_party'
  status: VerificationStatus
  selfiePath: string | null
  rejectionReason: string | null
  provider: string | null
  submittedAt: string
  reviewedAt: string | null
}
