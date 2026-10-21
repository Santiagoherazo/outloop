'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { ArrowLeft, Plus, Users, Sparkles, Clock, X } from 'lucide-react'
import { useCurrentUser } from '@/lib/hooks/useAuth'
import { useModules } from '@/lib/hooks/useModules'
import { useCategories } from '@/lib/hooks/useCategories'
import {
  useCommunities, useMyCommunities, useProposeCommunity, useJoinCommunity, useLeaveCommunity,
  Community,
} from '@/lib/hooks/useCommunities'
import { useCityStore } from '@/lib/stores'
import { Button } from '@/components/ui/Button'
import { BottomNav } from '@/components/ui/BottomNav'
import { FeatureBoundary } from '@/shared/components/FeatureBoundary'
import { cn } from '@/lib/utils'

type Tab = 'discover' | 'mine'

export default function CommunitiesPage() {
  const router = useRouter()
  const { userId } = useCurrentUser()
  const { isEnabled, isLoading: modulesLoading } = useModules()
  const activeCityKey = useCityStore((s) => s.activeCityKey)
  const [tab, setTab] = useState<Tab>('discover')
  const [showForm, setShowForm] = useState(false)

  const { data: communities = [], isLoading } = useCommunities(userId ?? undefined, activeCityKey ?? undefined)
  const { data: mine = [] } = useMyCommunities(userId ?? undefined)
  const joinCommunity = useJoinCommunity()
  const leaveCommunity = useLeaveCommunity()

  if (!modulesLoading && !isEnabled('communities')) {
    return (
      <div className="flex flex-col items-center justify-center h-screen aurora px-6 text-center gap-3">
        <Sparkles className="w-8 h-8 text-mist-500" />
        <p className="text-sm text-mist-500">Las comunidades no están disponibles por ahora.</p>
        <Button variant="secondary" onClick={() => router.push('/home')}>Volver</Button>
      </div>
    )
  }

  const list = tab === 'discover' ? communities : mine

  return (
    <div className="min-h-screen aurora pb-28">
      <div className="sticky top-0 z-10 glass-strong border-b border-white/10 px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-3">
        <div className="flex items-center justify-between mb-3">
          <button onClick={() => router.push('/home')} className="p-1.5 -ml-1.5 rounded-xl hover:bg-ink-800 transition-colors">
            <ArrowLeft className="w-5 h-5 text-mist-300" />
          </button>
          <h1 className="text-base font-semibold text-mist-050">Comunidades</h1>
          <button onClick={() => setShowForm(true)} className="p-1.5 -mr-1.5 rounded-xl hover:bg-ink-800 transition-colors">
            <Plus className="w-5 h-5 text-accent-500" />
          </button>
        </div>
        <div className="flex gap-2">
          {([
            { key: 'discover' as const, label: 'Descubrir' },
            { key: 'mine' as const, label: 'Las mías' },
          ]).map(({ key, label }) => (
            <button
              key={key}
              onClick={() => setTab(key)}
              className={cn(
                'px-3.5 py-1.5 rounded-full text-xs font-semibold transition-colors',
                tab === key ? 'bg-grad text-ink-950' : 'glass text-mist-500'
              )}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="p-4 space-y-3">
        {isLoading ? (
          <div className="flex justify-center py-16">
            <div className="w-6 h-6 border-2 border-accent-500 border-t-transparent rounded-full animate-spin" />
          </div>
        ) : !list.length ? (
          <div className="text-center py-16 px-6">
            <div className="w-14 h-14 mx-auto mb-3 rounded-full glass flex items-center justify-center text-accent-400"><Sparkles className="w-6 h-6" /></div>
            <p className="text-sm text-mist-500">
              {tab === 'discover'
                ? 'Todavía no hay comunidades activas en tu ciudad. ¡Propón la primera!'
                : 'No perteneces ni propusiste ninguna comunidad todavía.'}
            </p>
          </div>
        ) : (
          list.map((c) => (
            <CommunityCard
              key={c.id}
              community={c}
              userId={userId}
              onJoin={() => userId && joinCommunity.mutate({ communityId: c.id, userId })}
              onLeave={() => userId && leaveCommunity.mutate({ communityId: c.id, userId })}
            />
          ))
        )}
      </div>

      {showForm && userId && (
        <ProposeCommunityModal userId={userId} city={activeCityKey} onClose={() => setShowForm(false)} />
      )}

      <FeatureBoundary name="bottom-nav">
        <BottomNav />
      </FeatureBoundary>
    </div>
  )
}

function CommunityCard({
  community, userId, onJoin, onLeave,
}: {
  community: Community
  userId: string | null
  onJoin: () => void
  onLeave: () => void
}) {
  const isOwner = community.creator_id === userId

  return (
    <div className="glass rounded-2xl p-4">
      <div className="flex items-start gap-3">
        <div className="w-11 h-11 rounded-2xl bg-brand-500/15 flex items-center justify-center text-xl flex-shrink-0">
          {community.emoji}
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-sm font-semibold text-mist-050">{community.name}</p>
          {community.description && (
            <p className="text-xs text-mist-500 mt-0.5 line-clamp-2">{community.description}</p>
          )}
          <div className="flex items-center gap-3 mt-2">
            {community.status === 'pending' && (
              <span className="flex items-center gap-1 text-[11px] font-medium text-amber-400">
                <Clock className="w-3 h-3" /> Pendiente de aprobación
              </span>
            )}
            {community.status === 'rejected' && (
              <span className="text-[11px] font-medium text-live-500">
                No aprobada{community.rejection_reason ? `: ${community.rejection_reason}` : ''}
              </span>
            )}
            {community.status === 'approved' && (
              <span className="flex items-center gap-1 text-[11px] text-mist-500">
                <Users className="w-3 h-3" />
                {community.member_count}{community.capacity ? ` / ${community.capacity}` : ''} miembros
              </span>
            )}
          </div>
        </div>
      </div>

      {community.status === 'approved' && !isOwner && (
        <div className="mt-3">
          {community.is_member ? (
            <Button variant="secondary" size="sm" fullWidth onClick={onLeave}>Salir del grupo</Button>
          ) : (
            <Button
              size="sm"
              fullWidth
              onClick={onJoin}
              disabled={!!community.capacity && community.member_count >= community.capacity}
            >
              {community.capacity && community.member_count >= community.capacity ? 'Cupo lleno' : 'Unirme'}
            </Button>
          )}
        </div>
      )}
    </div>
  )
}

function ProposeCommunityModal({
  userId, city, onClose,
}: {
  userId: string
  city: string | null
  onClose: () => void
}) {
  const { categories } = useCategories('pin')
  const proposeCommunity = useProposeCommunity()
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [emoji, setEmoji] = useState('✨')
  const [categoryKey, setCategoryKey] = useState<string | null>(null)
  const [capacity, setCapacity] = useState('')
  const [error, setError] = useState('')

  const submit = async () => {
    setError('')
    if (name.trim().length < 3) {
      setError('Dale un nombre un poco más descriptivo (mínimo 3 caracteres).')
      return
    }
    try {
      await proposeCommunity.mutateAsync({
        name: name.trim(),
        description: description.trim() || undefined,
        emoji,
        categoryKey,
        capacity: capacity ? Number(capacity) : null,
        city,
        creatorId: userId,
      })
      onClose()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Error al proponer la comunidad. Intenta de nuevo.')
    }
  }

  return (
    <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-end sm:items-center justify-center p-4">
      <div className="glass-strong rounded-3xl w-full max-w-md max-h-[90vh] overflow-y-auto animate-slide-up">
        <div className="flex items-center justify-between p-5 border-b border-white/10 sticky top-0 bg-ink-900 rounded-t-3xl z-10">
          <div>
            <h2 className="text-lg font-semibold text-mist-050">Proponer comunidad</h2>
            <p className="text-xs text-mist-500 mt-0.5">Un admin la revisa antes de publicarla</p>
          </div>
          <button onClick={onClose} aria-label="Cerrar" className="p-1.5 rounded-xl hover:bg-ink-800 transition-colors">
            <X className="w-5 h-5 text-mist-500" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div>
            <label className="block text-sm font-medium text-mist-300 mb-1.5">Nombre</label>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Club de lectura los jueves"
              maxLength={60}
              className="w-full text-sm rounded-xl border border-white/15 p-2.5 bg-ink-950/60 text-mist-050 placeholder:text-mist-500 focus:outline-none focus:ring-2 focus:ring-brand-500"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-mist-300 mb-1.5">Descripción (opcional)</label>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={3}
              maxLength={280}
              placeholder="De qué se trata, con qué frecuencia se reúnen, qué esperar…"
              className="w-full text-sm rounded-xl border border-white/15 p-2.5 bg-ink-950/60 text-mist-050 placeholder:text-mist-500 focus:outline-none focus:ring-2 focus:ring-brand-500"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium text-mist-300 mb-1.5">Emoji</label>
              <input
                value={emoji}
                onChange={(e) => setEmoji(e.target.value)}
                maxLength={4}
                className="w-full text-sm rounded-xl border border-white/15 p-2.5 bg-ink-950/60 text-mist-050 focus:outline-none focus:ring-2 focus:ring-brand-500"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-mist-300 mb-1.5">Cupo (opcional)</label>
              <input
                type="number"
                min={2}
                value={capacity}
                onChange={(e) => setCapacity(e.target.value)}
                placeholder="Sin límite"
                className="w-full text-sm rounded-xl border border-white/15 p-2.5 bg-ink-950/60 text-mist-050 placeholder:text-mist-500 focus:outline-none focus:ring-2 focus:ring-brand-500"
              />
            </div>
          </div>

          {!!categories.length && (
            <div>
              <label className="block text-sm font-medium text-mist-300 mb-1.5">Se parece a… (opcional)</label>
              <div className="flex gap-2 flex-wrap">
                {categories.map((c) => (
                  <button
                    key={c.key}
                    type="button"
                    onClick={() => setCategoryKey(categoryKey === c.key ? null : c.key)}
                    className={cn(
                      'flex items-center gap-1 rounded-full text-xs font-medium px-3 py-1.5 border transition-colors',
                      categoryKey === c.key
                        ? 'border-transparent bg-mist-050 text-ink-950'
                        : 'border-ink-700 text-mist-300 hover:border-mist-500'
                    )}
                  >
                    <span>{c.emoji}</span> {c.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {error && <p className="text-xs text-live-500">{error}</p>}

          <Button onClick={submit} loading={proposeCommunity.isPending} fullWidth>
            Enviar propuesta
          </Button>
        </div>
      </div>
    </div>
  )
}
