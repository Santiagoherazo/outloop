'use client'

import { use, useState } from 'react'
import { usePin, useJoinPin, useLeavePin, useIsMember, useFeaturePin } from '@/lib/hooks/usePins'
import { useCurrentUser } from '@/lib/hooks/useAuth'
import { useModules } from '@/lib/hooks/useModules'
import { GroupChat } from '@/components/chat/GroupChat'
import { ModuleGate } from '@/shared/components/ModuleGate'
import { QueryError } from '@/shared/components/QueryError'
import { Avatar } from '@/components/ui/Avatar'
import { CategoryBadge } from '@/components/ui/CategoryBadge'
import { Countdown } from '@/components/ui/Countdown'
import { LiveBadge } from '@/components/ui/LiveBadge'
import { Button } from '@/components/ui/Button'
import { InviteFriendsModal } from '@/components/friends/InviteFriendsModal'
import { SafetyCheckinModal } from '@/components/pin/SafetyCheckinModal'
import { LiabilityConsent } from '@/components/pin/LiabilityConsent'
import { ReportModal } from '@/components/moderation/ReportModal'
import { ArrowLeft, MapPin, Users, Sparkles, UserPlus, Star, Flag, ShieldCheck, Lock, Home, Plane, Crown, Radio } from 'lucide-react'
import { CategoryIcon } from '@/components/ui/CategoryIcon'
import { useRouter } from 'next/navigation'
import { useCategories } from '@/lib/hooks/useCategories'
import { cn } from '@/lib/utils'

interface PageProps { params: Promise<{ id: string }> }

type Tab = 'members' | 'chat'

export default function PinPage({ params }: PageProps) {
  const { id } = use(params)
  const router = useRouter()
  const { userId, profile } = useCurrentUser()
  const [generatingIce, setGeneratingIce] = useState(false)
  const [iceError, setIceError] = useState('')
  const [joinError, setJoinError] = useState('')
  const [featureError, setFeatureError] = useState('')
  const [showInvite, setShowInvite] = useState(false)
  const [showSafetyCheckin, setShowSafetyCheckin] = useState(false)
  const [joinConsented, setJoinConsented] = useState(false)
  const [tab, setTab] = useState<Tab>('members')
  const [reportingMember, setReportingMember] = useState<{ id: string; name: string } | null>(null)

  const { data: pin, isLoading, isError, refetch } = usePin(id)
  const joinPin = useJoinPin()
  const leavePin = useLeavePin()
  const featurePin = useFeaturePin()
  const { data: isMember } = useIsMember(id, userId ?? undefined)
  const { getMeta } = useCategories('pin')
  const { isEnabled } = useModules()

  const handleJoin = async () => {
    setJoinError('')
    if (!joinConsented) {
      setJoinError('Marca que aceptas que el plan es bajo tu responsabilidad')
      return
    }
    try {
      await joinPin.mutateAsync({ pinId: id, consented: joinConsented })
      setTab('chat')
    } catch (e) {
      setJoinError(e instanceof Error ? e.message : 'Error al unirte')
    }
  }

  const handleIcebreaker = async () => {
    setGeneratingIce(true)
    setIceError('')
    try {
      const res = await fetch('/api/icebreaker', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pinId: id }),
      })
      const data = await res.json()
      if (!res.ok) setIceError(data.error ?? 'Error generando icebreaker')
    } catch {
      setIceError('Error de conexión')
    } finally {
      setGeneratingIce(false)
    }
  }

  const handleFeature = async () => {
    setFeatureError('')
    try {
      await featurePin.mutateAsync(id)
    } catch (e) {
      setFeatureError(e instanceof Error ? e.message : 'Error al destacar el outloop')
    }
  }

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-screen aurora">
        <div className="w-8 h-8 border-2 border-accent-400 border-t-transparent rounded-full animate-spin" />
      </div>
    )
  }

  if (isError) {
    return (
      <div className="flex flex-col h-screen aurora">
        <QueryError what="este outloop" onRetry={refetch} />
      </div>
    )
  }

  if (!pin) {
    return (
      <div className="flex flex-col items-center justify-center h-screen aurora px-6 text-center gap-3">
        <p className="text-sm text-mist-500">Este outloop ya no está disponible.</p>
        <Button variant="secondary" onClick={() => router.back()}>Volver</Button>
      </div>
    )
  }

  const meta = getMeta(pin.category)
  const activeMembers = pin.members?.filter(m => m.status === 'active') ?? []
  const memberCount = activeMembers.length
  const spotsLeft = pin.max_members - memberCount
  const isCreator = pin.creator_id === userId
  const memberIds = activeMembers.map(m => m.user_id)
  const isVip = !!profile?.pro_until && new Date(profile.pro_until) > new Date()
  const isFeatured = !!pin.featured_until && new Date(pin.featured_until) > new Date()

  return (
    <div className="flex flex-col h-screen aurora overflow-y-auto">

      {/* Hero — sustituye la foto del mockup con un degradado de categoría */}
      <div
        style={{ '--hc': meta.color } as React.CSSProperties}
        className="hero-surface relative flex-shrink-0 min-h-72 px-4 pt-4 pb-6 overflow-hidden"
      >
        <span className="absolute -right-6 top-8 text-[140px] leading-none opacity-10 select-none pointer-events-none" aria-hidden>
          <CategoryIcon category={pin.category} emoji={meta.emoji} className="w-36 h-36" />
        </span>

        <div className="flex items-start justify-between">
          <button onClick={() => router.back()} aria-label="Volver" className="w-11 h-11 rounded-full glass-strong flex items-center justify-center">
            <ArrowLeft className="w-4.5 h-4.5 text-mist-050" />
          </button>

          {/* Columna de stats — como Posts/Users/Followers/Following del mockup */}
          <div className="text-right space-y-2.5">
            <div>
              <p className="font-display text-xl font-bold text-mist-050 leading-none num">{memberCount}</p>
              <p className="text-[11px] text-mist-300 mt-0.5">Miembros</p>
            </div>
            <div>
              <p className="font-display text-xl font-bold text-mist-050 leading-none num">{spotsLeft > 0 ? spotsLeft : 0}</p>
              <p className="text-[11px] text-mist-300 mt-0.5">Cupos libres</p>
            </div>
            <div>
              <p className="font-display text-xl font-bold text-mist-050 leading-none num">{pin.max_members}</p>
              <p className="text-[11px] text-mist-300 mt-0.5">Capacidad</p>
            </div>
          </div>
        </div>

        <div className="relative mt-8 max-w-[85%]">
          <div className="flex items-center gap-2 mb-2">
            <CategoryBadge category={pin.category} size="sm" />
            <Countdown expiresAt={pin.expires_at} />
            {pin.status === 'active' && <LiveBadge />}
          </div>
          <h1 className="font-display text-[30px] font-bold text-mist-050 leading-[1.1] tracking-tight">{pin.title}</h1>
          {pin.description && (
            <p className="text-sm text-mist-300 mt-2 line-clamp-2">{pin.description}</p>
          )}
        </div>
      </div>

      {/* CTAs — Join amarillo / Invitar cian, como el mockup */}
      <div className="flex-shrink-0 px-4 -mt-2 pb-3">
        {!isMember && spotsLeft > 0 && userId && (
          <div className="mb-3">
            <LiabilityConsent checked={joinConsented} onChange={setJoinConsented} />
          </div>
        )}
        <div className="flex items-center gap-3">
          {!isMember && spotsLeft > 0 && userId && (
            <Button onClick={handleJoin} loading={joinPin.isPending} disabled={!joinConsented} variant="primary" size="lg" className="flex-1">
              Unirme al outloop
            </Button>
          )}
          {isMember && (
            <Button onClick={() => setShowInvite(true)} variant="primary" size="lg" className="flex-1 gap-1.5">
              <UserPlus className="w-4 h-4" /> Invitar
            </Button>
          )}
          {isMember && pin.status === 'active' && (
            <Button onClick={() => router.push(`/pin/${id}/live`)} variant="ember" size="lg" className="flex-1 gap-1.5">
              <Radio className="w-4 h-4" /> En vivo
            </Button>
          )}
          {isMember && userId && (
            <Button onClick={() => setShowSafetyCheckin(true)} variant="secondary" size="lg" className="flex-1 gap-1.5">
              <ShieldCheck className="w-4 h-4" /> Avisar a un amigo
            </Button>
          )}
          {isMember && !isCreator && (
            <Button onClick={() => leavePin.mutate(id)} loading={leavePin.isPending} variant="secondary" size="lg" className="flex-1">
              Salir
            </Button>
          )}
          {isMember && memberCount >= 3 && isEnabled('icebreaker_ai') && (
            <Button onClick={handleIcebreaker} loading={generatingIce} variant="cyan" size="lg" className="flex-1 gap-1.5">
              <Sparkles className="w-4 h-4" /> Icebreaker IA
            </Button>
          )}
          {spotsLeft === 0 && !isMember && (
            <p className="text-sm text-mist-500 py-2 flex-1 text-center">El outloop está lleno</p>
          )}
          {isCreator && isVip && !isFeatured && (
            <Button onClick={handleFeature} loading={featurePin.isPending} variant="secondary" size="lg" className="flex-1 gap-1.5">
              <Star className="w-4 h-4" /> Destacar
            </Button>
          )}
        </div>
        {joinError && <p className="text-xs text-live-500 mt-2">{joinError}</p>}
        {iceError && <p className="text-xs text-live-500 mt-2">{iceError}</p>}
        {featureError && <p className="text-xs text-live-500 mt-2">{featureError}</p>}
        {pin.venue_name && (
          <div className="flex items-center gap-1.5 text-xs text-mist-500 mt-3">
            <MapPin className="w-3.5 h-3.5" />
            <span className="truncate">{pin.venue_name}</span>
          </div>
        )}
      </div>

      {/* Panel inferior — mismo patrón de tabs "Active Users / Event Post / Map" del mockup */}
      <div className="flex-1 flex flex-col min-h-0 glass-strong rounded-t-[32px]">
        <div className="flex-shrink-0 flex justify-center pt-3">
          <div className="w-10 h-1 rounded-full bg-white/20" />
        </div>

        <div className="flex-shrink-0 px-4 pt-3 pb-2 flex justify-center">
          <div className="inline-flex items-center gap-1 bg-ink-950/50 rounded-full p-1">
            <button
              onClick={() => setTab('members')}
              className={cn('flex items-center gap-1.5 text-xs font-semibold rounded-full px-4 min-h-[40px] transition-colors',
                tab === 'members' ? 'bg-grad text-ink-950' : 'text-mist-500')}
            >
              <Users className="w-3.5 h-3.5" /> Miembros ({memberCount})
            </button>
            <button
              onClick={() => setTab('chat')}
              className={cn('text-xs font-semibold rounded-full px-4 min-h-[40px] transition-colors',
                tab === 'chat' ? 'bg-grad text-ink-950' : 'text-mist-500')}
            >
              Chat
            </button>
          </div>
        </div>

        {tab === 'members' && (
          <div className="flex-1 overflow-y-auto px-4 pb-24 space-y-2">
            {activeMembers.length === 0 && (
              <p className="text-sm text-mist-500 text-center py-8">Todavía nadie se ha unido — ¡sé el primero!</p>
            )}
            {activeMembers.map(m => {
              const memberProfile = m.profile
              if (!memberProfile) return null
              return (
              <div key={m.user_id} className="flex items-center gap-3 glass rounded-2xl p-3">
                <button onClick={() => router.push(`/profile/${m.user_id}`)}>
                  <Avatar profile={memberProfile} size="md" showLocalBadge />
                </button>
                <div className="flex-1 min-w-0">
                  <button
                    onClick={() => router.push(`/profile/${m.user_id}`)}
                    className="font-display text-base font-semibold text-mist-050 hover:text-accent-400 block text-left truncate min-h-[24px]"
                  >
                    {memberProfile.display_name}
                  </button>
                  <p className="text-xs text-mist-500 mt-0.5">
                    {m.user_id === pin.creator_id
                      ? <span className="inline-flex items-center gap-1 text-ember-500"><Crown className="w-3 h-3" />Creador</span>
                      : memberProfile.is_local
                        ? <span className="inline-flex items-center gap-1"><Home className="w-3 h-3" />Local</span>
                        : <span className="inline-flex items-center gap-1"><Plane className="w-3 h-3" />Visitante</span>}
                  </p>
                </div>
                {m.user_id !== userId && (
                  <div className="flex items-center gap-1.5">
                    <Button
                      onClick={() => router.push(`/friends/chat/${m.user_id}`)}
                      variant="secondary" size="sm"
                    >
                      Mensaje
                    </Button>
                    <button
                      onClick={() => setReportingMember({ id: m.user_id, name: memberProfile.display_name })}
                      title={`Reportar a ${memberProfile.display_name}`}
                      aria-label={`Reportar a ${memberProfile.display_name}`}
                      className="w-11 h-11 flex items-center justify-center rounded-xl hover:bg-white/10"
                    >
                      <Flag className="w-3.5 h-3.5 text-mist-500 hover:text-live-500" />
                    </button>
                  </div>
                )}
              </div>
              )
            })}
          </div>
        )}

        {tab === 'chat' && (
          isMember && userId ? (
            <div className="flex-1 overflow-hidden">
              <ModuleGate moduleKey="chats" alwaysShowNotice>
                <GroupChat pinId={id} currentUserId={userId} />
              </ModuleGate>
            </div>
          ) : (
            <div className="flex-1 flex items-center justify-center text-center p-8">
              <div>
                <div className="w-14 h-14 mx-auto mb-3 rounded-full glass flex items-center justify-center text-accent-400"><Lock className="w-6 h-6" /></div>
                <p className="text-sm font-medium text-mist-300">Únete para ver el chat</p>
              </div>
            </div>
          )
        )}
      </div>

      {showInvite && (
        <InviteFriendsModal
          pinId={id}
          pinTitle={pin.title}
          currentMembers={memberIds}
          onClose={() => setShowInvite(false)}
        />
      )}

      {showSafetyCheckin && userId && (
        <SafetyCheckinModal
          pinId={id}
          pinTitle={pin.title}
          myUserId={userId}
          onClose={() => setShowSafetyCheckin(false)}
        />
      )}

      {reportingMember && (
        <ReportModal
          targetId={reportingMember.id}
          targetName={reportingMember.name}
          pinId={id}
          onClose={() => setReportingMember(null)}
        />
      )}
    </div>
  )
}
