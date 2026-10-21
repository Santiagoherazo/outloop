'use client'

import { useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { Button } from '@/components/ui/Button'
import { AppLogo } from '@/components/ui/AppLogo'
import Link from 'next/link'
import { ModuleGate } from '@/shared/components/ModuleGate'
import { MailCheck } from 'lucide-react'

export default function ForgotPasswordPage() {
  return (
    <div className="min-h-screen aurora flex flex-col items-center justify-center p-4">
      <ModuleGate moduleKey="login" alwaysShowNotice>
        <ForgotPasswordForm />
      </ModuleGate>
    </div>
  )
}

function ForgotPasswordForm() {
  const [email, setEmail] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [sent, setSent] = useState(false)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setError('')

    const supabase = createClient()
    // Reusa el mismo /auth/callback que ya intercambia el código PKCE
    // de forma segura (sanitiza el redirect, evita open-redirect) — le
    // decimos a dónde mandar a la persona una vez que ya tiene sesión.
    const { error: resetError } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/auth/callback?next=/reset-password`,
    })

    setLoading(false)
    if (resetError) {
      setError('No pudimos enviar el correo. Intenta de nuevo en un momento.')
      return
    }
    // Siempre mostramos éxito, exista o no esa cuenta — si dijéramos
    // "ese correo no existe" alguien podría usar este formulario para
    // averiguar qué emails están registrados en Outloop.
    setSent(true)
  }

  if (sent) {
    return (
      <div className="w-full max-w-sm text-center">
        <div className="w-16 h-16 mx-auto mb-4 rounded-full glass flex items-center justify-center text-accent-400"><MailCheck className="w-7 h-7" /></div>
        <h2 className="text-xl font-bold text-mist-050 mb-2">Revisa tu email</h2>
        <p className="text-sm text-mist-500 mb-6">
          Si <span className="font-medium text-mist-300">{email}</span> tiene una cuenta en Outloop,
          te llegó un link para elegir una contraseña nueva.
        </p>
        <Link href="/login" className="text-cyan-400 font-medium text-sm hover:underline">Volver al login →</Link>
      </div>
    )
  }

  return (
    <div className="w-full max-w-sm">
      <div className="mb-8">
        <AppLogo />
      </div>
      <div className="bg-ink-900 rounded-3xl p-6 border border-ink-800">
        <h2 className="text-lg font-semibold text-mist-050 mb-1.5">¿Olvidaste tu contraseña?</h2>
        <p className="text-sm text-mist-500 mb-5">Te mandamos un link para elegir una nueva.</p>

        <form onSubmit={handleSubmit} className="space-y-3">
          <input
            type="email" placeholder="Email" value={email} required
            onChange={e => setEmail(e.target.value)}
            className="w-full px-4 py-3 rounded-2xl bg-ink-800 border border-ink-700 text-mist-050 placeholder:text-mist-500 text-sm focus:outline-none focus:ring-2 focus:ring-accent-500"
          />
          {error && <p className="text-xs text-live-500">{error}</p>}
          <Button type="submit" loading={loading} size="lg" variant="primary" className="w-full">Enviar link</Button>
        </form>

        <p className="text-center text-xs text-mist-500 mt-4">
          <Link href="/login" className="text-cyan-400 font-medium hover:underline">Volver al login</Link>
        </p>
      </div>
    </div>
  )
}
