'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { createClient } from '@/shared/supabase/client'
import { Button, Input } from '@outloop/ui'

export default function VenueLoginPage() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const router = useRouter()

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setError('')

    const supabase = createClient()
    const { data, error: authErr } = await supabase.auth.signInWithPassword({ email, password })

    if (authErr || !data.user) {
      setError('Correo o contraseña incorrectos.')
      setLoading(false)
      return
    }

    router.replace('/dashboard')
  }

  return (
    <div className="min-h-screen flex items-center justify-center p-4">
      <div className="w-full max-w-sm">
        <div className="text-center mb-8">
          <Link href="/" className="text-2xl font-bold text-brand-400">Outloop</Link>
          <p className="text-sm text-mist-500 mt-1">Dashboard para negocios</p>
        </div>

        <div className="bg-ink-900 rounded-3xl border border-ink-800 p-6">
          <form onSubmit={handleLogin} className="space-y-4">
            <Input
              label="Correo"
              type="email"
              value={email}
              onChange={e => setEmail(e.target.value)}
              required
              autoComplete="email"
              placeholder="tu@negocio.com"
            />
            <Input
              label="Contraseña"
              type="password"
              value={password}
              onChange={e => setPassword(e.target.value)}
              required
              autoComplete="current-password"
              placeholder="••••••••"
            />

            {error && <p className="text-sm text-live-500">{error}</p>}

            <Button type="submit" loading={loading} size="lg" fullWidth className="mt-2">
              Iniciar sesión
            </Button>
          </form>
        </div>

        <p className="text-center text-xs text-mist-500 mt-6">
          ¿Todavía no registraste tu negocio?{' '}
          <Link href="/#registro" className="text-brand-400 hover:underline">Regístralo acá</Link>
        </p>
      </div>
    </div>
  )
}
