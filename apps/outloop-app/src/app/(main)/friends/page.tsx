'use client'

import { useState } from 'react'
import type { Story } from '@/types'
import { useCategories } from '@/lib/hooks/useCategories'
import { useCurrentUser } from '@/lib/hooks/useAuth'
import {
  useFriends, useFriendRequests,
  useAcceptFriendRequest, useRemoveFriend,
  usePinInvites, useRespondPinInvite,
} from '@/lib/hooks/useFriends'
import { useConversations } from '@/lib/hooks/useDirectMessages'
import { useFriendStories } from '@/lib/hooks/useStories'
import { Avatar } from '@/components/ui/Avatar'
import { Button } from '@/components/ui/Button'
import { CategoryBadge } from '@/components/ui/CategoryBadge'
import { Countdown } from '@/components/ui/Countdown'
import { StoriesBar } from '@/components/friends/Stories'
import { ArrowLeft, UserCheck, UserX, MapPin, MessageCircle, Navigation, NavigationOff, Users, Handshake, Camera, Video, Hourglass, Home, Plane, Check } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { cn } from '@/lib/utils'
import { useShareLocation, useStopSharingLocation, useAutoShareLocation } from '@/lib/hooks/useFriendLocations'
import { useMapStore } from '@/lib/stores'
import { useModules } from '@/lib/hooks/useModules'
import { BottomNav } from '@/components/ui/BottomNav'
import { FeatureBoundary } from '@/shared/components/FeatureBoundary'
import { MaintenanceNotice } from '@/shared/components/ModuleGate'

type Tab = 'chats' | 'friends' | 'requests' | 'invites'

export default function FriendsPage() {
  const { userId, profile } = useCurrentUser()
  const [rawTab, setRawTab] = useState<Tab>('chats')
  const [sharingLocation, setSharingLocation] = useState(false)
  const { isEnabled, getModule, isLoading: modulesLoading } = useModules()
  const friendsEnabled = isEnabled('friends')
  const chatsEnabled = isEnabled('chats')
  const router = useRouter()
  const { getMeta } = useCategories('pin')

  const { data: friends = [], isLoading: lF } = useFriends(userId ?? undefined)
  const { data: requests = [], isLoading: lR } = useFriendRequests(userId ?? undefined)
  const { data: invites = [], isLoading: lI } = usePinInvites(userId ?? undefined)
  const { data: conversations = [], isLoading: lC } = useConversations(userId ?? undefined)
  const { data: storiesMap = new Map() } = useFriendStories(userId ?? undefined)

  const acceptFriend = useAcceptFriendRequest()
  const removeFriend = useRemoveFriend()
  const respondInvite = useRespondPinInvite()
  const [inviteError, setInviteError] = useState('')
  const shareLocation = useShareLocation()
  const stopSharing = useStopSharingLocation()
  const { userLocation } = useMapStore()

  const totalUnread = conversations.reduce((s, c) => s + c.unread, 0)
  const totalNotifs = requests.length + invites.length
  const friendIds = friends.map(f => f.id)

  // Mientras sharingLocation esté activo, esto mantiene friend_locations
  // actualizado en vivo vía watchPosition — sin esto, la ubicación se
  // queda congelada en el snapshot del momento en que se activó.
  useAutoShareLocation(userId ?? undefined, sharingLocation ? friendIds : undefined)

  const handleToggleLocation = async () => {
    if (sharingLocation) {
      await stopSharing.mutateAsync()
      setSharingLocation(false)
    } else {
      if (!userLocation) return
      const [lng, lat] = userLocation
      await shareLocation.mutateAsync({ lat, lng, friendIds })
      setSharingLocation(true)
    }
  }

  // Mientras useModules() todavía está cargando, isEnabled() devuelve
  // false por seguridad (ver ese hook) — eso haría que 'chats' y
  // 'requests' parpadearan al desaparecer y reaparecer apenas carga.
  // Los mostramos igual mientras carga, optimistamente.
  const TABS: { key: Tab; label: string; badge?: number }[] = [
    ...(modulesLoading || chatsEnabled   ? [{ key: 'chats' as const,    label: 'Chats',        badge: totalUnread }] : []),
    { key: 'friends',  label: 'Amigos',      badge: friends.length },
    ...(modulesLoading || friendsEnabled ? [{ key: 'requests' as const, label: 'Solicitudes',  badge: requests.length }] : []),
    { key: 'invites',  label: 'Invitaciones', badge: invites.length },
  ]

  // Si el tab seleccionado (rawTab) dejó de estar disponible una vez
  // que los módulos ya cargaron — el admin lo apagó, o la app cargó
  // con ese módulo ya apagado — usamos la primera pestaña visible en
  // su lugar. Se deriva en el render en vez de corregirse con un
  // setState en un efecto (que tarda un render de más y dispara un
  // renderizado en cascada innecesario). Mientras carga, confiamos en
  // rawTab tal cual para no pelear con el parpadeo de arriba.
  const tab: Tab = (modulesLoading || TABS.some(t => t.key === rawTab)) ? rawTab : (TABS[0]?.key ?? 'friends')
  const setTab = setRawTab

  return (
    <div className="min-h-screen aurora flex flex-col">
      {/* Header flotante — sin barra sólida, mismos iconos circulares que Perfil */}
      <div className="flex items-center justify-between px-4 pt-4 pb-1">
        <button onClick={() => router.back()} aria-label="Volver" className="w-11 h-11 rounded-full glass flex items-center justify-center">
          <ArrowLeft className="w-4 h-4 text-mist-500" />
        </button>
        <div className="flex items-center gap-2">
          {friends.length > 0 && userLocation && isEnabled('location_share') && (
            <button
              onClick={handleToggleLocation}
              title={sharingLocation ? 'Dejar de compartir ubicación' : 'Compartir ubicación'}
              aria-label={sharingLocation ? 'Dejar de compartir ubicación' : 'Compartir ubicación'}
              className={cn(
                'flex items-center gap-1.5 text-xs font-medium rounded-full px-3 py-2 transition-colors border',
                sharingLocation
                  ? 'bg-cyan-500 border-cyan-500 text-ink-950'
                  : 'glass border-transparent text-mist-300 hover:text-mist-050'
              )}
            >
              {sharingLocation
                ? <NavigationOff className="w-3.5 h-3.5" />
                : <Navigation className="w-3.5 h-3.5" />
              }
            </button>
          )}
          {totalNotifs > 0 && (
            <span className="bg-ember-500 text-ink-950 text-xs font-bold rounded-full w-9 h-9 num flex items-center justify-center">
              {totalNotifs}
            </span>
          )}
        </div>
      </div>

      <div className="px-4 pt-2">
        <h1 className="font-display text-3xl font-bold text-mist-050 tracking-tight">Amigos</h1>
        {friends.length > 0 && userLocation && !isEnabled('location_share') && getModule('location_share')?.disabledReason && (
          <p className="text-[11px] text-mist-500 mt-1">
            Compartir ubicación: {getModule('location_share')?.disabledReason}
          </p>
        )}
      </div>

      {/* Selector en cápsula — mismo patrón "Room / Chat" del mockup */}
      <div className="px-4 pt-3">
        <div className="inline-flex items-center gap-1 glass rounded-full p-1">
          {TABS.map(t => (
            <button
              key={t.key}
              onClick={() => setTab(t.key)}
              className={cn(
                'flex items-center gap-1.5 text-xs font-semibold rounded-full px-3.5 min-h-[40px] transition-colors',
                tab === t.key ? 'bg-grad text-ink-950' : 'text-mist-500 hover:text-mist-300'
              )}
            >
              {t.label}
              {!!t.badge && t.badge > 0 && (
                <span className={cn('text-[10px] font-bold rounded-full px-1.5 py-0.5 num',
                  tab === t.key ? 'bg-ink-950/20 text-ink-950' : 'bg-ink-800 text-mist-500')}>
                  {t.badge}
                </span>
              )}
            </button>
          ))}
        </div>
      </div>

      {/* Stories — solo en la tab chats, y solo si el módulo sigue activo */}
      {tab === 'chats' && profile && isEnabled('stories') && (
        <div className="mt-3">
          <StoriesBar myUserId={userId!} myProfile={profile} />
        </div>
      )}

      <div className="flex-1 p-4 max-w-md mx-auto w-full space-y-3 pb-28">

        {/* CHATS */}
        {tab === 'chats' && !chatsEnabled && <MaintenanceNotice />}
        {tab === 'chats' && chatsEnabled && (
          <>
            {lC && <Spinner />}
            {!lC && conversations.length === 0 && (
              <Empty icon={<MessageCircle className="w-7 h-7" />} title="Sin conversaciones aún"
                desc="Ve al perfil de un amigo y toca Mensaje para iniciar un chat" />
            )}
            {conversations.map(({ friend, last_message, unread }) => (
              <button
                key={friend.id}
                onClick={() => router.push(`/friends/chat/${friend.id}`)}
                className="w-full glass rounded-3xl p-4 flex items-center gap-3 hover:border-mist-500/60 transition-colors"
              >
                <div className="relative">
                  <Avatar profile={friend} size="md" showLocalBadge />
                  {unread > 0 && (
                    <span className="absolute -top-1 -right-1 bg-grad text-ink-950 text-[10px] font-bold rounded-full w-5 h-5 num flex items-center justify-center">
                      {unread}
                    </span>
                  )}
                </div>
                <div className="flex-1 min-w-0 text-left">
                  <p className={cn('text-sm truncate', unread > 0 ? 'font-semibold text-mist-050' : 'font-medium text-mist-300')}>
                    {friend.display_name}
                  </p>
                  <p className="text-xs text-mist-500 truncate mt-0.5">
                    {last_message.media_type === 'image' && <span className="inline-flex items-center gap-1"><Camera className="w-3 h-3" />Foto</span>}
                    {last_message.media_type === 'video' && <span className="inline-flex items-center gap-1"><Video className="w-3 h-3" />Video</span>}
                    {last_message.content && last_message.content}
                    {last_message.expires_at && <Hourglass className="inline w-3 h-3 ml-1 text-ember-500" />}
                  </p>
                </div>
                <MessageCircle className={cn('w-4 h-4 flex-shrink-0', unread > 0 ? 'text-cyan-400' : 'text-ink-700')} />
              </button>
            ))}
          </>
        )}

        {/* FRIENDS */}
        {tab === 'friends' && (
          <>
            {lF && <Spinner />}
            {!lF && friends.length === 0 && (
              <Empty icon={<Users className="w-7 h-7" />} title="Aún no tienes amigos en Outloop"
                desc="Visita el perfil de alguien en un outloop y agrégalo" />
            )}
            {friends.map(f => {
              const hasStory = storiesMap.has(f.id)
              const hasUnviewedStory = hasStory && (storiesMap.get(f.id) ?? []).some((s: Story) => !s.viewed)
              return (
                <div key={f.id} className="glass rounded-3xl p-4 flex items-center gap-3">
                  <button onClick={() => router.push(`/profile/${f.id}`)}>
                    <Avatar profile={f} size="md" showLocalBadge active={hasUnviewedStory} />
                  </button>
                  <div className="flex-1 min-w-0">
                    <button onClick={() => router.push(`/profile/${f.id}`)}
                      className="font-display text-base font-semibold text-mist-050 hover:text-accent-400 block text-left truncate min-h-[24px]">
                      {f.display_name}
                    </button>
                    <p className="text-xs text-mist-500 mt-0.5">
                      {f.is_local
                        ? <span className="inline-flex items-center gap-1"><Home className="w-3 h-3" />Local</span>
                        : <span className="inline-flex items-center gap-1"><Plane className="w-3 h-3" />{f.home_country ?? 'Visitante'}</span>}
                    </p>
                  </div>
                  {chatsEnabled && (
                    <Button
                      onClick={() => router.push(`/friends/chat/${f.id}`)}
                      variant="secondary" size="sm" className="gap-1.5 flex-shrink-0"
                    >
                      <MessageCircle className="w-3.5 h-3.5" /> Mensaje
                    </Button>
                  )}
                  <Button onClick={() => removeFriend.mutate(f.id)} loading={removeFriend.isPending}
                    variant="ghost" size="sm" className="text-mist-500 hover:text-live-500 flex-shrink-0">
                    <UserX className="w-4 h-4" />
                  </Button>
                </div>
              )
            })}
          </>
        )}

        {/* REQUESTS */}
        {tab === 'requests' && !friendsEnabled && <MaintenanceNotice />}
        {tab === 'requests' && friendsEnabled && (
          <>
            {lR && <Spinner />}
            {!lR && requests.length === 0 && (
              <Empty icon={<Handshake className="w-7 h-7" />} title="Sin solicitudes pendientes"
                desc="Cuando alguien te agregue, aparecerá aquí" />
            )}
            {requests.map(req => (
              <div key={req.id} className="glass rounded-3xl p-4">
                <div className="flex items-center gap-3 mb-3">
                  <button onClick={() => router.push(`/profile/${req.requester?.id}`)}>
                    <Avatar profile={req.requester!} size="md" showLocalBadge />
                  </button>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-semibold text-mist-050">{req.requester?.display_name}</p>
                    <p className="text-xs text-mist-500">Quiere ser tu amigo en Outloop</p>
                  </div>
                </div>
                <div className="flex gap-2">
                  <Button onClick={() => acceptFriend.mutate(req.requester_id)}
                    loading={acceptFriend.isPending} variant="primary" size="sm" className="flex-1 gap-1.5">
                    <UserCheck className="w-3.5 h-3.5" /> Aceptar
                  </Button>
                  <Button onClick={() => removeFriend.mutate(req.requester_id)}
                    loading={removeFriend.isPending} variant="secondary" size="sm" className="flex-1">
                    Ignorar
                  </Button>
                </div>
              </div>
            ))}
          </>
        )}

        {/* INVITES */}
        {tab === 'invites' && (
          <>
            {lI && <Spinner />}
            {!lI && invites.length === 0 && (
              <Empty icon={<MapPin className="w-7 h-7" />} title="Sin invitaciones pendientes"
                desc="Cuando un amigo te invite a un outloop, aparecerá aquí" />
            )}
            {invites.map(inv => (
              <div key={inv.id} className="glass rounded-3xl p-4">
                <div className="flex items-center gap-2 mb-3">
                  <Avatar profile={inv.inviter!} size="xs" />
                  <p className="text-xs text-mist-500">
                    <span className="font-medium text-mist-300">{inv.inviter?.display_name}</span> te invitó a un outloop
                  </p>
                </div>
                {inv.pin && (
                  <div
                    style={{ '--hc': getMeta(inv.pin.category).color } as React.CSSProperties}
                    className="hero-surface relative overflow-hidden rounded-2xl p-3 mb-3 border border-white/10"
                  >
                    <span className="absolute -right-2 -bottom-2 text-5xl leading-none opacity-15 select-none pointer-events-none" aria-hidden>
                      {getMeta(inv.pin.category).emoji}
                    </span>
                    <div className="relative flex items-center gap-2 mb-1">
                      <CategoryBadge category={inv.pin.category} size="sm" />
                      <Countdown expiresAt={inv.pin.expires_at} />
                    </div>
                    <p className="relative text-sm font-semibold text-mist-050">{inv.pin.title}</p>
                    {inv.pin.venue_name && (
                      <p className="relative text-xs text-mist-300 mt-1 flex items-center gap-1">
                        <MapPin className="w-3 h-3" />{inv.pin.venue_name}
                      </p>
                    )}
                  </div>
                )}
                <div className="flex gap-2">
                  <Button
                    onClick={() => {
                      setInviteError('')
                      respondInvite.mutate(
                        { inviteId: inv.id, pinId: inv.pin_id, accept: true },
                        { onError: (e: Error) => setInviteError(e.message || 'No se pudo unir al outloop') }
                      )
                    }}
                    loading={respondInvite.isPending} variant="primary" size="sm" className="flex-1">
                    <Check className="w-3.5 h-3.5 mr-1" /> Aceptar y unirme
                  </Button>
                  <Button
                    onClick={() => {
                      setInviteError('')
                      respondInvite.mutate(
                        { inviteId: inv.id, pinId: inv.pin_id, accept: false },
                        { onError: (e: Error) => setInviteError(e.message || 'No se pudo declinar la invitación') }
                      )
                    }}
                    variant="secondary" size="sm" className="flex-1">
                    Declinar
                  </Button>
                </div>
                {inviteError && (
                  <p className="text-xs text-live-500 mt-2">{inviteError}</p>
                )}
              </div>
            ))}
          </>
        )}
      </div>

      <FeatureBoundary name="bottom-nav">
        <BottomNav notifCount={totalNotifs} />
      </FeatureBoundary>
    </div>
  )
}

function Spinner() {
  return (
    <div className="flex justify-center py-10">
      <div className="w-7 h-7 border-2 border-accent-400 border-t-transparent rounded-full animate-spin" />
    </div>
  )
}

function Empty({ icon, title, desc }: { icon: React.ReactNode; title: string; desc: string }) {
  return (
    <div className="text-center py-12">
      <div className="w-14 h-14 mx-auto mb-3 rounded-full glass flex items-center justify-center text-accent-400">{icon}</div>
      <p className="text-sm font-medium text-mist-300">{title}</p>
      <p className="text-xs text-mist-500 mt-1">{desc}</p>
    </div>
  )
}
