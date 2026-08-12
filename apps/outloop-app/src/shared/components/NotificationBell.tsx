'use client'

import { useState } from 'react'
import { Bell, X, Check, UserX } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { cn } from '@/lib/utils'
import { useNotifications } from '@/lib/hooks/useNotifications'
import { useModules } from '@/lib/hooks/useModules'
import { useAcceptFriendRequest, useRemoveFriend } from '@/lib/hooks/useFriends'
import type { UserNotification } from '@outloop/domain'

function timeAgo(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime()
  const min = Math.floor(diffMs / 60_000)
  if (min < 1) return 'ahora'
  if (min < 60) return `hace ${min}m`
  const hr = Math.floor(min / 60)
  if (hr < 24) return `hace ${hr}h`
  const day = Math.floor(hr / 24)
  return `hace ${day}d`
}

// A dónde llevar al usuario según el tipo de notificación — antes
// esto no existía, hacer click en CUALQUIER notificación solo la
// marcaba leída y no pasaba nada más (ver checklist de lanzamiento).
// pin_invite todavía no tiene una pantalla propia para responder la
// invitación puntual, así que por ahora lleva al detalle del pin —
// mejor eso que un click muerto.
function resolveNotificationPath(data: Record<string, unknown> | null): string | null {
  if (!data) return null
  switch (data.type) {
    case 'direct_message':
      return typeof data.sender_id === 'string' ? `/friends/chat/${data.sender_id}` : null
    case 'pin_invite':
      return typeof data.pin_id === 'string' ? `/pin/${data.pin_id}` : null
    default:
      return null
  }
}

function NotificationRow({ n, onRead, onNavigate }: {
  n: UserNotification
  onRead: (id: string) => void
  onNavigate: (path: string) => void
}) {
  const acceptRequest = useAcceptFriendRequest()
  const declineRequest = useRemoveFriend()

  // Solicitud de amistad: se resuelve acá mismo con dos botones, no
  // hace falta navegar a ningún lado — antes era "solo informativa"
  // (se podía marcar leída pero no aceptar ni rechazar desde acá).
  if (n.data?.type === 'friend_request' && typeof n.data.requester_id === 'string') {
    const requesterId = n.data.requester_id
    const busy = acceptRequest.isPending || declineRequest.isPending
    return (
      <div className={cn(
        'px-4 py-3 border-b border-ink-800 last:border-b-0',
        n.read ? 'bg-transparent' : 'bg-accent-500/5'
      )}>
        <div className="flex items-start gap-2">
          {!n.read && <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-accent-500 shrink-0" />}
          <div className={cn('min-w-0 flex-1', n.read && 'pl-3.5')}>
            <p className={cn('text-sm text-mist-100', !n.read && 'font-semibold')}>{n.title}</p>
            <p className="text-[11px] text-mist-500 mt-1 mb-2">{timeAgo(n.createdAt)}</p>
            <div className="flex gap-2">
              <button
                disabled={busy}
                onClick={() => {
                  acceptRequest.mutate(requesterId)
                  onRead(n.id)
                }}
                className="flex items-center gap-1 text-xs font-medium bg-accent-500 text-ink-950 rounded-full px-3 py-1.5 disabled:opacity-50"
              >
                <Check className="w-3.5 h-3.5" /> Aceptar
              </button>
              <button
                disabled={busy}
                onClick={() => {
                  declineRequest.mutate(requesterId)
                  onRead(n.id)
                }}
                className="flex items-center gap-1 text-xs font-medium bg-ink-800 text-mist-300 rounded-full px-3 py-1.5 disabled:opacity-50"
              >
                <UserX className="w-3.5 h-3.5" /> Rechazar
              </button>
            </div>
          </div>
        </div>
      </div>
    )
  }

  const path = resolveNotificationPath(n.data)

  return (
    <button
      onClick={() => {
        if (!n.read) onRead(n.id)
        if (path) onNavigate(path)
      }}
      className={cn(
        'w-full text-left px-4 py-3 border-b border-ink-800 last:border-b-0 transition-colors',
        n.read ? 'bg-transparent' : 'bg-accent-500/5 hover:bg-accent-500/10'
      )}
    >
      <div className="flex items-start gap-2">
        {!n.read && <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-accent-500 shrink-0" />}
        {n.imageUrl && (
          <img src={n.imageUrl} alt="" className="w-10 h-10 rounded-lg object-cover shrink-0" />
        )}
        <div className={cn('min-w-0', n.read && 'pl-3.5')}>
          <p className={cn('text-sm text-mist-100', !n.read && 'font-semibold')}>{n.title}</p>
          <p className="text-sm text-mist-400 mt-0.5 line-clamp-2">{n.body}</p>
          <p className="text-[11px] text-mist-500 mt-1">{timeAgo(n.createdAt)}</p>
        </div>
      </div>
    </button>
  )
}

/**
 * Campana con badge de no-leídas + panel desplegable. Se muestra solo
 * si el módulo `notifications` está activo para este usuario (mismo
 * patrón de gating que el resto de módulos, ver /modules en admin).
 */
export function NotificationBell() {
  const { isEnabled } = useModules()
  const { notifications, unreadCount, markRead, markAllRead } = useNotifications()
  const [open, setOpen] = useState(false)
  const router = useRouter()

  if (!isEnabled('notifications')) return null

  return (
    <div className="fixed top-[max(0.75rem,env(safe-area-inset-top))] right-3 z-40">
      <button
        onClick={() => setOpen((v) => !v)}
        aria-label="Notificaciones"
        className="relative w-10 h-10 flex items-center justify-center rounded-full bg-ink-900/95 backdrop-blur-md border border-ink-800 text-mist-200 shadow-lg shadow-black/40"
      >
        <Bell className="w-[18px] h-[18px]" strokeWidth={2} />
        {unreadCount > 0 && (
          <span className="absolute -top-0.5 -right-0.5 bg-live-500 text-mist-050 text-[9px] font-bold rounded-full min-w-[16px] h-4 px-1 flex items-center justify-center border-2 border-ink-900">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <>
          <div className="fixed inset-0 z-30" onClick={() => setOpen(false)} />
          <div className="absolute right-0 mt-2 w-[min(360px,90vw)] max-h-[70vh] overflow-y-auto bg-ink-900 border border-ink-800 rounded-2xl shadow-xl shadow-black/50 z-40">
            <div className="flex items-center justify-between px-4 py-3 border-b border-ink-800 sticky top-0 bg-ink-900">
              <span className="text-sm font-semibold text-mist-100">Notificaciones</span>
              <div className="flex items-center gap-3">
                {unreadCount > 0 && (
                  <button
                    onClick={() => markAllRead.mutate()}
                    className="text-xs text-accent-500 font-medium"
                  >
                    Marcar todas
                  </button>
                )}
                <button onClick={() => setOpen(false)} aria-label="Cerrar" className="text-mist-500">
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            {notifications.length === 0 ? (
              <p className="px-4 py-8 text-center text-sm text-mist-500">No tienes notificaciones todavía.</p>
            ) : (
              notifications.map((n) => (
                <NotificationRow
                  key={n.id}
                  n={n}
                  onRead={(id) => markRead.mutate(id)}
                  onNavigate={(path) => { setOpen(false); router.push(path) }}
                />
              ))
            )}
          </div>
        </>
      )}
    </div>
  )
}
