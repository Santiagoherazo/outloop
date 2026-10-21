'use client'

import { use, useEffect, useMemo, useState } from 'react'
import dynamic from 'next/dynamic'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, Check, Clock, MapPin, MessageCircle, ShieldCheck, Footprints } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { usePin, useIsMember, useConfirmArrival } from '@/lib/hooks/usePins'
import { useCurrentUser } from '@/lib/hooks/useAuth'
import { Avatar } from '@/components/ui/Avatar'
import { Button } from '@/components/ui/Button'
import { CategoryIcon } from '@/components/ui/CategoryIcon'
import { QueryError } from '@/shared/components/QueryError'
import { useFriendLocations } from '@/lib/hooks/useFriendLocations'
import { useMapStore } from '@/lib/stores'
import { cn } from '@/lib/utils'

const LiveMap = dynamic(() => import('@/components/map/LiveMap'), {
  ssr: false,
  loading: () => <div className="w-full h-full bg-ink-900 animate-pulse" />,
})

function useRemaining(expiresAt?: string) {
  const [ms, setMs] = useState(() => (expiresAt ? new Date(expiresAt).getTime() - Date.now() : 0))
  useEffect(() => {
    if (!expiresAt) return
    const tick = () => setMs(Math.max(0, new Date(expiresAt).getTime() - Date.now()))
    tick()
    const t = setInterval(tick, 1000)
    return () => clearInterval(t)
  }, [expiresAt])
  const s = Math.floor(ms / 1000)
  const pad = (n: number) => String(n).padStart(2, '0')
  return { ms, label: `${Math.floor(s / 3600)}:${pad(Math.floor((s % 3600) / 60))}:${pad(s % 60)}` }
}

export default function PinLivePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params)
  const router = useRouter()
  const qc = useQueryClient()
  const { userId } = useCurrentUser()
  const { data: pin, isLoading, isError, refetch } = usePin(id)
  const { data: isMember } = useIsMember(id, userId ?? undefined)
  const confirm = useConfirmArrival()
  const [error, setError] = useState('')
  const remaining = useRemaining(pin?.expires_at)
  const friendLocs = useFriendLocations(userId ?? undefined)
  const { userLocation } = useMapStore()

  const people = useMemo(() => {
    const byId = new Map((pin?.members ?? []).map(m => [m.user_id, m]))
    const out: { id: string; name: string; lat: number; lng: number; arrived: boolean; isMe?: boolean }[] = []
    for (const l of friendLocs) {
      const m = byId.get(l.user_id)
      // lat/lng en 0 = dejó de compartir (ver useStopSharingLocation)
      if (!m || m.status !== 'active' || (l.lat === 0 && l.lng === 0)) continue
      out.push({ id: l.user_id, name: m.profile?.display_name ?? '?', lat: l.lat, lng: l.lng, arrived: m.confirmed_attendance })
    }
    if (userLocation && userId) {
      out.push({ id: userId, name: 'Tú', lat: userLocation[1], lng: userLocation[0], arrived: !!byId.get(userId)?.confirmed_attendance, isMe: true })
    }
    return out
  }, [friendLocs, pin?.members, userLocation, userId])

  // Cuando alguien marca "Ya llegué" la pantalla de todos se actualiza.
  useEffect(() => {
    const supabase = createClient()
    const ch = supabase
      .channel(`pin-live:${id}`)
      .on('postgres_changes',
        { event: '*', schema: 'public', table: 'pin_members', filter: `pin_id=eq.${id}` },
        () => qc.invalidateQueries({ queryKey: ['pin', id] }))
      .subscribe()
    return () => { supabase.removeChannel(ch) }
  }, [id, qc])

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-screen aurora">
        <div className="w-8 h-8 border-2 border-accent-400 border-t-transparent rounded-full animate-spin" />
      </div>
    )
  }
  if (isError) return <div className="flex flex-col h-screen aurora"><QueryError what="este outloop" onRetry={refetch} /></div>
  if (!pin) {
    return (
      <div className="flex flex-col items-center justify-center h-screen aurora px-6 text-center gap-3">
        <p className="text-sm text-mist-500">Este outloop ya no está disponible.</p>
        <Button variant="secondary" onClick={() => router.back()}>Volver</Button>
      </div>
    )
  }
  if (!isMember) {
    return (
      <div className="flex flex-col items-center justify-center h-screen aurora px-6 text-center gap-3">
        <p className="text-sm text-mist-300">Únete al outloop para ver el modo en vivo.</p>
        <Button variant="primary" onClick={() => router.push(`/pin/${id}`)}>Ir al outloop</Button>
      </div>
    )
  }

  const members = (pin.members ?? []).filter(m => m.status === 'active' && m.profile)
  const me = members.find(m => m.user_id === userId)
  const arrivedCount = members.filter(m => m.confirmed_attendance).length
  const iArrived = !!me?.confirmed_attendance
  const ended = remaining.ms === 0

  const handleArrive = async () => {
    setError('')
    try { await confirm.mutateAsync(id) }
    catch (e) { setError(e instanceof Error ? e.message : 'No se pudo confirmar') }
  }

  return (
    <div className="min-h-screen aurora flex flex-col">
      <div className="flex items-center gap-3 px-4 pt-4">
        <button onClick={() => router.push(`/pin/${id}`)} aria-label="Volver" className="w-11 h-11 rounded-full glass flex items-center justify-center shrink-0">
          <ArrowLeft className="w-5 h-5 text-mist-050" />
        </button>
        <div className="flex-1 text-center min-w-0">
          <h1 className="font-display text-lg font-semibold text-mist-050">En vivo</h1>
          <p className="text-xs text-mist-300 truncate">{pin.title}</p>
        </div>
        <span className="w-11 h-11 rounded-full glass flex items-center justify-center shrink-0 text-accent-400">
          <CategoryIcon category={pin.category} className="w-5 h-5" />
        </span>
      </div>

      {/* Cuenta regresiva + punto de encuentro */}
      <div className="mx-4 mt-4 glass-strong rounded-[32px] p-5 text-center">
        <div className={cn(
          'inline-flex items-center gap-2 h-10 px-4 rounded-full border num font-display text-xl font-semibold',
          ended ? 'border-white/20 text-mist-500' : 'border-ember-500/50 bg-ember-500/10 text-ember-500'
        )} role="timer" aria-live="off">
          {!ended && <span className="ember-dot" aria-hidden />}
          {ended ? 'Terminó' : remaining.label}
        </div>
        <p className="text-sm text-mist-300 mt-3 flex items-center justify-center gap-1.5">
          <MapPin className="w-4 h-4 text-accent-400 shrink-0" />
          <span className="truncate">{pin.meeting_point || pin.venue_name || 'Punto de encuentro por definir'}</span>
        </p>
        <p className="text-xs text-mist-500 mt-1 num">{arrivedCount} de {members.length} ya llegaron</p>
      </div>

      {/* Mapa del punto de encuentro */}
      {pin.lat != null && pin.lng != null && (
        <div className="mx-4 mt-4 h-56 rounded-[32px] overflow-hidden border border-white/15">
          <LiveMap center={[pin.lng, pin.lat]} category={pin.category} people={people} className="w-full h-full" />
        </div>
      )}

      {/* Integrantes */}
      <div className="px-4 mt-4 grid grid-cols-2 gap-3 pb-44">
        {members.map(m => {
          const arrived = m.confirmed_attendance
          const isMe = m.user_id === userId
          const body = (
            <>
              <div className={cn('rounded-full p-1', arrived ? 'bg-grad' : 'border-2 border-dashed border-ember-500/70')}>
                <Avatar profile={m.profile!} size="lg" />
              </div>
              <p className="font-display font-semibold text-mist-050 mt-3 truncate max-w-full">{isMe ? 'Tú' : m.profile!.display_name}</p>
              <span className={cn(
                'mt-1.5 inline-flex items-center gap-1 text-xs font-bold rounded-full px-2.5 py-1',
                arrived ? 'bg-accent-500/15 text-accent-400' : 'bg-ember-500/15 text-ember-500'
              )}>
                {arrived ? <><Check className="w-3 h-3" />Llegó</> : <><Footprints className="w-3 h-3" />En camino</>}
              </span>
            </>
          )
          const cls = 'glass rounded-[26px] min-h-[150px] p-3 flex flex-col items-center justify-center text-center'
          return !isMe && arrived && iArrived
            ? <Link key={m.user_id} href={`/pin/${id}/connect/${m.user_id}`} className={cn(cls, 'hover:border-accent-400/60')}>{body}</Link>
            : <div key={m.user_id} className={cls}>{body}</div>
        })}
      </div>

      {/* Controles */}
      <div className="fixed bottom-0 inset-x-0 px-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-4 bg-gradient-to-t from-ink-950 via-ink-950/90 to-transparent">
        <p className="text-xs text-mist-300 flex items-center gap-2 mb-3 max-w-md mx-auto">
          <ShieldCheck className="w-4 h-4 text-accent-400 shrink-0" />
          Tu ubicación solo se comparte si tú lo activas desde Amigos.
        </p>
        {error && <p className="text-xs text-live-500 mb-2 max-w-md mx-auto">{error}</p>}
        <div className="flex items-center gap-3 max-w-md mx-auto">
          <Button variant="secondary" size="lg" aria-label="Chat del grupo" onClick={() => router.push(`/pin/${id}`)} className="w-14 !px-0">
            <MessageCircle className="w-5 h-5" />
          </Button>
          <Button
            variant="ember" size="lg" className="flex-1 gap-2"
            onClick={handleArrive} loading={confirm.isPending}
            disabled={iArrived || ended}
          >
            {iArrived ? <><Check className="w-5 h-5" />Ya llegaste</> : <><Clock className="w-5 h-5" />Ya llegué</>}
          </Button>
        </div>
      </div>
    </div>
  )
}
