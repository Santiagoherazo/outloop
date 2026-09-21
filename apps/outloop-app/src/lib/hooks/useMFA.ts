'use client'

import { useCallback } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { createClient } from '@/lib/supabase/client'

export interface MFAFactor {
  id: string
  friendly_name?: string | null
  factor_type: string
  status: 'verified' | 'unverified'
  created_at: string
}

/**
 * Envuelve supabase.auth.mfa.* para manejar 2FA por TOTP (Google
 * Authenticator, Authy, etc). Requiere que MFA esté habilitado en el
 * proyecto de Supabase (Authentication → MFA → habilitar TOTP).
 *
 * Usa react-query para traer los factores en vez de un useEffect +
 * setState manual — mismo patrón que el resto de la app, y evita
 * llamar setState de forma síncrona dentro de un efecto.
 */
const MFA_QUERY_KEY = ['mfa-factors']

export function useMFA() {
  const supabase = createClient()
  const qc = useQueryClient()

  const { data: factors = [], isLoading: loading, error: queryError, refetch } = useQuery({
    queryKey: MFA_QUERY_KEY,
    queryFn: async (): Promise<MFAFactor[]> => {
      const { data, error } = await supabase.auth.mfa.listFactors()
      if (error) throw new Error(error.message)
      return (data?.totp ?? []) as MFAFactor[]
    },
  })

  const refresh = useCallback(async () => {
    await refetch()
  }, [refetch])

  const verifiedFactor = factors.find(f => f.status === 'verified') ?? null

  /** Paso 1: inicia el enrolamiento y devuelve el QR + secreto para mostrar al usuario. */
  const startEnroll = useCallback(async () => {
    const { data, error } = await supabase.auth.mfa.enroll({ factorType: 'totp' })
    if (error) throw new Error(error.message)
    return {
      factorId: data.id,
      qrCodeSvg: data.totp.qr_code,
      secret: data.totp.secret,
      uri: data.totp.uri,
    }
  }, [supabase])

  /** Paso 2: el usuario ingresa el código de 6 dígitos de su app autenticadora. */
  const confirmEnroll = useCallback(async (factorId: string, code: string) => {
    const { data: challenge, error: challengeErr } = await supabase.auth.mfa.challenge({ factorId })
    if (challengeErr) throw new Error(challengeErr.message)

    const { error: verifyErr } = await supabase.auth.mfa.verify({
      factorId,
      challengeId: challenge.id,
      code,
    })
    if (verifyErr) throw new Error('Código incorrecto. Verifica la hora de tu dispositivo e intenta de nuevo.')
    await qc.invalidateQueries({ queryKey: MFA_QUERY_KEY })
  }, [supabase, qc])

  /**
   * Genera 10 códigos de un solo uso, para el caso de perder el
   * dispositivo con la app autenticadora. Se llama justo después de un
   * confirmEnroll exitoso (la sesión ya está en aal2 en ese momento —
   * ver la nota larga en la migración sobre por qué esto importa acá:
   * la tabla mfa_backup_codes también exige aal2 por la policy
   * restrictiva global, así que generarlos en cualquier otro momento
   * sin haber pasado por un challenge real fallaría).
   * Los códigos en texto plano SOLO existen acá, en la respuesta —
   * nunca se guardan así, solo su hash. Si la persona los pierde, no
   * hay forma de recuperarlos, solo de generar unos nuevos.
   */
  const generateBackupCodes = useCallback(async (): Promise<string[]> => {
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) throw new Error('No autenticado')

    // Los códigos viejos quedan inválidos al generar unos nuevos — no
    // tiene sentido tener dos sets vigentes en simultáneo.
    await supabase.from('mfa_backup_codes').delete().eq('user_id', user.id)

    const codes = Array.from({ length: 10 }, () => {
      const bytes = crypto.getRandomValues(new Uint8Array(5))
      const hex = Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('').toUpperCase()
      return `${hex.slice(0, 5)}-${hex.slice(5, 10)}`
    })

    const rows = await Promise.all(codes.map(async (code) => ({
      user_id: user.id,
      code_hash: await sha256Hex(code),
    })))

    const { error } = await supabase.from('mfa_backup_codes').insert(rows)
    if (error) throw new Error(error.message)

    return codes
  }, [supabase])

  const unenroll = useCallback(async (factorId: string) => {
    const { error } = await supabase.auth.mfa.unenroll({ factorId })
    if (error) throw new Error(error.message)
    await qc.invalidateQueries({ queryKey: MFA_QUERY_KEY })
  }, [supabase, qc])

  return {
    factors,
    verifiedFactor,
    loading,
    error: queryError instanceof Error ? queryError.message : null,
    startEnroll,
    confirmEnroll,
    generateBackupCodes,
    unenroll,
    refresh,
  }
}

async function sha256Hex(input: string): Promise<string> {
  const data = new TextEncoder().encode(input)
  const hashBuffer = await crypto.subtle.digest('SHA-256', data)
  return Array.from(new Uint8Array(hashBuffer), b => b.toString(16).padStart(2, '0')).join('')
}

/** Verifica si la sesión actual ya alcanzó el nivel de seguridad AAL2 (2FA superado). */
export async function checkNeedsMFAChallenge() {
  const supabase = createClient()
  const { data, error } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel()
  if (error) return { needsChallenge: false }
  return { needsChallenge: data.nextLevel === 'aal2' && data.nextLevel !== data.currentLevel }
}
