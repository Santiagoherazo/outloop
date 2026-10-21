'use client'

import { useState } from 'react'
import { X, ShieldCheck, Check } from 'lucide-react'
import { Avatar } from '@/components/ui/Avatar'
import { useFriends } from '@/lib/hooks/useFriends'
import { useSafetyCheckin } from '@/lib/hooks/useSafetyCheckin'

interface SafetyCheckinModalProps {
  pinId: string
  pinTitle: string
  myUserId: string
  onClose: () => void
}

/**
 * Mismo patrón que InviteFriendsModal — elegís uno o más amigos y les
 * mandamos un aviso de "voy a este plan" (Date Check-In de Tinder,
 * versión Outloop). Solo se puede avisar a amigos ya aceptados —
 * la función de Postgres lo vuelve a validar igual, esto es solo la UI.
 */
export function SafetyCheckinModal({ pinId, pinTitle, myUserId, onClose }: SafetyCheckinModalProps) {
  const { data: friends = [], isLoading } = useFriends(myUserId)
  const checkin = useSafetyCheckin()
  const [notified, setNotified] = useState<Set<string>>(new Set())
  const [error, setError] = useState('')

  const handleNotify = (contactId: string) => {
    setError('')
    checkin.mutate({ pinId, contactId }, {
      onSuccess: () => setNotified(prev => new Set([...prev, contactId])),
      onError: (err) => setError(err instanceof Error ? err.message : 'No se pudo avisar'),
    })
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60" onClick={onClose}>
      <div
        className="glass-strong rounded-3xl w-full max-w-sm max-h-[80vh] flex flex-col animate-slide-up"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between p-5 border-b border-white/10">
          <div>
            <h2 className="text-base font-semibold text-mist-050 flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-brand-400" /> Avisar a un amigo
            </h2>
            <p className="text-xs text-mist-500 mt-0.5 truncate max-w-[220px]">
              Le va a llegar que vas a &quot;{pinTitle}&quot;
            </p>
          </div>
          <button onClick={onClose} aria-label="Cerrar" className="p-1.5 rounded-xl hover:bg-ink-800">
            <X className="w-5 h-5 text-mist-500" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-2">
          {isLoading && (
            <div className="flex justify-center py-8">
              <div className="w-6 h-6 border-2 border-accent-400 border-t-transparent rounded-full animate-spin" />
            </div>
          )}
          {!isLoading && friends.length === 0 && (
            <div className="text-center py-8">
              <div className="w-14 h-14 mx-auto mb-3 rounded-full glass flex items-center justify-center text-accent-400"><ShieldCheck className="w-6 h-6" /></div>
              <p className="text-sm font-medium text-mist-300">Necesitás al menos un amigo aceptado para avisarle</p>
            </div>
          )}
          {error && <p className="text-xs text-live-500 px-1">{error}</p>}
          {friends.map((friend) => {
            const isNotified = notified.has(friend.id)
            return (
              <div key={friend.id} className="flex items-center gap-3 p-3 rounded-2xl hover:bg-white/5">
                <Avatar profile={friend} size="sm" showLocalBadge />
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-mist-050 truncate">{friend.display_name}</p>
                </div>
                <button
                  onClick={() => !isNotified && handleNotify(friend.id)}
                  disabled={isNotified || checkin.isPending}
                  className={
                    isNotified
                      ? 'flex items-center gap-1 text-xs font-medium text-brand-400 px-3 py-1.5'
                      : 'text-xs font-medium bg-ink-800 hover:bg-ink-700 text-mist-050 rounded-full px-3 py-1.5 transition-colors disabled:opacity-50'
                  }
                >
                  {isNotified ? <><Check className="w-3.5 h-3.5" /> Avisado</> : 'Avisar'}
                </button>
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}
