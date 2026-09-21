'use client'

import { useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { Button } from '@/components/ui/Button'
import { AppLogo } from '@/components/ui/AppLogo'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ShieldCheck } from 'lucide-react'
import { ModuleGate } from '@/shared/components/ModuleGate'

export default function LoginPage() {
  return (
    <div className="min-h-screen bg-ink-950 flex flex-col items-center justify-center p-4">
      <ModuleGate moduleKey="login" alwaysShowNotice>
        <LoginForm />
      </ModuleGate>
    </div>
  )
}

function LoginForm() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const router = useRouter()

  // Paso 2FA — solo aparece si la cuenta tiene verificación en dos pasos activada
  const [needsMfa, setNeedsMfa] = useState(false)
  const [mfaFactorId, setMfaFactorId] = useState('')
  const [mfaCode, setMfaCode] = useState('')
  const [usingBackupCode, setUsingBackupCode] = useState(false)
  const [backupCode, setBackupCode] = useState('')

  const handleEmail = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setError('')
    const supabase = createClient()
    const { error: err } = await supabase.auth.signInWithPassword({ email, password })
    if (err) {
      setError('Email o contraseña incorrectos')
      setLoading(false)
      return
    }

    const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel()
    if (aal && aal.nextLevel === 'aal2' && aal.nextLevel !== aal.currentLevel) {
      const { data: factorsData } = await supabase.auth.mfa.listFactors()
      const factor = factorsData?.totp?.[0]
      if (factor) {
        setMfaFactorId(factor.id)
        setNeedsMfa(true)
        setLoading(false)
        return
      }
    }

    router.replace('/map')
  }

  const handleMfaVerify = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setError('')
    const supabase = createClient()
    const { data: challenge, error: challengeErr } = await supabase.auth.mfa.challenge({ factorId: mfaFactorId })
    if (challengeErr) { setError(challengeErr.message); setLoading(false); return }

    const { error: verifyErr } = await supabase.auth.mfa.verify({
      factorId: mfaFactorId,
      challengeId: challenge.id,
      code: mfaCode,
    })
    if (verifyErr) {
      setError('Código incorrecto. Intenta de nuevo.')
      setLoading(false)
      return
    }
    router.replace('/map')
  }

  const handleBackupCodeRecover = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setError('')
    try {
      const res = await fetch('/api/mfa/recover', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: backupCode }),
      })
      const body = await res.json()
      if (!res.ok) throw new Error(body.error ?? 'Código inválido o ya usado')
      router.replace('/security')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Código inválido o ya usado')
      setLoading(false)
    }
  }

  return (
    <div className="w-full max-w-sm">
        <div className="mb-8">
          <AppLogo />
        </div>

        <div className="bg-ink-900 rounded-3xl border border-ink-700 p-6">
          {!needsMfa ? (
            <>
              <h2 className="text-lg font-semibold text-mist-050 mb-5">Entrar a tu cuenta</h2>

              <form onSubmit={handleEmail} className="space-y-3">
                <input type="email" placeholder="Email" value={email}
                  onChange={e => setEmail(e.target.value)} required
                  className="w-full px-4 py-3 rounded-2xl bg-ink-800 border border-ink-700 text-mist-050 placeholder:text-mist-500 text-sm focus:outline-none focus:ring-2 focus:ring-accent-500" />
                <input type="password" placeholder="Contraseña" value={password}
                  onChange={e => setPassword(e.target.value)} required
                  className="w-full px-4 py-3 rounded-2xl bg-ink-800 border border-ink-700 text-mist-050 placeholder:text-mist-500 text-sm focus:outline-none focus:ring-2 focus:ring-accent-500" />
                {error && <p className="text-xs text-live-500">{error}</p>}
                <Button type="submit" loading={loading} size="lg" variant="accent" className="w-full">Entrar</Button>
                <Link href="/forgot-password" className="block text-center text-xs text-mist-500 hover:text-mist-300">
                  ¿Olvidaste tu contraseña?
                </Link>
              </form>

              <p className="text-center text-xs text-mist-500 mt-4">
                ¿No tienes cuenta?{' '}
                <Link href="/signup" className="text-cyan-400 font-medium hover:underline">Regístrate gratis</Link>
              </p>
            </>
          ) : !usingBackupCode ? (
            <>
              <div className="flex items-center gap-2.5 mb-1.5">
                <div className="w-9 h-9 rounded-full bg-cyan-500/15 flex items-center justify-center shrink-0">
                  <ShieldCheck className="w-4 h-4 text-cyan-400" />
                </div>
                <h2 className="text-lg font-semibold text-mist-050">Verificación en dos pasos</h2>
              </div>
              <p className="text-xs text-mist-500 mb-5">
                Ingresa el código de 6 dígitos de tu app autenticadora.
              </p>

              <form onSubmit={handleMfaVerify} className="space-y-3">
                <input
                  type="text" inputMode="numeric" autoComplete="one-time-code" maxLength={6} required
                  autoFocus
                  value={mfaCode}
                  onChange={e => setMfaCode(e.target.value.replace(/\D/g, ''))}
                  placeholder="000000"
                  className="w-full px-4 py-3.5 rounded-2xl bg-ink-800 border border-ink-700 text-mist-050 text-center text-lg font-mono tracking-[0.5em] placeholder:text-mist-500 focus:outline-none focus:ring-2 focus:ring-accent-400" />
                {error && <p className="text-xs text-live-500">{error}</p>}
                <Button type="submit" loading={loading} size="lg" variant="accent" className="w-full" disabled={mfaCode.length !== 6}>
                  Verificar
                </Button>
                <button
                  type="button"
                  onClick={() => { setNeedsMfa(false); setMfaCode(''); setError('') }}
                  className="w-full text-center text-xs text-mist-500 hover:text-mist-300 pt-1"
                >
                  Volver
                </button>
                <button
                  type="button"
                  onClick={() => { setUsingBackupCode(true); setError(''); setMfaCode('') }}
                  className="w-full text-center text-xs text-mist-500 hover:text-mist-300"
                >
                  Perdí mi dispositivo — usar código de respaldo
                </button>
              </form>
            </>
          ) : (
            <>
              <div className="flex items-center gap-2.5 mb-1.5">
                <div className="w-9 h-9 rounded-full bg-cyan-500/15 flex items-center justify-center shrink-0">
                  <ShieldCheck className="w-4 h-4 text-cyan-400" />
                </div>
                <h2 className="text-lg font-semibold text-mist-050">Código de respaldo</h2>
              </div>
              <p className="text-xs text-mist-500 mb-5">
                Usar un código de respaldo desactiva la verificación en dos pasos de tu cuenta —
                te recomendamos volver a activarla con un dispositivo nuevo apenas entres.
              </p>

              <form onSubmit={handleBackupCodeRecover} className="space-y-3">
                <input
                  type="text" autoCapitalize="characters" required autoFocus
                  value={backupCode}
                  onChange={e => setBackupCode(e.target.value.toUpperCase())}
                  placeholder="XXXXX-XXXXX"
                  className="w-full px-4 py-3.5 rounded-2xl bg-ink-800 border border-ink-700 text-mist-050 text-center text-lg font-mono tracking-widest placeholder:text-mist-500 focus:outline-none focus:ring-2 focus:ring-accent-400"
                />
                {error && <p className="text-xs text-live-500">{error}</p>}
                <Button type="submit" loading={loading} size="lg" variant="accent" className="w-full" disabled={!backupCode}>
                  Recuperar acceso
                </Button>
                <button
                  type="button"
                  onClick={() => { setUsingBackupCode(false); setError(''); setBackupCode('') }}
                  className="w-full text-center text-xs text-mist-500 hover:text-mist-300 pt-1"
                >
                  Volver
                </button>
              </form>
            </>
          )}
        </div>
      </div>
  )
}
