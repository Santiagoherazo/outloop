/**
 * Puerto para un proveedor externo de verificación de identidad (KYC).
 * Cualquier proveedor (Truora, Didit, Metamap, Onfido...) se conecta
 * implementando esta interfaz — el resto del sistema (la cola de
 * revisión, el flag `verified` de profiles, etc.) no sabe ni le
 * importa cuál está detrás.
 */
export interface StartVerificationResult {
  /** URL a la que se redirige al usuario para completar la captura de su documento. */
  redirectUrl: string
  /** ID de referencia del proveedor — se guarda en identity_verifications.provider_reference_id. */
  referenceId: string
}

export interface VerificationResult {
  referenceId: string
  status: 'approved' | 'rejected' | 'pending'
  /** Respuesta cruda del proveedor, para auditoría (identity_verifications.provider_result). */
  raw: Record<string, unknown>
}

export interface IIdentityVerificationProvider {
  readonly name: string
  startVerification(userId: string): Promise<StartVerificationResult>
  /** Parsea y valida el payload de un webhook entrante de este proveedor. */
  parseWebhook(rawBody: string, headers: Record<string, string>): Promise<VerificationResult>
}
