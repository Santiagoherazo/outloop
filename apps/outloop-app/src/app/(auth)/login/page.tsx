'use client'

import { useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { Button } from '@/components/ui/Button'
import Link from 'next/link'
import { useRouter } from 'next/navigation'

export default function LoginPage() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const router = useRouter()

  const handleEmail = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setError('')
    const supabase = createClient()
    const { error: err } = await supabase.auth.signInWithPassword({ email, password })
    if (err) { setError('Email o contraseña incorrectos'); setLoading(false) }
    else router.replace('/map')
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-teal-50 to-white flex items-center justify-center p-4">
      <div className="w-full max-w-sm">
        <div className="text-center mb-8">
          <div className="text-5xl mb-3">📍</div>
          <h1 className="text-3xl font-bold text-zinc-900">Outloop</h1>
          <p className="text-sm text-zinc-500 mt-1">Conecta con personas que vibran igual</p>
        </div>

        <div className="bg-white rounded-3xl shadow-sm border border-zinc-100 p-6">
          <h2 className="text-lg font-semibold text-zinc-800 mb-5">Entrar a tu cuenta</h2>

          <form onSubmit={handleEmail} className="space-y-3">
            <input type="email" placeholder="Email" value={email}
              onChange={e => setEmail(e.target.value)} required
              className="w-full px-4 py-3 rounded-xl border border-zinc-200 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500" />
            <input type="password" placeholder="Contraseña" value={password}
              onChange={e => setPassword(e.target.value)} required
              className="w-full px-4 py-3 rounded-xl border border-zinc-200 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500" />
            {error && <p className="text-xs text-red-500">{error}</p>}
            <Button type="submit" loading={loading} size="lg" className="w-full">Entrar</Button>
          </form>

          <p className="text-center text-xs text-zinc-400 mt-4">
            ¿No tienes cuenta?{' '}
            <Link href="/signup" className="text-teal-600 font-medium hover:underline">Regístrate gratis</Link>
          </p>
        </div>
      </div>
    </div>
  )
}
