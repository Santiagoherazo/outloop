'use client'

import { useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { Button } from '@/components/ui/Button'
import Link from 'next/link'
import { useRouter } from 'next/navigation'

export default function SignupPage() {
  const [displayName, setDisplayName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [isLocal, setIsLocal] = useState<boolean | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [emailSent, setEmailSent] = useState(false)
  const router = useRouter()

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (isLocal === null) { setError('Indica si eres local o visitante'); return }
    setLoading(true)
    setError('')
    const supabase = createClient()

    const { data, error: err } = await supabase.auth.signUp({
      email,
      password,
      options: { data: { full_name: displayName } },
    })

    if (err) { setError(err.message); setLoading(false); return }

    if (data.user) {
      await supabase.from('profiles')
        .update({ display_name: displayName, is_local: isLocal })
        .eq('id', data.user.id)
    }

    if (data.session) {
      router.push('/step-1')
    } else {
      setEmailSent(true)
      setLoading(false)
    }
  }

  if (emailSent) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-teal-50 to-white flex items-center justify-center p-4">
        <div className="w-full max-w-sm text-center">
          <div className="text-5xl mb-4">📬</div>
          <h2 className="text-xl font-bold text-zinc-900 mb-2">Revisa tu email</h2>
          <p className="text-sm text-zinc-500 mb-6">
            Te enviamos un link de confirmación a <span className="font-medium text-zinc-700">{email}</span>.
            Ábrelo y luego vuelve a iniciar sesión.
          </p>
          <a href="/login" className="text-teal-600 font-medium text-sm hover:underline">Ir al login →</a>
        </div>
      </div>
    )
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
          <h2 className="text-lg font-semibold text-zinc-800 mb-5">Crear cuenta gratis</h2>

          <form onSubmit={handleSubmit} className="space-y-3">
            <input type="text" placeholder="Tu nombre" value={displayName}
              onChange={e => setDisplayName(e.target.value)} required
              className="w-full px-4 py-3 rounded-xl border border-zinc-200 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500" />
            <input type="email" placeholder="Email" value={email}
              onChange={e => setEmail(e.target.value)} required
              className="w-full px-4 py-3 rounded-xl border border-zinc-200 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500" />
            <input type="password" placeholder="Contraseña (mín. 6 caracteres)" value={password}
              onChange={e => setPassword(e.target.value)} required minLength={6}
              className="w-full px-4 py-3 rounded-xl border border-zinc-200 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500" />

            <div>
              <p className="text-xs font-medium text-zinc-600 mb-2">¿Eres local o visitante en Medellín?</p>
              <div className="grid grid-cols-2 gap-2">
                {[
                  { value: true, label: '🏠 Soy local', desc: 'Vivo en Medellín' },
                  { value: false, label: '✈️ Soy visitante', desc: 'Nómada / turista' },
                ].map(opt => (
                  <button key={String(opt.value)} type="button" onClick={() => setIsLocal(opt.value)}
                    className={`p-3 rounded-xl border-2 text-left transition-all ${isLocal === opt.value ? 'border-teal-500 bg-teal-50' : 'border-zinc-100 hover:border-zinc-200'}`}>
                    <div className="text-sm font-medium text-zinc-800">{opt.label}</div>
                    <div className="text-[11px] text-zinc-400 mt-0.5">{opt.desc}</div>
                  </button>
                ))}
              </div>
            </div>

            {error && <p className="text-xs text-red-500">{error}</p>}
            <Button type="submit" loading={loading} size="lg" className="w-full">Crear mi cuenta</Button>
          </form>

          <p className="text-center text-xs text-zinc-400 mt-4">
            ¿Ya tienes cuenta?{' '}
            <Link href="/login" className="text-teal-600 font-medium hover:underline">Entrar</Link>
          </p>
        </div>
      </div>
    </div>
  )
}
