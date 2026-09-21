import { jwtVerify, importSPKI } from 'jose'
import type { IIdentityVerificationProvider, StartVerificationResult, VerificationResult } from '../application/IIdentityVerificationProvider'

/**
 * Adaptador de Truora (dev.truora.com) — el validador más usado en
 * Colombia/LatAm para cédula.
 *
 * ⚠️ IMPORTANTE — qué está confirmado contra la documentación real de
 * Truora (revisada en dev.truora.com/docs) y qué falta verificar con
 * una cuenta real antes de ir a producción:
 *
 * CONFIRMADO:
 *  - Autenticación por header `Truora-API-Key` en todas las llamadas.
 *  - El flujo es de "link hospedado": existe un endpoint bajo
 *    "Digital Identity - Web" llamado "Send Identity Process Link"
 *    que genera un link al que se redirige al usuario para que
 *    complete la captura de su cédula + selfie del lado de Truora; el
 *    resultado se consulta después con "Get Result".
 *  - Los webhooks de Truora NO son un POST simple: se configuran desde
 *    su dashboard (Webhooks/Automations → Rules) y llegan firmados
 *    como JWT, no como JSON plano — hay que verificar la firma antes
 *    de confiar en el payload.
 *  - Truora en su propia documentación recomienda usar su "Web
 *    Integration" en vez de armar la integración a mano contra los
 *    endpoints de "DI Processes" — swap por su SDK/widget si el
 *    account manager de Truora lo sugiere al dar de alta la cuenta.
 *
 * SIN CONFIRMAR (hay que revisarlo con la cuenta real de Truora antes
 * de habilitar esto en producción — no encontré el detalle exacto en
 * la documentación pública):
 *  - El path y base URL exactos de "Send Identity Process Link" (la
 *    Checks API usa https://api.checks.truora.com, pero Digital
 *    Identity Web podría vivir en otro subdominio/base).
 *  - El nombre exacto de los campos del body/response de ese endpoint.
 *  - El nombre de la clave pública para verificar la firma del JWT del
 *    webhook (Truora la entrega al configurar la regla del webhook).
 *
 * Truora asigna esta info real al activar la cuenta — cuando la
 * tengan, solo hay que completar los TODO de acá abajo.
 */
export class TruoraIdentityVerificationProvider implements IIdentityVerificationProvider {
  readonly name = 'truora'

  constructor(
    private readonly apiKey: string,
    private readonly webhookPublicKeyPem: string,
    private readonly redirectAfterCompletion: string
  ) {}

  async startVerification(userId: string): Promise<StartVerificationResult> {
    // TODO: confirmar base URL y payload exacto con la cuenta real de
    // Truora antes de usar esto en producción — ver nota de arriba.
    const res = await fetch('https://api.identity.truora.com/v1/processes/send-link', {
      method: 'POST',
      headers: {
        'Truora-API-Key': this.apiKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        account_id: userId, // vincula el proceso de Truora con nuestro user_id
        redirect_url: this.redirectAfterCompletion,
      }),
    })

    if (!res.ok) {
      const text = await res.text().catch(() => '')
      throw new Error(`Truora rechazó la solicitud (${res.status}): ${text}`)
    }

    const data = await res.json()
    // TODO: confirmar los nombres reales de estos campos en la respuesta.
    return { redirectUrl: data.process_url, referenceId: data.process_id }
  }

  async parseWebhook(rawBody: string, _headers: Record<string, string>): Promise<VerificationResult> {
    // Los webhooks de Truora llegan como JWT firmado, no JSON plano —
    // hay que verificar la firma con la clave pública que Truora
    // entrega al configurar la regla del webhook, o cualquiera podría
    // falsificar una aprobación mandando un POST directo a esta ruta.
    const publicKey = await importSPKI(this.webhookPublicKeyPem, 'RS256')
    const { payload } = await jwtVerify(rawBody.trim(), publicKey)

    // TODO: confirmar los nombres reales de estos campos del payload
    // del webhook contra un evento real de Truora antes de producción.
    const referenceId = payload.process_id as string
    const truoraStatus = payload.status as string
    const status: VerificationResult['status'] =
      truoraStatus === 'success' ? 'approved' : truoraStatus === 'failed' ? 'rejected' : 'pending'

    return { referenceId, status, raw: payload as Record<string, unknown> }
  }
}
