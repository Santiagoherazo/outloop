'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { Button } from '@/components/ui/Button'
import { AppLogo } from '@/components/ui/AppLogo'
import { useCurrentUser } from '@/lib/hooks/useAuth'

/**
 * Se llega acá desde /auth/callback?next=/reset-password, ya con una
 * sesión de recuperación establecida (Supabase la crea al intercambiar
 * el código del link que mandó resetPasswordForEmail). Si alguien
 * entra directo sin ese link, no hay sesión — se lo manda al login.
 */
export default function ResetPasswordPage() {
  const { userId, loading: isLoading } = useCurrentUser()
  const router = useRouter()
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    if (password.length < 8) {
      setError('La contraseña debe tener al menos 8 caracteres')
      return
    }
    if (password !== confirmPassword) {
      setError('Las contraseñas no coinciden')
      return
    }

    setBusy(true)
    const supabase = createClient()
    const { error: updateError } = await supabase.auth.updateUser({ password })
    setBusy(false)

    if (updateError) {
      setError('No se pudo actualizar la contraseña. Pide un nuevo link e intenta de nuevo.')
      return
    }
    router.replace('/map')
  }

  if (isLoading) {
    return (
      <div className="min-h-screen bg-ink-950 flex items-center justify-center">
        <div className="w-7 h-7 border-2 border-cyan-500 border-t-transparent rounded-full animate-spin" />
      </div>
    )
  }

  if (!userId) {
    return (
      <div className="min-h-screen bg-ink-950 flex flex-col items-center justify-center p-4 text-center gap-3">
        <p className="text-sm text-mist-300">Este link ya no es válido o expiró.</p>
        <Button onClick={() => router.push('/forgot-password')}>Pedir uno nuevo</Button>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-ink-950 flex flex-col items-center justify-center p-4">
      <div className="w-full max-w-sm">
        <div className="mb-8">
          <AppLogo />
        </div>
        <div className="bg-ink-900 rounded-3xl p-6 border border-ink-800">
          <h2 className="text-lg font-semibold text-mist-050 mb-1.5">Elige una contraseña nueva</h2>
          <p className="text-sm text-mist-500 mb-5">Mínimo 8 caracteres.</p>

          <form onSubmit={handleSubmit} className="space-y-3">
            <input
              type="password" placeholder="Contraseña nueva" value={password} required minLength={8}
              onChange={e => setPassword(e.target.value)}
              className="w-full px-4 py-3 rounded-2xl bg-ink-800 border border-ink-700 text-mist-050 placeholder:text-mist-500 text-sm focus:outline-none focus:ring-2 focus:ring-accent-500"
            />
            <input
              type="password" placeholder="Repite la contraseña" value={confirmPassword} required
              onChange={e => setConfirmPassword(e.target.value)}
              className="w-full px-4 py-3 rounded-2xl bg-ink-800 border border-ink-700 text-mist-050 placeholder:text-mist-500 text-sm focus:outline-none focus:ring-2 focus:ring-accent-500"
            />
            {error && <p className="text-xs text-live-500">{error}</p>}
            <Button type="submit" loading={busy} size="lg" variant="accent" className="w-full">Guardar contraseña</Button>
          </form>
        </div>
      </div>
    </div>
  )
}
