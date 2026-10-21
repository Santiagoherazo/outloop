'use client'

import { useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { Button } from '@/components/ui/Button'
import { AppLogo } from '@/components/ui/AppLogo'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ModuleGate } from '@/shared/components/ModuleGate'
import { MailCheck } from 'lucide-react'

export default function SignupPage() {
  return (
    <div className="min-h-screen aurora flex flex-col items-center justify-center p-4">
      <ModuleGate moduleKey="register" alwaysShowNotice>
        <SignupForm />
      </ModuleGate>
    </div>
  )
}

function SignupForm() {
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
      <div className="w-full max-w-sm text-center">
        <div className="w-16 h-16 mx-auto mb-4 rounded-full glass flex items-center justify-center text-accent-400"><MailCheck className="w-7 h-7" /></div>
        <h2 className="text-xl font-bold text-mist-050 mb-2">Revisa tu email</h2>
        <p className="text-sm text-mist-500 mb-6">
          Te enviamos un link de confirmación a <span className="font-medium text-mist-300">{email}</span>.
          Ábrelo y luego vuelve a iniciar sesión.
        </p>
        <a href="/login" className="text-cyan-400 font-medium text-sm hover:underline">Ir al login →</a>
      </div>
    )
  }

  return (
    <div className="w-full max-w-sm">
      <div className="mb-8">
        <AppLogo />
      </div>

        <div className="glass rounded-3xl p-6">
          <h2 className="text-lg font-semibold text-mist-050 mb-5">Crear cuenta gratis</h2>

          <form onSubmit={handleSubmit} className="space-y-3">
            <input type="text" placeholder="Tu nombre" value={displayName}
              onChange={e => setDisplayName(e.target.value)} required
              className="w-full px-4 py-3 rounded-2xl bg-ink-800 border border-ink-700 text-mist-050 placeholder:text-mist-500 text-sm focus:outline-none focus:ring-2 focus:ring-accent-500" />
            <input type="email" placeholder="Email" value={email}
              onChange={e => setEmail(e.target.value)} required
              className="w-full px-4 py-3 rounded-2xl bg-ink-800 border border-ink-700 text-mist-050 placeholder:text-mist-500 text-sm focus:outline-none focus:ring-2 focus:ring-accent-500" />
            <input type="password" placeholder="Contraseña (mín. 6 caracteres)" value={password}
              onChange={e => setPassword(e.target.value)} required minLength={6}
              className="w-full px-4 py-3 rounded-2xl bg-ink-800 border border-ink-700 text-mist-050 placeholder:text-mist-500 text-sm focus:outline-none focus:ring-2 focus:ring-accent-500" />

            <div>
              <p className="text-xs font-medium text-mist-300 mb-2">¿Eres local o visitante en Medellín?</p>
              <div className="grid grid-cols-2 gap-2">
                {[
                  { value: true, label: 'Soy local', desc: 'Vivo en Medellín' },
                  { value: false, label: 'Soy visitante', desc: 'Nómada / turista' },
                ].map(opt => (
                  <button key={String(opt.value)} type="button" onClick={() => setIsLocal(opt.value)}
                    className={`p-3 rounded-2xl border-2 text-left transition-all ${isLocal === opt.value ? 'border-brand-500 bg-brand-500/10' : 'border-ink-700 bg-ink-800 hover:border-mist-500'}`}>
                    <div className="text-sm font-medium text-mist-050">{opt.label}</div>
                    <div className="text-[11px] text-mist-500 mt-0.5">{opt.desc}</div>
                  </button>
                ))}
              </div>
            </div>

            {error && <p className="text-xs text-live-500">{error}</p>}
            <Button type="submit" loading={loading} size="lg" variant="primary" className="w-full">Crear mi cuenta</Button>
          </form>

          <p className="text-center text-xs text-mist-500 mt-4">
            ¿Ya tienes cuenta?{' '}
            <Link href="/login" className="text-cyan-400 font-medium hover:underline">Entrar</Link>
          </p>
        </div>
      </div>
  )
}
