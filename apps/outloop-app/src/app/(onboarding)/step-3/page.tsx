'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { useOnboardingStore } from '@/modules/onboarding/ui/store'
import { Button } from '@/components/ui/Button'
import { ArrowLeft, ArrowRight } from 'lucide-react'

const INTEREST_GROUPS = [
  {
    group: 'Tecnología & Trabajo',
    items: [
      { label: 'Tecnología', emoji: '💻' },
      { label: 'Startups', emoji: '🚀' },
      { label: 'Diseño', emoji: '🎨' },
      { label: 'Marketing', emoji: '📊' },
      { label: 'Finanzas', emoji: '💰' },
    ],
  },
  {
    group: 'Arte & Cultura',
    items: [
      { label: 'Arte', emoji: '🖼️' },
      { label: 'Música', emoji: '🎵' },
      { label: 'Fotografía', emoji: '📸' },
      { label: 'Cine', emoji: '🎬' },
      { label: 'Literatura', emoji: '📚' },
    ],
  },
  {
    group: 'Estilo de vida',
    items: [
      { label: 'Gastronomía', emoji: '🍕' },
      { label: 'Café', emoji: '☕' },
      { label: 'Viajes', emoji: '✈️' },
      { label: 'Deportes', emoji: '⚽' },
      { label: 'Yoga', emoji: '🧘' },
    ],
  },
  {
    group: 'Naturaleza & Social',
    items: [
      { label: 'Naturaleza', emoji: '🌿' },
      { label: 'Senderismo', emoji: '🥾' },
      { label: 'Voluntariado', emoji: '🤲' },
      { label: 'Idiomas', emoji: '🗣️' },
      { label: 'Gaming', emoji: '🎮' },
    ],
  },
]

export default function Step3() {
  const store = useOnboardingStore()
  const router = useRouter()
  const [interests, setInterests] = useState<string[]>(store.interests)
  const [error, setError] = useState('')

  const toggle = (item: string) =>
    setInterests((prev) =>
      prev.includes(item) ? prev.filter((i) => i !== item) : [...prev, item]
    )

  const handleNext = () => {
    if (interests.length < 2) {
      setError('Selecciona al menos 2 intereses')
      return
    }
    store.setInterests(interests)
    router.push('/step-4')
  }

  return (
    <div className="flex-1 flex flex-col p-6 max-w-md mx-auto w-full">
      <div className="text-center mb-6">
        <h1 className="text-2xl font-bold text-mist-050">Tus intereses</h1>
        <p className="text-sm text-mist-500 mt-1">
          Selecciona los que más te apasionan —{' '}
          <span className={interests.length >= 2 ? 'text-brand-500 font-medium' : 'text-mist-500'}>
            {interests.length} elegidos
          </span>
        </p>
      </div>

      {/* Progress */}
      <div className="flex gap-1.5 mb-6">
        {[1, 2, 3, 4].map((n) => (
          <div key={n} className={`h-1 flex-1 rounded-full ${n <= 3 ? 'bg-accent-500' : 'bg-ink-700'}`} />
        ))}
      </div>

      <div className="flex-1 overflow-y-auto space-y-6 pb-4">
        {INTEREST_GROUPS.map(({ group, items }) => (
          <div key={group}>
            <p className="text-xs font-semibold text-mist-500 uppercase tracking-wider mb-2.5">
              {group}
            </p>
            <div className="flex flex-wrap gap-2">
              {items.map(({ label, emoji }) => {
                const selected = interests.includes(label)
                return (
                  <button
                    key={label}
                    onClick={() => toggle(label)}
                    className={`flex items-center gap-1.5 px-3.5 py-2 rounded-full border text-sm font-medium transition-all ${
                      selected
                        ? 'bg-brand-500 border-brand-500 text-white shadow-sm'
                        : 'bg-ink-900 border-ink-700 text-mist-300 hover:border-brand-400'
                    }`}
                  >
                    <span>{emoji}</span>
                    {label}
                  </button>
                )
              })}
            </div>
          </div>
        ))}
      </div>

      {error && <p className="text-xs text-live-500 mb-3">{error}</p>}

      <div className="flex gap-3 pt-4">
        <Button
          onClick={() => router.push('/step-2')}
          variant="secondary" size="lg"
          className="w-12 shrink-0 px-0 justify-center"
        >
          <ArrowLeft className="w-4 h-4" />
        </Button>
        <Button
          onClick={handleNext}
          size="lg" variant="accent" fullWidth className="gap-2"
          disabled={interests.length < 2}
        >
          Continuar <ArrowRight className="w-4 h-4" />
        </Button>
      </div>
    </div>
  )
}
