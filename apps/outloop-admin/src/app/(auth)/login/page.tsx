'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/shared/supabase/client'
import { Button } from '@outloop/ui'

export default function AdminLoginPage() {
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
      setError('Credenciales incorrectas')
      setLoading(false)
      return
    }

    const { data: adminRow } = await supabase
      .from('admin_users')
      .select('user_id')
      .eq('user_id', data.user.id)
      .single()

    if (!adminRow) {
      await supabase.auth.signOut()
      setError('No tienes permisos de administrador')
      setLoading(false)
      return
    }

    router.replace('/dashboard')
  }

  return (
    <div className="min-h-screen bg-ink-900 flex items-center justify-center p-4">
      <div className="w-full max-w-sm">
        <div className="text-center mb-8">
          <div className="text-5xl mb-3">📍</div>
          <h1 className="text-2xl font-bold text-white">Outloop Admin</h1>
          <p className="text-sm text-mist-500 mt-1">Acceso solo para administradores</p>
        </div>

        <div className="bg-ink-800 rounded-3xl border border-ink-700 p-6">
          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-mist-500 mb-1.5">Email</label>
              <input
                type="email"
                value={email}
                onChange={e => setEmail(e.target.value)}
                required
                autoComplete="email"
                placeholder="admin@outloop.app"
                className="w-full px-4 py-3 rounded-xl bg-ink-900 border border-ink-700 text-white text-sm placeholder-mist-500 focus:outline-none focus:ring-2 focus:ring-brand-500 focus:border-transparent"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-mist-500 mb-1.5">Contraseña</label>
              <input
                type="password"
                value={password}
                onChange={e => setPassword(e.target.value)}
                required
                autoComplete="current-password"
                placeholder="••••••••"
                className="w-full px-4 py-3 rounded-xl bg-ink-900 border border-ink-700 text-white text-sm placeholder-mist-500 focus:outline-none focus:ring-2 focus:ring-brand-500 focus:border-transparent"
              />
            </div>

            {error && (
              <div className="bg-live-500/10 border border-live-500/20 rounded-xl px-4 py-3">
                <p className="text-sm text-red-400">{error}</p>
              </div>
            )}

            <Button
              type="submit"
              loading={loading}
              size="lg"
              fullWidth
              className="mt-2"
            >
              Iniciar sesión
            </Button>
          </form>
        </div>

        <p className="text-center text-xs text-mist-300 mt-6">
          Panel de administración interno · Solo acceso autorizado
        </p>
      </div>
    </div>
  )
}
