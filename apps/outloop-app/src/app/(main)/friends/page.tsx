'use client'

import { useState } from 'react'
import type { Story, PinCategory } from '@/types'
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
import { ArrowLeft, UserCheck, UserX, MapPin, MessageCircle, Navigation, NavigationOff } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { cn } from '@/lib/utils'
import { useShareLocation, useStopSharingLocation, useAutoShareLocation } from '@/lib/hooks/useFriendLocations'
import { useMapStore } from '@/lib/stores'

type Tab = 'chats' | 'friends' | 'requests' | 'invites'

export default function FriendsPage() {
  const { userId, profile } = useCurrentUser()
  const [tab, setTab] = useState<Tab>('chats')
  const [sharingLocation, setSharingLocation] = useState(false)
  const router = useRouter()

  const { data: friends = [], isLoading: lF } = useFriends(userId ?? undefined)
  const { data: requests = [], isLoading: lR } = useFriendRequests(userId ?? undefined)
  const { data: invites = [], isLoading: lI } = usePinInvites(userId ?? undefined)
  const { data: conversations = [], isLoading: lC } = useConversations(userId ?? undefined)
  const { data: storiesMap = new Map() } = useFriendStories(userId ?? undefined)

  const acceptFriend = useAcceptFriendRequest()
  const removeFriend = useRemoveFriend()
  const respondInvite = useRespondPinInvite()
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

  const TABS: { key: Tab; label: string; badge?: number }[] = [
    { key: 'chats',    label: 'Chats',       badge: totalUnread },
    { key: 'friends',  label: 'Amigos',      badge: friends.length },
    { key: 'requests', label: 'Solicitudes', badge: requests.length },
    { key: 'invites',  label: 'Invitaciones', badge: invites.length },
  ]

  return (
    <div className="min-h-screen bg-zinc-50 flex flex-col">
      {/* Header */}
      <div className="bg-white border-b border-zinc-100 sticky top-0 z-10">
        <div className="flex items-center gap-3 px-4 py-3">
          <button onClick={() => router.back()} className="p-2 rounded-xl hover:bg-zinc-100">
            <ArrowLeft className="w-5 h-5 text-zinc-600" />
          </button>
          <h1 className="text-base font-semibold flex-1">Amigos</h1>
          {totalNotifs > 0 && (
            <span className="bg-teal-500 text-white text-xs font-bold rounded-full w-5 h-5 flex items-center justify-center">
              {totalNotifs}
            </span>
          )}
          {/* Compartir ubicación */}
          {friends.length > 0 && userLocation && (
            <button
              onClick={handleToggleLocation}
              className={cn(
                'flex items-center gap-1.5 text-xs font-medium rounded-full px-3 py-1.5 transition-colors',
                sharingLocation
                  ? 'bg-teal-500 text-white'
                  : 'bg-zinc-100 text-zinc-600 hover:bg-zinc-200'
              )}
            >
              {sharingLocation
                ? <><NavigationOff className="w-3.5 h-3.5" /> Dejar de compartir</>
                : <><Navigation className="w-3.5 h-3.5" /> Compartir ubicación</>
              }
            </button>
          )}
        </div>

        {/* Tabs */}
        <div className="flex">
          {TABS.map(t => (
            <button key={t.key} onClick={() => setTab(t.key)}
              className={cn('flex-1 py-3 text-xs font-medium transition-colors relative',
                tab === t.key ? 'text-teal-600' : 'text-zinc-500')}>
              {t.label}
              {!!t.badge && t.badge > 0 && (
                <span className={cn('ml-1 text-[10px] font-bold rounded-full px-1.5 py-0.5',
                  tab === t.key ? 'bg-teal-100 text-teal-700' : 'bg-zinc-100 text-zinc-500')}>
                  {t.badge}
                </span>
              )}
              {tab === t.key && <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-teal-500 rounded-t-full" />}
            </button>
          ))}
        </div>
      </div>

      {/* Stories — solo en la tab chats */}
      {tab === 'chats' && profile && (
        <div className="bg-white border-b border-zinc-100">
          <StoriesBar myUserId={userId!} myProfile={profile} />
        </div>
      )}

      <div className="flex-1 p-4 max-w-md mx-auto w-full space-y-3">

        {/* CHATS */}
        {tab === 'chats' && (
          <>
            {lC && <Spinner />}
            {!lC && conversations.length === 0 && (
              <Empty icon="💬" title="Sin conversaciones aún"
                desc="Ve al perfil de un amigo y toca Mensaje para iniciar un chat" />
            )}
            {conversations.map(({ friend, last_message, unread }) => (
              <button
                key={friend.id}
                onClick={() => router.push(`/friends/chat/${friend.id}`)}
                className="w-full bg-white rounded-2xl p-4 flex items-center gap-3 hover:bg-zinc-50 transition-colors"
              >
                <div className="relative">
                  <Avatar profile={friend} size="md" showLocalBadge />
                  {unread > 0 && (
                    <span className="absolute -top-1 -right-1 bg-teal-500 text-white text-[10px] font-bold rounded-full w-4 h-4 flex items-center justify-center">
                      {unread}
                    </span>
                  )}
                </div>
                <div className="flex-1 min-w-0 text-left">
                  <p className={cn('text-sm truncate', unread > 0 ? 'font-semibold text-zinc-900' : 'font-medium text-zinc-700')}>
                    {friend.display_name}
                  </p>
                  <p className="text-xs text-zinc-400 truncate mt-0.5">
                    {last_message.media_type === 'image' && '📷 Foto'}
                    {last_message.media_type === 'video' && '🎥 Video'}
                    {last_message.content && last_message.content}
                    {last_message.expires_at && ' ⏳'}
                  </p>
                </div>
                <MessageCircle className={cn('w-4 h-4 flex-shrink-0', unread > 0 ? 'text-teal-500' : 'text-zinc-300')} />
              </button>
            ))}
          </>
        )}

        {/* FRIENDS */}
        {tab === 'friends' && (
          <>
            {lF && <Spinner />}
            {!lF && friends.length === 0 && (
              <Empty icon="👥" title="Aún no tienes amigos en Outloop"
                desc="Visita el perfil de alguien en un outloop y agrégalo" />
            )}
            {friends.map(f => {
              const hasStory = storiesMap.has(f.id)
              const hasUnviewedStory = hasStory && (storiesMap.get(f.id) ?? []).some((s: Story) => !s.viewed)
              return (
                <div key={f.id} className="bg-white rounded-2xl p-4 flex items-center gap-3">
                  <button onClick={() => router.push(`/profile/${f.id}`)}>
                    <div className={cn('rounded-full', hasUnviewedStory && 'ring-2 ring-teal-500 ring-offset-2')}>
                      <Avatar profile={f} size="md" showLocalBadge />
                    </div>
                  </button>
                  <div className="flex-1 min-w-0">
                    <button onClick={() => router.push(`/profile/${f.id}`)}
                      className="text-sm font-semibold text-zinc-900 hover:text-teal-600 block text-left truncate">
                      {f.display_name}
                    </button>
                    <p className="text-xs text-zinc-400 mt-0.5">
                      {f.is_local ? '🏠 Local' : `✈️ ${f.home_country ?? 'Visitante'}`}
                    </p>
                  </div>
                  <Button
                    onClick={() => router.push(`/friends/chat/${f.id}`)}
                    variant="secondary" size="sm" className="gap-1.5 flex-shrink-0"
                  >
                    <MessageCircle className="w-3.5 h-3.5" /> Mensaje
                  </Button>
                  <Button onClick={() => removeFriend.mutate(f.id)} loading={removeFriend.isPending}
                    variant="ghost" size="sm" className="text-zinc-400 hover:text-red-500 flex-shrink-0">
                    <UserX className="w-4 h-4" />
                  </Button>
                </div>
              )
            })}
          </>
        )}

        {/* REQUESTS */}
        {tab === 'requests' && (
          <>
            {lR && <Spinner />}
            {!lR && requests.length === 0 && (
              <Empty icon="🤝" title="Sin solicitudes pendientes"
                desc="Cuando alguien te agregue, aparecerá aquí" />
            )}
            {requests.map(req => (
              <div key={req.id} className="bg-white rounded-2xl p-4">
                <div className="flex items-center gap-3 mb-3">
                  <button onClick={() => router.push(`/profile/${req.requester?.id}`)}>
                    <Avatar profile={req.requester!} size="md" showLocalBadge />
                  </button>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-semibold text-zinc-900">{req.requester?.display_name}</p>
                    <p className="text-xs text-zinc-400">Quiere ser tu amigo en Outloop</p>
                  </div>
                </div>
                <div className="flex gap-2">
                  <Button onClick={() => acceptFriend.mutate(req.requester_id)}
                    loading={acceptFriend.isPending} size="sm" className="flex-1 gap-1.5">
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
              <Empty icon="📍" title="Sin invitaciones pendientes"
                desc="Cuando un amigo te invite a un outloop, aparecerá aquí" />
            )}
            {invites.map(inv => (
              <div key={inv.id} className="bg-white rounded-2xl p-4">
                <div className="flex items-center gap-2 mb-3">
                  <Avatar profile={inv.inviter!} size="xs" />
                  <p className="text-xs text-zinc-500">
                    <span className="font-medium text-zinc-800">{inv.inviter?.display_name}</span> te invitó a un outloop
                  </p>
                </div>
                {inv.pin && (
                  <div className="bg-zinc-50 rounded-xl p-3 mb-3">
                    <div className="flex items-center gap-2 mb-1">
                      <CategoryBadge category={inv.pin.category as PinCategory} size="sm" />
                      <Countdown expiresAt={inv.pin.expires_at} />
                    </div>
                    <p className="text-sm font-semibold text-zinc-900">{inv.pin.title}</p>
                    {inv.pin.venue_name && (
                      <p className="text-xs text-zinc-400 mt-1 flex items-center gap-1">
                        <MapPin className="w-3 h-3" />{inv.pin.venue_name}
                      </p>
                    )}
                  </div>
                )}
                <div className="flex gap-2">
                  <Button
                    onClick={() => respondInvite.mutate({ inviteId: inv.id, pinId: inv.pin_id, accept: true })}
                    loading={respondInvite.isPending} size="sm" className="flex-1">
                    ✅ Aceptar y unirme
                  </Button>
                  <Button
                    onClick={() => respondInvite.mutate({ inviteId: inv.id, pinId: inv.pin_id, accept: false })}
                    variant="secondary" size="sm" className="flex-1">
                    Declinar
                  </Button>
                </div>
              </div>
            ))}
          </>
        )}
      </div>
    </div>
  )
}

function Spinner() {
  return (
    <div className="flex justify-center py-10">
      <div className="w-7 h-7 border-2 border-teal-500 border-t-transparent rounded-full animate-spin" />
    </div>
  )
}

function Empty({ icon, title, desc }: { icon: string; title: string; desc: string }) {
  return (
    <div className="text-center py-12">
      <p className="text-4xl mb-3">{icon}</p>
      <p className="text-sm font-medium text-zinc-600">{title}</p>
      <p className="text-xs text-zinc-400 mt-1">{desc}</p>
    </div>
  )
}
