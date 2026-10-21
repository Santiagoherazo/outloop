'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { useOnboardingStore } from '@/modules/onboarding/ui/store'
import { Button } from '@/components/ui/Button'
import { ArrowLeft, ArrowRight, Briefcase, Handshake, Compass, Heart, type LucideIcon } from 'lucide-react'
import type { UserGoalValue } from '@outloop/domain'

const LANGUAGES = [
  { code: 'Español', flag: '🇨🇴' },
  { code: 'English', flag: '🇺🇸' },
  { code: 'Français', flag: '🇫🇷' },
  { code: 'Português', flag: '🇧🇷' },
  { code: 'Deutsch', flag: '🇩🇪' },
  { code: 'Italiano', flag: '🇮🇹' },
  { code: '日本語', flag: '🇯🇵' },
  { code: '中文', flag: '🇨🇳' },
]

const GOALS: { value: UserGoalValue; Icon: LucideIcon; label: string; desc: string }[] = [
  { value: 'networking', Icon: Briefcase, label: 'Networking', desc: 'Conectar con profesionales' },
  { value: 'friends', Icon: Handshake, label: 'Amigos', desc: 'Hacer nuevos amigos' },
  { value: 'experiences', Icon: Compass, label: 'Experiencias', desc: 'Vivir aventuras únicas' },
  { value: 'romantic', Icon: Heart, label: 'Conexión', desc: 'Conocer a alguien especial' },
]

export default function Step2() {
  const store = useOnboardingStore()
  const router = useRouter()
  const [languages, setLanguages] = useState<string[]>(store.languages)
  const [goals, setGoals] = useState<UserGoalValue[]>(store.goals)
  const [error, setError] = useState('')

  const toggle = <T,>(arr: T[], item: T): T[] =>
    arr.includes(item) ? arr.filter((i) => i !== item) : [...arr, item]

  const handleNext = () => {
    if (languages.length === 0) { setError('Selecciona al menos 1 idioma'); return }
    if (goals.length === 0) { setError('Selecciona al menos 1 objetivo'); return }
    store.setLanguagesAndGoals({ languages, goals })
    router.push('/step-3')
  }

  return (
    <div className="flex-1 flex flex-col justify-center p-6 max-w-md mx-auto w-full">
      <div className="text-center mb-6">
        <h1 className="text-2xl font-bold text-mist-050">Idiomas y objetivos</h1>
        <p className="text-sm text-mist-500 mt-1">Esto nos ayuda a conectarte con las personas correctas</p>
      </div>

      {/* Progress */}
      <div className="flex gap-1.5 mb-8">
        {[1, 2, 3, 4].map((n) => (
          <div key={n} className={`h-1 flex-1 rounded-full ${n <= 2 ? 'bg-accent-500' : 'bg-ink-700'}`} />
        ))}
      </div>

      <div className="space-y-7">
        {/* Languages */}
        <div>
          <label className="block text-sm font-semibold text-mist-300 mb-3">
            ¿Qué idiomas hablas? <span className="text-mist-500 font-normal">(puedes elegir varios)</span>
          </label>
          <div className="grid grid-cols-2 gap-2">
            {LANGUAGES.map(({ code, flag }) => (
              <button
                key={code}
                onClick={() => setLanguages(toggle(languages, code))}
                className={`flex items-center gap-2.5 px-4 py-3 rounded-xl border-2 text-sm font-medium transition-all ${
                  languages.includes(code)
                    ? 'border-brand-500 bg-brand-500/10 text-mist-050'
                    : 'border-ink-700 bg-ink-900 text-mist-300 hover:border-mist-500'
                }`}
              >
                <span className="text-xl">{flag}</span>
                {code}
              </button>
            ))}
          </div>
        </div>

        {/* Goals */}
        <div>
          <label className="block text-sm font-semibold text-mist-300 mb-3">
            ¿Qué buscas en Outloop? <span className="text-mist-500 font-normal">(puedes elegir varios)</span>
          </label>
          <div className="grid grid-cols-2 gap-3">
            {GOALS.map(({ value, Icon, label, desc }) => (
              <button
                key={value}
                onClick={() => setGoals(toggle(goals, value))}
                className={`p-4 rounded-2xl border-2 text-left transition-all ${
                  goals.includes(value)
                    ? 'border-brand-500 bg-brand-500/10'
                    : 'border-ink-700 bg-ink-900 hover:border-mist-500'
                }`}
              >
                <Icon className="w-6 h-6 mb-1.5 text-accent-400" />
                <div className="text-sm font-semibold text-mist-050">{label}</div>
                <div className="text-xs text-mist-500 mt-0.5">{desc}</div>
              </button>
            ))}
          </div>
        </div>

        {error && <p className="text-xs text-live-500">{error}</p>}

        <div className="flex gap-3">
          <Button
            onClick={() => router.push('/step-1')}
            variant="secondary" size="lg"
            className="w-12 shrink-0 px-0 justify-center"
          >
            <ArrowLeft className="w-4 h-4" />
          </Button>
          <Button onClick={handleNext} size="lg" variant="primary" fullWidth className="gap-2">
            Continuar <ArrowRight className="w-4 h-4" />
          </Button>
        </div>
      </div>
    </div>
  )
}
