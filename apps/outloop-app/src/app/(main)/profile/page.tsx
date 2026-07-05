'use client'

import { useEffect, useRef, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import type { Profile, UserGoal } from '@/types'
import { Button } from '@/components/ui/Button'
import { Avatar } from '@/components/ui/Avatar'
import {
  ArrowLeft, LogOut, Edit3, Check, Camera,
  Star, Shield, Settings,
} from 'lucide-react'
import { useRouter } from 'next/navigation'
import { cn } from '@/lib/utils'

const INTERESTS = [
  'Tecnología', 'Startups', 'Diseño', 'Arte', 'Música', 'Fotografía',
  'Senderismo', 'Café', 'Gastronomía', 'Idiomas', 'Yoga', 'Viajes',
  'IA / ML', 'Literatura', 'Cine', 'Gaming', 'Voluntariado', 'Naturaleza',
]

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

const GOALS: { value: UserGoal; emoji: string; label: string }[] = [
  { value: 'networking', emoji: '💼', label: 'Networking' },
  { value: 'friends', emoji: '🤝', label: 'Amigos' },
  { value: 'experiences', emoji: '🌟', label: 'Experiencias' },
  { value: 'romantic', emoji: '💫', label: 'Conexión' },
]

export default function ProfilePage() {
  const [profile, setProfile] = useState<Profile | null>(null)
  const [editing, setEditing] = useState(false)
  const [saving, setSaving] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [bio, setBio] = useState('')
  const [interests, setInterests] = useState<string[]>([])
  const [languages, setLanguages] = useState<string[]>([])
  const [goals, setGoals] = useState<UserGoal[]>([])
  const [error, setError] = useState('')
  const fileRef = useRef<HTMLInputElement>(null)
  const router = useRouter()

  useEffect(() => {
    const load = async () => {
      const supabase = createClient()
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) { router.push('/login'); return }
      const { data } = await supabase
        .from('profiles').select('*').eq('id', user.id).single()
      if (data) {
        setProfile(data as Profile)
        setBio(data.bio ?? '')
        setInterests(data.interests ?? [])
        setLanguages(data.languages ?? [])
        setGoals((data.goals as UserGoal[]) ?? [])
      }
    }
    load()
  }, [router])

  const handleSave = async () => {
    if (!profile) return
    setSaving(true)
    setError('')
    try {
      const supabase = createClient()
      const { error: err } = await supabase
        .from('profiles')
        .update({ bio, interests, languages, goals })
        .eq('id', profile.id)
      if (err) throw err
      setProfile(p => p ? { ...p, bio, interests, languages, goals } : null)
      setEditing(false)
    } catch (e: unknown) {
      setError('Error al guardar. Intenta de nuevo.')
    } finally {
      setSaving(false)
    }
  }

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file || !profile) return
    setUploading(true)
    try {
      const supabase = createClient()
      const ext = file.name.split('.').pop() ?? 'jpg'
      const path = `avatars/${profile.id}.${ext}`
      const { error: uploadErr } = await supabase.storage
        .from('avatars')
        .upload(path, file, { upsert: true, cacheControl: '3600' })
      if (uploadErr) throw uploadErr
      const { data } = supabase.storage.from('avatars').getPublicUrl(path)
      const url = `${data.publicUrl}?t=${Date.now()}`
      await supabase.from('profiles').update({ avatar_url: url }).eq('id', profile.id)
      setProfile(p => p ? { ...p, avatar_url: url } : null)
    } catch {
      setError('Error al subir la foto.')
    } finally {
      setUploading(false)
      e.target.value = ''
    }
  }

  const handleLogout = async () => {
    await createClient().auth.signOut()
    router.push('/login')
  }

  const toggle = <T,>(arr: T[], setArr: (v: T[]) => void, item: T) => {
    setArr(arr.includes(item) ? arr.filter(i => i !== item) : [...arr, item])
  }

  if (!profile) {
    return (
      <div className="flex items-center justify-center h-screen">
        <div className="w-8 h-8 border-2 border-teal-500 border-t-transparent rounded-full animate-spin" />
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-zinc-50">
      {/* Header */}
      <div className="bg-white border-b border-zinc-100 sticky top-0 z-10">
        <div className="flex items-center justify-between px-4 py-3">
          <button onClick={() => router.back()} className="p-2 rounded-xl hover:bg-zinc-100">
            <ArrowLeft className="w-5 h-5 text-zinc-600" />
          </button>
          <h1 className="text-base font-semibold">Mi perfil</h1>
          <button
            onClick={editing ? handleSave : () => setEditing(true)}
            disabled={saving}
            className="p-2 rounded-xl hover:bg-zinc-100 disabled:opacity-50"
          >
            {editing
              ? <Check className="w-5 h-5 text-teal-600" />
              : <Edit3 className="w-5 h-5 text-zinc-500" />
            }
          </button>
        </div>
      </div>

      <div className="p-4 space-y-4 max-w-md mx-auto pb-12">

        {/* Avatar + identity */}
        <div className="bg-white rounded-2xl p-5 flex flex-col items-center text-center">
          {/* Avatar with upload */}
          <div className="relative mb-3">
            <Avatar profile={profile} size="lg" showLocalBadge />
            {editing && (
              <button
                onClick={() => fileRef.current?.click()}
                disabled={uploading}
                className="absolute -bottom-1 -right-1 bg-teal-500 text-white rounded-full p-1.5 shadow-md hover:bg-teal-600 transition-colors"
              >
                {uploading
                  ? <div className="w-3 h-3 border border-white border-t-transparent rounded-full animate-spin" />
                  : <Camera className="w-3 h-3" />
                }
              </button>
            )}
            <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={handleAvatarUpload} />
          </div>

          <h2 className="text-xl font-bold text-zinc-900">{profile.display_name}</h2>
          {profile.username && (
            <p className="text-sm text-zinc-400 mt-0.5">@{profile.username}</p>
          )}

          {/* Badges */}
          <div className="flex items-center gap-2 mt-2 flex-wrap justify-center">
            <span className={cn(
              'text-xs font-medium px-2.5 py-1 rounded-full',
              profile.is_local ? 'bg-teal-100 text-teal-700' : 'bg-orange-100 text-orange-700'
            )}>
              {profile.is_local ? '🏠 Local de Medellín' : `✈️ ${profile.home_country ?? 'Visitante'}`}
            </span>
            {profile.verified && (
              <span className="flex items-center gap-1 text-xs font-medium px-2.5 py-1 rounded-full bg-blue-100 text-blue-700">
                <Shield className="w-3 h-3" /> Verificado
              </span>
            )}
            {profile.pro_until && new Date(profile.pro_until) > new Date() && (
              <span className="flex items-center gap-1 text-xs font-medium px-2.5 py-1 rounded-full bg-amber-100 text-amber-700">
                <Star className="w-3 h-3" /> Pro
              </span>
            )}
          </div>

          {/* Bio */}
          {editing ? (
            <textarea
              value={bio}
              onChange={e => setBio(e.target.value)}
              placeholder="Cuéntanos quién eres..."
              maxLength={200}
              rows={3}
              className="mt-3 w-full px-3 py-2 text-sm rounded-xl border border-zinc-200 focus:outline-none focus:ring-2 focus:ring-teal-500 resize-none text-center"
            />
          ) : (
            <p className="text-sm text-zinc-500 mt-2 leading-relaxed">
              {profile.bio || 'Sin bio todavía'}
            </p>
          )}
        </div>

        {/* Goals */}
        <div className="bg-white rounded-2xl p-4">
          <h3 className="text-sm font-semibold text-zinc-800 mb-3">¿Qué busco en Outloop?</h3>
          <div className="grid grid-cols-2 gap-2">
            {GOALS.map(({ value, emoji, label }) => {
              const active = goals.includes(value)
              return (
                <button
                  key={value}
                  onClick={() => editing && toggle(goals, setGoals, value)}
                  disabled={!editing}
                  className={cn(
                    'flex items-center gap-2 px-3 py-2.5 rounded-xl text-sm font-medium border-2 transition-all text-left',
                    active ? 'border-teal-500 bg-teal-50 text-teal-800' : 'border-zinc-100 bg-zinc-50 text-zinc-500',
                    editing && !active && 'hover:border-zinc-300',
                    !editing && !active && 'opacity-40'
                  )}
                >
                  <span>{emoji}</span>
                  <span>{label}</span>
                </button>
              )
            })}
          </div>
        </div>

        {/* Languages */}
        <div className="bg-white rounded-2xl p-4">
          <h3 className="text-sm font-semibold text-zinc-800 mb-3">Idiomas</h3>
          <div className="flex flex-wrap gap-2">
            {LANGUAGES.map(({ code, flag }) => {
              const active = languages.includes(code)
              return (
                <button
                  key={code}
                  onClick={() => editing && toggle(languages, setLanguages, code)}
                  disabled={!editing}
                  className={cn(
                    'flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-full font-medium transition-all border',
                    active ? 'bg-teal-600 text-white border-teal-600' : 'bg-zinc-100 text-zinc-500 border-transparent',
                    editing && !active && 'hover:border-zinc-300',
                    !editing && !active && 'opacity-30'
                  )}
                >
                  <span>{flag}</span>
                  {code}
                </button>
              )
            })}
          </div>
        </div>

        {/* Interests */}
        <div className="bg-white rounded-2xl p-4">
          <h3 className="text-sm font-semibold text-zinc-800 mb-3">Intereses</h3>
          <div className="flex flex-wrap gap-2">
            {INTERESTS.map(item => {
              const active = interests.includes(item)
              return (
                <button
                  key={item}
                  onClick={() => editing && toggle(interests, setInterests, item)}
                  disabled={!editing}
                  className={cn(
                    'text-xs px-3 py-1.5 rounded-full font-medium transition-all',
                    active ? 'bg-zinc-800 text-white' : 'bg-zinc-100 text-zinc-500',
                    editing && !active && 'hover:bg-zinc-200',
                    !editing && !active && 'opacity-30'
                  )}
                >
                  {item}
                </button>
              )
            })}
          </div>
          {editing && (
            <p className="text-xs text-zinc-400 mt-2 flex items-center gap-1">
              <Settings className="w-3 h-3" />
              Tus intereses mejoran el matching y los icebreakers de IA
            </p>
          )}
        </div>

        {error && <p className="text-xs text-red-500 text-center">{error}</p>}

        {editing ? (
          <div className="flex gap-3">
            <Button onClick={() => { setEditing(false); setError('') }} variant="secondary" size="lg" className="flex-1">
              Cancelar
            </Button>
            <Button onClick={handleSave} loading={saving} size="lg" className="flex-1">
              Guardar
            </Button>
          </div>
        ) : (
          <Button
            onClick={handleLogout}
            variant="ghost"
            size="md"
            className="w-full text-zinc-500 gap-2"
          >
            <LogOut className="w-4 h-4" />
            Cerrar sesión
          </Button>
        )}
      </div>
    </div>
  )
}
