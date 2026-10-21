'use client'

import { useEffect, useRef, useState, useCallback } from 'react'
import { createClient } from '@/lib/supabase/client'
import type { Profile, Story, UserGoal } from '@/types'
import { Button } from '@/components/ui/Button'
import { Avatar } from '@/components/ui/Avatar'
import {
  ArrowLeft, LogOut, Edit3, Check, Camera,
  Star, Shield, Settings, Plus, Sparkles,
  LifeBuoy, ShieldCheck, ChevronRight, Briefcase, Handshake, Compass, Heart, Home, Plane,
} from 'lucide-react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { cn } from '@/lib/utils'
import { ModulePreferences } from '@/components/profile/ModulePreferences'
import { BottomNav } from '@/components/ui/BottomNav'
import { FeatureBoundary } from '@/shared/components/FeatureBoundary'
import { QueryError } from '@/shared/components/QueryError'
import { MaintenanceNotice } from '@/shared/components/ModuleGate'
import { useFriendStories, usePostStory, uploadStoryMedia } from '@/lib/hooks/useStories'
import { useModules } from '@/lib/hooks/useModules'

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

const GOALS: { value: UserGoal; Icon: typeof Briefcase; label: string }[] = [
  { value: 'networking', Icon: Briefcase, label: 'Networking' },
  { value: 'friends', Icon: Handshake, label: 'Amigos' },
  { value: 'experiences', Icon: Compass, label: 'Experiencias' },
  { value: 'romantic', Icon: Heart, label: 'Conexión' },
]

export default function ProfilePage() {
  const { isEnabled, getModule } = useModules()
  const [profile, setProfile] = useState<Profile | null>(null)
  const [editing, setEditing] = useState(false)
  const [saving, setSaving] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [postingStory, setPostingStory] = useState(false)
  const [bio, setBio] = useState('')
  const [interests, setInterests] = useState<string[]>([])
  const [languages, setLanguages] = useState<string[]>([])
  const [goals, setGoals] = useState<UserGoal[]>([])
  const [error, setError] = useState('')
  const [profileError, setProfileError] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)
  const storyFileRef = useRef<HTMLInputElement>(null)
  const router = useRouter()

  const { data: storiesMap = new Map() } = useFriendStories(profile?.id)
  const myStories = profile ? (storiesMap.get(profile.id) ?? []) : []
  const postStory = usePostStory()

  const handlePostStory = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file || !profile) return
    setPostingStory(true)
    setError('')
    try {
      const { url, type } = await uploadStoryMedia(file, profile.id)
      await postStory.mutateAsync({ mediaUrl: url, mediaType: type })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al publicar la historia.')
    } finally {
      setPostingStory(false)
      e.target.value = ''
    }
  }

  const loadProfile = useCallback(async () => {
    const supabase = createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) { router.push('/login'); return }
    const { data, error: fetchError } = await supabase
      .from('profiles').select('*').eq('id', user.id).single()
    // Antes esto ignoraba `error` por completo: si la consulta fallaba
    // (red, RLS, lo que sea), `profile` se quedaba en null para
    // siempre y la pantalla mostraba un spinner infinito sin ninguna
    // salida. Ahora se distingue el error de "todavía cargando".
    if (fetchError || !data) {
      setProfileError(true)
      return
    }
    setProfileError(false)
    setProfile(data as Profile)
    setBio(data.bio ?? '')
    setInterests(data.interests ?? [])
    setLanguages(data.languages ?? [])
    setGoals((data.goals as UserGoal[]) ?? [])
  }, [router])

  useEffect(() => {
    // Patrón estándar de "fetch al montar": todos los setState de
    // loadProfile ocurren después de un await (nunca de forma síncrona
    // durante la ejecución del efecto) — el linter no logra rastrearlo
    // a través del useCallback y lo marca como si fuera síncrono. Ver
    // también useMFA.ts, que resuelve el mismo caso con react-query
    // cuando el estado no necesita mutarse localmente antes de guardar
    // (acá bio/interests/etc. sí se editan antes de guardar).
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadProfile()
  }, [loadProfile])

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
    } catch {
      setError('Error al guardar. Intenta de nuevo.')
    } finally {
      setSaving(false)
    }
  }

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file || !profile) return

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

  if (!isEnabled('users')) {
    return (
      <div className="flex flex-col h-screen aurora">
        <MaintenanceNotice reason={getModule('users')?.disabledReason ?? undefined} />
      </div>
    )
  }

  if (profileError) {
    return (
      <div className="flex flex-col h-screen aurora">
        <QueryError what="tu perfil" onRetry={loadProfile} />
      </div>
    )
  }

  if (!profile) {
    return (
      <div className="flex items-center justify-center h-screen">
        <div className="w-8 h-8 border-2 border-accent-400 border-t-transparent rounded-full animate-spin" />
      </div>
    )
  }

  return (
    <div className="min-h-screen aurora">
      {/* Header flotante — buscar (izq) + mini avatar con anillo (der), sin barra sólida */}
      <div className="flex items-center justify-between px-4 pt-4 pb-1">
        <button onClick={() => router.back()} aria-label="Volver" className="w-11 h-11 rounded-full glass flex items-center justify-center">
          <ArrowLeft className="w-4 h-4 text-mist-500" />
        </button>
        <button
          onClick={editing ? handleSave : () => setEditing(true)}
          disabled={saving}
          aria-label={editing ? 'Guardar' : 'Editar perfil'}
          className="w-11 h-11 rounded-full p-[2px] disabled:opacity-50"
          style={{ background: 'conic-gradient(var(--color-glow-end), var(--color-glow-start), var(--color-glow-end))' }}
        >
          <span className="w-full h-full rounded-full bg-ink-900 flex items-center justify-center">
            {editing
              ? <Check className="w-4 h-4 text-cyan-400" />
              : <Edit3 className="w-4 h-4 text-mist-300" />
            }
          </span>
        </button>
      </div>

      <div className="px-4 pt-2">
        <h1 className="font-display text-3xl font-bold text-mist-050 tracking-tight">Tu perfil</h1>
      </div>

      {/* Grilla asimétrica — misma composición que el mockup: tile grande + 2x2 */}
      <div className="px-3 pt-3 grid grid-cols-[1.4fr_1fr] grid-rows-[120px_70px_70px] gap-1.5">
        <input ref={storyFileRef} type="file" accept="image/*,video/*" className="hidden" onChange={handlePostStory} />
        <button
          onClick={() => storyFileRef.current?.click()}
          disabled={postingStory}
          className="row-span-2 rounded-2xl glass relative overflow-hidden text-left disabled:opacity-60"
        >
          {myStories[0] ? (
            <img src={myStories[0].media_url} alt="" className="absolute inset-0 w-full h-full object-cover" />
          ) : null}
          <div className="absolute inset-0 bg-gradient-to-t from-ink-950/90 via-transparent to-transparent" />
          <div className="absolute bottom-2.5 left-2.5 right-2.5 flex items-center justify-between">
            <span className="text-[13px] font-medium text-mist-050">
              {postingStory ? 'Subiendo…' : myStories.length ? 'Tus historias' : 'Publica algo'}
            </span>
            <span className="w-6 h-6 rounded-full bg-accent-500 flex items-center justify-center flex-shrink-0">
              <Plus className="w-3.5 h-3.5 text-ink-950" />
            </span>
          </div>
        </button>

        {myStories.slice(1, 4).map((s: Story) => (
          <div key={s.id} className="rounded-2xl glass relative overflow-hidden">
            <img src={s.media_url} alt="" className="absolute inset-0 w-full h-full object-cover" />
            <div className="absolute inset-0 bg-gradient-to-t from-ink-950/80 via-transparent to-transparent" />
            {s.caption && (
              <span className="absolute bottom-2 left-2 text-[10px] text-mist-300 line-clamp-1">{s.caption}</span>
            )}
          </div>
        ))}
        {Array.from({ length: Math.max(0, 3 - myStories.slice(1, 4).length) }).map((_, i) => (
          <div key={`empty-${i}`} className="rounded-2xl bg-ink-900/60 border border-dashed border-ink-800 flex items-center justify-center">
            <Sparkles className="w-4 h-4 text-mist-500/50" />
          </div>
        ))}
      </div>

      <div className="p-4 space-y-4 max-w-md mx-auto pb-28">

        {/* Tarjeta de identidad compacta */}
        <div className="glass rounded-2xl p-3 flex items-center gap-3">
          <div className="relative flex-shrink-0">
            <Avatar profile={profile} size="md" showLocalBadge />
            {editing && (
              <button
                onClick={() => fileRef.current?.click()}
                disabled={uploading}
                className="absolute -bottom-1 -right-1 bg-accent-500 text-ink-950 rounded-full p-1 shadow-md hover:bg-accent-400 transition-colors"
              >
                {uploading
                  ? <div className="w-2.5 h-2.5 border border-white border-t-transparent rounded-full animate-spin" />
                  : <Camera className="w-2.5 h-2.5" />
                }
              </button>
            )}
            <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={handleAvatarUpload} />
          </div>

          <div className="flex-1 min-w-0">
            <h2 className="font-display text-lg font-semibold text-mist-050 truncate">{profile.display_name}</h2>
            {profile.username && <p className="text-xs text-mist-500">@{profile.username}</p>}
          </div>

          <span className={cn(
            'text-[10px] font-medium px-2.5 py-1 rounded-full flex-shrink-0',
            profile.is_local ? 'bg-accent-500/15 text-accent-400' : 'bg-ember-500/15 text-ember-500'
          )}>
            {profile.is_local
              ? <span className="inline-flex items-center gap-1"><Home className="w-3 h-3" />Local</span>
              : <span className="inline-flex items-center gap-1"><Plane className="w-3 h-3" />{profile.home_country ?? 'Visitante'}</span>}
          </span>
        </div>

        {/* Badges secundarios + bio */}
        {(profile.verified || (profile.pro_until && new Date(profile.pro_until) > new Date())) && (
          <div className="flex items-center gap-2 flex-wrap">
            {profile.verified && (
              <span className="flex items-center gap-1 text-xs font-medium px-2.5 py-1 rounded-full bg-blue-400/15 text-blue-400">
                <Shield className="w-3 h-3" /> Verificado
              </span>
            )}
            {profile.pro_until && new Date(profile.pro_until) > new Date() && (
              <span className="flex items-center gap-1 text-xs font-medium px-2.5 py-1 rounded-full bg-amber-400/15 text-amber-400">
                <Star className="w-3 h-3" /> Pro
              </span>
            )}
          </div>
        )}

        {editing ? (
          <textarea
            value={bio}
            onChange={e => setBio(e.target.value)}
            placeholder="Cuéntanos quién eres..."
            maxLength={200}
            rows={3}
            className="w-full px-3 py-2 text-sm rounded-xl border border-ink-700 bg-ink-800 text-mist-050 placeholder:text-mist-500 focus:outline-none focus:ring-2 focus:ring-accent-500 resize-none"
          />
        ) : profile.bio ? (
          <p className="text-sm text-mist-500 leading-relaxed">{profile.bio}</p>
        ) : null}

        {/* Goals */}
        <div className="glass rounded-3xl p-4">
          <h3 className="font-display text-base font-semibold text-mist-050 mb-3">¿Qué busco en Outloop?</h3>
          <div className="grid grid-cols-2 gap-2">
            {GOALS.map(({ value, Icon, label }) => {
              const active = goals.includes(value)
              return (
                <button
                  key={value}
                  onClick={() => editing && toggle(goals, setGoals, value)}
                  disabled={!editing}
                  className={cn(
                    'flex items-center gap-2 px-3 min-h-[48px] rounded-2xl text-sm font-semibold border transition-all text-left',
                    active ? 'border-accent-400/70 bg-accent-500/15 text-mist-050' : 'border-white/10 bg-ink-950/50 text-mist-500',
                    editing && !active && 'hover:border-mist-500',
                    !editing && !active && 'opacity-40'
                  )}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{label}</span>
                </button>
              )
            })}
          </div>
        </div>

        {/* Languages */}
        <div className="glass rounded-3xl p-4">
          <h3 className="font-display text-base font-semibold text-mist-050 mb-3">Idiomas</h3>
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
                    active ? 'bg-grad text-ink-950 border-brand-500' : 'bg-ink-800 text-mist-500 border-transparent',
                    editing && !active && 'hover:border-mist-500',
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
        <div className="glass rounded-3xl p-4">
          <h3 className="font-display text-base font-semibold text-mist-050 mb-3">Intereses</h3>
          <div className="flex flex-wrap gap-2">
            {INTERESTS.map(item => {
              const active = interests.includes(item)
              return (
                <button
                  key={item}
                  onClick={() => editing && toggle(interests, setInterests, item)}
                  disabled={!editing}
                  className={cn(
                    'text-xs px-3.5 min-h-[36px] rounded-full font-semibold transition-all',
                    active ? 'bg-grad text-ink-950' : 'bg-ink-800 text-mist-500',
                    editing && !active && 'hover:bg-ink-700',
                    !editing && !active && 'opacity-30'
                  )}
                >
                  {item}
                </button>
              )
            })}
          </div>
          {editing && (
            <p className="text-xs text-mist-500 mt-2 flex items-center gap-1">
              <Settings className="w-3 h-3" />
              Tus intereses mejoran el matching y los icebreakers de IA
            </p>
          )}
        </div>

        {error && <p className="text-xs text-live-500 text-center">{error}</p>}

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
          <>
            <ModulePreferences />

            <div className="glass rounded-3xl overflow-hidden divide-y divide-white/10">
              <Link href="/security" className="flex items-center justify-between px-4 py-3.5 hover:bg-white/5 transition-colors min-h-[48px]">
                <span className="flex items-center gap-2.5 text-sm font-medium text-mist-050">
                  <ShieldCheck className="w-4 h-4 text-mist-500" /> Verificación en dos pasos
                </span>
                <ChevronRight className="w-4 h-4 text-mist-500" />
              </Link>
              {isEnabled('support') && (
                <Link href="/support" className="flex items-center justify-between px-4 py-3.5 hover:bg-white/5 transition-colors min-h-[48px]">
                  <span className="flex items-center gap-2.5 text-sm font-medium text-mist-050">
                    <LifeBuoy className="w-4 h-4 text-mist-500" /> Soporte y sugerencias
                  </span>
                  <ChevronRight className="w-4 h-4 text-mist-500" />
                </Link>
              )}
              <Link href="/privacy" className="flex items-center justify-between px-4 py-3.5 hover:bg-white/5 transition-colors min-h-[48px]">
                <span className="flex items-center gap-2.5 text-sm font-medium text-mist-050">
                  <Shield className="w-4 h-4 text-mist-500" /> Privacidad y datos
                </span>
                <ChevronRight className="w-4 h-4 text-mist-500" />
              </Link>
            </div>

            <Button
              onClick={handleLogout}
              variant="ghost"
              size="md"
              className="w-full text-mist-500 gap-2"
            >
              <LogOut className="w-4 h-4" />
              Cerrar sesión
            </Button>
          </>
        )}
      </div>

      <FeatureBoundary name="bottom-nav">
        <BottomNav />
      </FeatureBoundary>
    </div>
  )
}
