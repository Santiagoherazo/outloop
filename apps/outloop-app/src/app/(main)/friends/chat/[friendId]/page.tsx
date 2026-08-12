'use client'

import { use } from 'react'
import { useCurrentUser } from '@/lib/hooks/useAuth'
import { useFriends } from '@/lib/hooks/useFriends'
import { DirectChat } from '@/components/friends/DirectChat'
import { ModuleGate } from '@/shared/components/ModuleGate'

export default function ChatPage({ params }: { params: Promise<{ friendId: string }> }) {
  const { friendId } = use(params)
  const { userId } = useCurrentUser()
  const { data: friends = [] } = useFriends(userId ?? undefined)
  const friend = friends.find(f => f.id === friendId)

  if (!userId || !friend) {
    return (
      <div className="flex items-center justify-center h-screen bg-ink-950">
        <div className="w-7 h-7 border-2 border-cyan-500 border-t-transparent rounded-full animate-spin" />
      </div>
    )
  }

  return (
    <ModuleGate moduleKey="chats" alwaysShowNotice>
      <DirectChat myUserId={userId} friend={friend} />
    </ModuleGate>
  )
}
