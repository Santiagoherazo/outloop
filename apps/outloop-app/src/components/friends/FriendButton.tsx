'use client'

import { Button } from '@/components/ui/Button'
import {
  useFriendshipStatus,
  useSendFriendRequest,
  useAcceptFriendRequest,
  useRemoveFriend,
} from '@/lib/hooks/useFriends'
import { useModules } from '@/lib/hooks/useModules'
import { UserPlus, UserCheck, Clock } from 'lucide-react'

interface FriendButtonProps {
  otherUserId: string
  myUserId: string
}

export function FriendButton({ otherUserId, myUserId }: FriendButtonProps) {
  const { data: status, isLoading } = useFriendshipStatus(otherUserId, myUserId)
  const sendRequest = useSendFriendRequest()
  const acceptRequest = useAcceptFriendRequest()
  const removeFriend = useRemoveFriend()
  const { isEnabled } = useModules()

  if (isLoading || otherUserId === myUserId) return null

  // El módulo 'friends' solo gobierna agregar/solicitar — una
  // amistad ya aceptada (más abajo) se sigue viendo igual, porque no
  // es una acción de "agregar" sino una relación que ya existe.
  if (status !== 'accepted' && !isEnabled('friends')) return null

  if (status === 'none') {
    return (
      <Button
        onClick={() => sendRequest.mutate(otherUserId)}
        loading={sendRequest.isPending}
        variant="primary"
        size="sm"
        className="gap-1.5"
      >
        <UserPlus className="w-3.5 h-3.5" />
        Agregar amigo
      </Button>
    )
  }

  if (status === 'pending_sent') {
    return (
      <Button variant="secondary" size="sm" className="gap-1.5" disabled>
        <Clock className="w-3.5 h-3.5 text-mist-500" />
        Solicitud enviada
      </Button>
    )
  }

  if (status === 'pending_received') {
    return (
      <div className="flex gap-2">
        <Button
          onClick={() => acceptRequest.mutate(otherUserId)}
          loading={acceptRequest.isPending}
          variant="primary"
          size="sm"
          className="gap-1.5"
        >
          <UserCheck className="w-3.5 h-3.5" />
          Aceptar
        </Button>
        <Button
          onClick={() => removeFriend.mutate(otherUserId)}
          loading={removeFriend.isPending}
          variant="ghost"
          size="sm"
        >
          Ignorar
        </Button>
      </div>
    )
  }

  if (status === 'accepted') {
    return (
      <Button
        onClick={() => removeFriend.mutate(otherUserId)}
        loading={removeFriend.isPending}
        variant="secondary"
        size="sm"
        className="gap-1.5 text-mist-300"
      >
        <UserCheck className="w-3.5 h-3.5 text-accent-400" />
        Amigos
      </Button>
    )
  }

  return null
}
