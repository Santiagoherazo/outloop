'use client'

import { useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Camera, ArrowLeft, Check } from 'lucide-react'
import { useOnboardingStore } from '@/modules/onboarding/ui/store'
import { Button } from '@/components/ui/Button'
import { createClient } from '@/lib/supabase/client'
import { SupabaseUserRepository } from '@/modules/onboarding/infrastructure/SupabaseUserRepository'
import { CompleteOnboarding } from '@/modules/onboarding/application'

export default function Step4() {
  const store = useOnboardingStore()
  const router = useRouter()
  const fileRef = useRef<HTMLInputElement>(null)
  const [preview, setPreview] = useState<string | null>(store.avatarUrl)
  const [uploading, setUploading] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return

    const ALLOWED = ['image/jpeg', 'image/png', 'image/webp']
    const MAX_BYTES = 5 * 1024 * 1024
    if (!ALLOWED.includes(file.type)) {
      setError('Formato no soportado. Usa JPG, PNG o WEBP.')
      e.target.value = ''
      return
    }
    if (file.size > MAX_BYTES) {
      setError('La imagen es muy pesada (máx. 5MB).')
      e.target.value = ''
      return
    }

    setUploading(true)
    setError('')
    try {
      const supabase = createClient()
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) throw new Error('No autenticado')

      const ext = file.name.split('.').pop() ?? 'jpg'
      const path = `avatars/${user.id}.${ext}`
      const { error: uploadError } = await supabase.storage
        .from('avatars')
        .upload(path, file, { upsert: true, cacheControl: '3600' })
      if (uploadError) throw new Error(uploadError.message)

      const { data } = supabase.storage.from('avatars').getPublicUrl(path)
      const url = `${data.publicUrl}?t=${Date.now()}`
      setPreview(url)
      store.setAvatarUrl(url)
    } catch (err) {
      setError('Error al subir la foto. Puedes continuar sin ella.')
    } finally {
      setUploading(false)
      e.target.value = ''
    }
  }

  const handleFinish = async () => {
    setSubmitting(true)
    setError('')
    try {
      const supabase = createClient()
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) throw new Error('No autenticado')

      const userRepo = new SupabaseUserRepository(supabase)
      const useCase = new CompleteOnboarding(userRepo)

      await useCase.execute(user.id, {
        displayName: store.displayName,
        username: store.username,
        isLocal: store.isLocal ?? true,
        homeCountry: store.homeCountry || null,
        languages: store.languages,
        interests: store.interests,
        goals: store.goals,
        avatarUrl: store.avatarUrl,
      })

      store.reset()
      router.replace('/map')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al guardar tu perfil')
    } finally {
      setSubmitting(false)
    }
  }

  const initials = store.displayName.split(' ').map((n) => n[0]).join('').toUpperCase().slice(0, 2)

  return (
    <div className="flex-1 flex flex-col justify-center p-6 max-w-md mx-auto w-full">
      <div className="text-center mb-6">
        <h1 className="text-2xl font-bold text-mist-050">Foto de perfil</h1>
        <p className="text-sm text-mist-500 mt-1">
          Opcional, pero ayuda a que los demás te reconozcan
        </p>
      </div>

      {/* Progress */}
      <div className="flex gap-1.5 mb-8">
        {[1, 2, 3, 4].map((n) => (
          <div key={n} className="h-1 flex-1 rounded-full bg-accent-500" />
        ))}
      </div>

      {/* Avatar picker */}
      <div className="flex flex-col items-center mb-8">
        <button
          onClick={() => fileRef.current?.click()}
          disabled={uploading}
          className="relative group"
        >
          <div className="w-28 h-28 rounded-full overflow-hidden bg-ink-800 flex items-center justify-center ring-4 ring-ink-900 shadow-lg">
            {preview
              ? <img src={preview} alt="avatar" className="w-full h-full object-cover" />
              : <span className="text-3xl font-bold text-brand-500">{initials || '?'}</span>
            }
          </div>
          <div className={`absolute inset-0 rounded-full bg-black/30 flex items-center justify-center transition-opacity ${uploading ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'}`}>
            {uploading
              ? <div className="w-6 h-6 border-2 border-white border-t-transparent rounded-full animate-spin" />
              : <Camera className="w-6 h-6 text-white" />
            }
          </div>
        </button>
        <p className="text-xs text-mist-500 mt-3">
          {preview ? 'Toca para cambiar' : 'Toca para agregar foto'}
        </p>
        <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={handleFile} />
      </div>

      {/* Summary */}
      <div className="bg-ink-950 rounded-2xl p-4 mb-6 space-y-2.5">
        <p className="text-xs font-semibold text-mist-500 uppercase tracking-wider">Tu perfil</p>
        <div className="flex justify-between text-sm">
          <span className="text-mist-500">Nombre</span>
          <span className="font-medium text-mist-050">{store.displayName}</span>
        </div>
        <div className="flex justify-between text-sm">
          <span className="text-mist-500">Username</span>
          <span className="font-medium text-mist-050">@{store.username}</span>
        </div>
        <div className="flex justify-between text-sm">
          <span className="text-mist-500">Tipo</span>
          <span className="font-medium text-mist-050">{store.isLocal ? '🏠 Local' : `✈️ ${store.homeCountry}`}</span>
        </div>
        <div className="flex justify-between text-sm">
          <span className="text-mist-500">Idiomas</span>
          <span className="font-medium text-mist-050">{store.languages.join(', ')}</span>
        </div>
        <div className="flex justify-between text-sm">
          <span className="text-mist-500">Intereses</span>
          <span className="font-medium text-mist-050 text-right max-w-[180px]">{store.interests.slice(0, 3).join(', ')}{store.interests.length > 3 ? `...` : ''}</span>
        </div>
      </div>

      {error && <p className="text-xs text-live-500 mb-3 text-center">{error}</p>}

      <div className="flex gap-3">
        <Button
          onClick={() => router.push('/step-3')}
          variant="secondary" size="lg"
          className="w-12 shrink-0 px-0 justify-center"
        >
          <ArrowLeft className="w-4 h-4" />
        </Button>
        <Button
          onClick={handleFinish}
          loading={submitting}
          size="lg" variant="accent" fullWidth className="gap-2"
        >
          <Check className="w-4 h-4" /> ¡Empezar!
        </Button>
      </div>
    </div>
  )
}
