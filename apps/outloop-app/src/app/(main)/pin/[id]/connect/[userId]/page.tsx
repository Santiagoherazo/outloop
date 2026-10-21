'use client'

import { use, useMemo } from 'react'
import { useRouter } from 'next/navigation'
import { useQuery } from '@tanstack/react-query'
import { ArrowLeft, MessageCircle, UserPlus, UserCheck, Zap } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import type { Profile } from '@/types'
import { useCurrentUser } from '@/lib/hooks/useAuth'
import { usePin } from '@/lib/hooks/usePins'
import { useFriendshipStatus, useSendFriendRequest } from '@/lib/hooks/useFriends'
import { computeCompatibility, compatibilityLabel } from '@/lib/match'
import { Avatar } from '@/components/ui/Avatar'
import { Button } from '@/components/ui/Button'
import { QueryError } from '@/shared/components/QueryError'

const GOAL_LABEL: Record<string, string> = {
  networking: 'networking', friends: 'amigos', experiences: 'experiencias', romantic: 'conexión',
}

function Ring({ score }: { score: number }) {
  const C = 2 * Math.PI * 29
  return (
    <svg width="68" height="68" viewBox="0 0 68 68" role="img" aria-label={`${score} por ciento de compatibilidad`} className="shrink-0">
      <circle cx="34" cy="34" r="29" fill="none" stroke="rgba(255,255,255,.12)" strokeWidth="7" />
      <circle cx="34" cy="34" r="29" fill="none" stroke="var(--color-accent-400, #8686ff)" strokeWidth="7" strokeLinecap="round"
        strokeDasharray={`${(C * score) / 100} ${C}`} transform="rotate(-90 34 34)" />
      <text x="34" y="40" textAnchor="middle" className="font-display" fontWeight="700" fontSize="19" fill="currentColor">{score}%</text>
    </svg>
  )
}

export default function ConnectPage({ params }: { params: Promise<{ id: string; userId: string }> }) {
  const { id, userId: otherId } = use(params)
  const router = useRouter()
  const { userId, profile: me } = useCurrentUser()
  const { data: pin } = usePin(id)
  const sendRequest = useSendFriendRequest()
  const { data: friendship } = useFriendshipStatus(otherId, userId ?? undefined)

  const { data: other, isLoading, isError, refetch } = useQuery({
    queryKey: ['profile', otherId],
    queryFn: async (): Promise<Profile | null> => {
      const { data, error } = await createClient().from('profiles').select('*').eq('id', otherId).maybeSingle()
      if (error) throw error
      return data as Profile | null
    },
  })

  const compat = useMemo(() => (me && other ? computeCompatibility(me, other) : null), [me, other])

  if (isLoading || !me) {
    return <div className="flex items-center justify-center h-screen aurora"><div className="w-8 h-8 border-2 border-accent-400 border-t-transparent rounded-full animate-spin" /></div>
  }
  if (isError) return <div className="flex flex-col h-screen aurora"><QueryError what="este perfil" onRetry={refetch} /></div>
  if (!other) {
    return (
      <div className="flex flex-col items-center justify-center h-screen aurora px-6 text-center gap-3">
        <p className="text-sm text-mist-500">Este perfil no está disponible.</p>
        <Button variant="secondary" onClick={() => router.back()}>Volver</Button>
      </div>
    )
  }

  const first = other.display_name.split(' ')[0]
  const chips = [
    ...(compat?.sharedInterests ?? []),
    ...(compat?.sharedLanguages ?? []),
  ]

  return (
    <div className="min-h-screen aurora flex flex-col px-6 pb-8">
      <button onClick={() => router.back()} aria-label="Volver" className="mt-4 w-11 h-11 rounded-full glass flex items-center justify-center">
        <ArrowLeft className="w-5 h-5 text-mist-050" />
      </button>

      <div className="text-center mt-8">
        <h1 className="font-display text-[34px] leading-[1.12] font-bold tracking-tight text-mist-050">
          Tú y <span className="text-grad">{first}</span><br />conectaron
        </h1>
        {pin && <p className="text-sm text-mist-300 mt-2.5">Se conocieron en {pin.title}.</p>}
      </div>

      <div className="flex items-center justify-center gap-4 mt-8">
        <div className="rounded-full p-1 bg-grad"><Avatar profile={me} size="xl" /></div>
        <div className="rounded-full p-1 bg-grad"><Avatar profile={other} size="xl" /></div>
      </div>

      <div className="glass rounded-[28px] p-4 mt-8 flex items-center gap-4">
        {compat?.score != null ? <Ring score={compat.score} /> : (
          <span className="w-[68px] h-[68px] rounded-full glass flex items-center justify-center text-accent-400 shrink-0"><Zap className="w-6 h-6" /></span>
        )}
        <div className="flex-1 min-w-0">
          <p className="font-display text-lg font-semibold text-mist-050">{compatibilityLabel(compat?.score ?? null)}</p>
          <p className="text-[13px] text-mist-300 mt-0.5 leading-snug">
            {compat && compat.sharedGoals.length > 0
              ? <>Ambos buscan {compat.sharedGoals.map(g => GOAL_LABEL[g] ?? g).join(' y ')}.</>
              : compat?.score == null ? 'Completen su perfil para ver qué tienen en común.' : 'Cuéntense qué los trajo aquí.'}
          </p>
        </div>
      </div>

      {chips.length > 0 && (
        <div className="flex flex-wrap justify-center gap-2 mt-4">
          {chips.map(c => <span key={c} className="glass rounded-full px-3.5 min-h-[32px] inline-flex items-center text-[13px] font-semibold text-mist-050">{c}</span>)}
        </div>
      )}

      <div className="mt-auto pt-8 flex flex-col gap-3">
        <Button variant="primary" size="lg" className="w-full gap-2" onClick={() => router.push(`/friends/chat/${otherId}`)}>
          <MessageCircle className="w-5 h-5" /> Enviar mensaje
        </Button>
        {friendship === 'accepted' ? (
          <Button variant="secondary" size="lg" className="w-full gap-2" disabled><UserCheck className="w-5 h-5" /> Ya son amigos</Button>
        ) : friendship === 'pending_sent' || sendRequest.isSuccess ? (
          <Button variant="secondary" size="lg" className="w-full" disabled>Solicitud enviada</Button>
        ) : (
          <Button variant="secondary" size="lg" className="w-full gap-2" loading={sendRequest.isPending} onClick={() => sendRequest.mutate(otherId)}>
            <UserPlus className="w-5 h-5" /> Agregar a amigos
          </Button>
        )}
        {sendRequest.isError && <p className="text-xs text-live-500 text-center">{(sendRequest.error as Error).message}</p>}
        <Button variant="ghost" size="lg" className="w-full" onClick={() => router.push('/home')}>Seguir explorando</Button>
      </div>
    </div>
  )
}
