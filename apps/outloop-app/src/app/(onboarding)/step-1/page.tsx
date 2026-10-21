'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { useOnboardingStore } from '@/modules/onboarding/ui/store'
import { Button } from '@/components/ui/Button'
import { ArrowRight, Home, Plane, MapPin } from 'lucide-react'

const COUNTRIES = [
  'Colombia', 'Argentina', 'México', 'España', 'Estados Unidos',
  'Brasil', 'Chile', 'Perú', 'Venezuela', 'Ecuador', 'Otro',
]

export default function Step1() {
  const store = useOnboardingStore()
  const router = useRouter()

  const [displayName, setDisplayName] = useState(store.displayName)
  const [username, setUsername] = useState(store.username)
  const [isLocal, setIsLocal] = useState<boolean | null>(store.isLocal)
  const [homeCountry, setHomeCountry] = useState(store.homeCountry)
  const [error, setError] = useState('')

  const usernameClean = username.toLowerCase().replace(/[^a-z0-9_]/g, '')

  const handleNext = () => {
    if (!displayName.trim() || displayName.trim().length < 2) {
      setError('El nombre debe tener al menos 2 caracteres'); return
    }
    if (!usernameClean || usernameClean.length < 3) {
      setError('El username debe tener al menos 3 caracteres'); return
    }
    if (isLocal === null) {
      setError('Indica si eres local o visitante'); return
    }
    if (!isLocal && !homeCountry) {
      setError('¿De dónde vienes?'); return
    }
    store.setIdentity({
      displayName: displayName.trim(),
      username: usernameClean,
      isLocal,
      homeCountry: isLocal ? 'Colombia' : homeCountry,
    })
    router.push('/step-2')
  }

  return (
    <div className="flex-1 flex flex-col justify-center p-6 max-w-md mx-auto w-full">
      {/* Header */}
      <div className="text-center mb-8">
        <div className="w-16 h-16 mx-auto mb-4 rounded-full glass flex items-center justify-center text-accent-400"><MapPin className="w-7 h-7" /></div>
        <h1 className="text-2xl font-bold text-mist-050">Bienvenido a Outloop</h1>
        <p className="text-sm text-mist-500 mt-1">Cuéntanos quién eres — solo toma 2 minutos</p>
      </div>

      {/* Progress */}
      <div className="flex gap-1.5 mb-8">
        {[1, 2, 3, 4].map((n) => (
          <div key={n} className={`h-1 flex-1 rounded-full ${n === 1 ? 'bg-accent-500' : 'bg-ink-700'}`} />
        ))}
      </div>

      <div className="space-y-5">
        <div>
          <label className="block text-sm font-semibold text-mist-300 mb-1.5">¿Cómo te llamas?</label>
          <input
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            placeholder="Tu nombre o apodo"
            className="w-full h-12 px-4 rounded-xl border border-ink-700 bg-ink-800 text-mist-050 placeholder:text-mist-500 text-sm focus:outline-none focus:ring-2 focus:ring-accent-500"
          />
        </div>

        <div>
          <label className="block text-sm font-semibold text-mist-300 mb-1.5">Elige tu username</label>
          <div className="relative">
            <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-mist-500 text-sm">@</span>
            <input
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="santi_dev"
              className="w-full h-12 pl-7 pr-4 rounded-xl border border-ink-700 bg-ink-800 text-mist-050 placeholder:text-mist-500 text-sm focus:outline-none focus:ring-2 focus:ring-accent-500"
            />
          </div>
          {usernameClean && usernameClean !== username && (
            <p className="text-xs text-mist-500 mt-1">Se guardará como @{usernameClean}</p>
          )}
        </div>

        <div>
          <label className="block text-sm font-semibold text-mist-300 mb-2">¿Eres local o visitante en Medellín?</label>
          <div className="grid grid-cols-2 gap-3">
            {[
              { value: true, Icon: Home, label: 'Local', desc: 'Vivo aquí' },
              { value: false, Icon: Plane, label: 'Visitante', desc: 'Nómada / turista' },
            ].map((opt) => (
              <button
                key={String(opt.value)}
                onClick={() => setIsLocal(opt.value)}
                className={`p-4 rounded-2xl border-2 text-left transition-all ${
                  isLocal === opt.value
                    ? 'border-brand-500 bg-brand-500/10'
                    : 'border-ink-700 hover:border-mist-500 bg-ink-900'
                }`}
              >
                <opt.Icon className="w-6 h-6 mb-1.5 text-accent-400" />
                <div className="text-sm font-semibold text-mist-050">{opt.label}</div>
                <div className="text-xs text-mist-500">{opt.desc}</div>
              </button>
            ))}
          </div>
        </div>

        {isLocal === false && (
          <div>
            <label className="block text-sm font-semibold text-mist-300 mb-1.5">¿De dónde vienes?</label>
            <select
              value={homeCountry}
              onChange={(e) => setHomeCountry(e.target.value)}
              className="w-full h-12 px-4 rounded-xl border border-ink-700 text-sm focus:outline-none focus:ring-2 focus:ring-accent-500 bg-ink-900"
            >
              <option value="">Selecciona tu país</option>
              {COUNTRIES.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
        )}

        {error && <p className="text-xs text-live-500">{error}</p>}

        <Button onClick={handleNext} size="lg" variant="primary" fullWidth className="gap-2 mt-2">
          Continuar <ArrowRight className="w-4 h-4" />
        </Button>
      </div>
    </div>
  )
}
