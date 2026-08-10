'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { createClient } from '@/shared/supabase/client'
import { Button, Input, Spinner } from '@outloop/ui'
import { useCurrentUser } from '@/lib/hooks/useAuth'

/**
 * A esta página se llega desde el link de invitación que manda
 * Supabase Auth (admin.inviteUserByEmail, ver outloop-admin). El
 * cliente de Supabase ya detecta el token en la URL y crea la sesión
 * solo — acá solo falta pedir una contraseña nueva y reclamar la fila
 * de venue_members que quedó pendiente con ese correo.
 */
export default function AcceptInvitePage() {
  const { userId, email, isLoading } = useCurrentUser()
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const router = useRouter()

  useEffect(() => {
    if (!isLoading && userId === null) {
      // Sin sesión — o el link ya expiró, o entraron acá directo sin invitación.
      router.replace('/login')
    }
  }, [isLoading, userId, router])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!userId || !email) return
    setBusy(true)
    setError('')

    const supabase = createClient()
    const { error: pwErr } = await supabase.auth.updateUser({ password })
    if (pwErr) {
      setError(pwErr.message)
      setBusy(false)
      return
    }

    // La fila la creó el admin (o el owner) con user_id null — la
    // reclama ahora que ya sabemos quién es (ver policy "Invited
    // users can accept their own invite").
    const { error: claimErr } = await supabase
      .from('venue_members')
      .update({ user_id: userId, accepted_at: new Date().toISOString() })
      .eq('email', email)
      .is('user_id', null)

    if (claimErr) {
      setError('No encontramos una invitación pendiente para tu correo. Escríbenos si crees que es un error.')
      setBusy(false)
      return
    }

    router.replace('/dashboard')
  }

  if (isLoading || userId === null) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Spinner size="lg" />
      </div>
    )
  }

  return (
    <div className="min-h-screen flex items-center justify-center p-4">
      <div className="w-full max-w-sm">
        <div className="text-center mb-8">
          <Link href="/" className="text-2xl font-bold text-brand-400">Outloop</Link>
          <p className="text-sm text-mist-500 mt-1">Te invitaron a administrar un negocio</p>
        </div>

        <div className="bg-ink-900 rounded-3xl border border-ink-800 p-6">
          <form onSubmit={handleSubmit} className="space-y-4">
            <p className="text-sm text-mist-400">
              Definí una contraseña para <span className="text-mist-050">{email}</span> y entrá al dashboard.
            </p>
            <Input
              label="Contraseña nueva"
              type="password"
              value={password}
              onChange={e => setPassword(e.target.value)}
              required
              minLength={8}
              autoComplete="new-password"
              placeholder="Mínimo 8 caracteres"
            />
            {error && <p className="text-sm text-live-500">{error}</p>}
            <Button type="submit" loading={busy} size="lg" fullWidth className="mt-2">
              Entrar al dashboard
            </Button>
          </form>
        </div>
      </div>
    </div>
  )
}
