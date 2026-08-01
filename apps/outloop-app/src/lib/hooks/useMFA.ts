'use client'

import { useCallback, useEffect, useState } from 'react'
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
 */
export function useMFA() {
  const supabase = createClient()
  const [factors, setFactors] = useState<MFAFactor[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const refresh = useCallback(async () => {
    setLoading(true)
    const { data, error } = await supabase.auth.mfa.listFactors()
    if (error) {
      setError(error.message)
    } else {
      setFactors((data?.totp ?? []) as MFAFactor[])
      setError(null)
    }
    setLoading(false)
  }, [supabase])

  useEffect(() => { refresh() }, [refresh])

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
    await refresh()
  }, [supabase, refresh])

  const unenroll = useCallback(async (factorId: string) => {
    const { error } = await supabase.auth.mfa.unenroll({ factorId })
    if (error) throw new Error(error.message)
    await refresh()
  }, [supabase, refresh])

  return { factors, verifiedFactor, loading, error, startEnroll, confirmEnroll, unenroll, refresh }
}

/** Verifica si la sesión actual ya alcanzó el nivel de seguridad AAL2 (2FA superado). */
export async function checkNeedsMFAChallenge() {
  const supabase = createClient()
  const { data, error } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel()
  if (error) return { needsChallenge: false }
  return { needsChallenge: data.nextLevel === 'aal2' && data.nextLevel !== data.currentLevel }
}
