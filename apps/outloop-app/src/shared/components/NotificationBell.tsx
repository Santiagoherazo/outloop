'use client'

import { useState } from 'react'
import { Bell, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useNotifications } from '@/lib/hooks/useNotifications'
import { useModules } from '@/lib/hooks/useModules'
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

function NotificationRow({ n, onRead }: { n: UserNotification; onRead: (id: string) => void }) {
  return (
    <button
      onClick={() => !n.read && onRead(n.id)}
      className={cn(
        'w-full text-left px-4 py-3 border-b border-ink-800 last:border-b-0 transition-colors',
        n.read ? 'bg-transparent' : 'bg-accent-500/5 hover:bg-accent-500/10'
      )}
    >
      <div className="flex items-start gap-2">
        {!n.read && <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-accent-500 shrink-0" />}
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
                <NotificationRow key={n.id} n={n} onRead={(id) => markRead.mutate(id)} />
              ))
            )}
          </div>
        </>
      )}
    </div>
  )
}
