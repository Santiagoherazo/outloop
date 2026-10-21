'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { ChevronDown, MapPin, Search, Users, Home as HomeIcon, ArrowRight, Sparkles } from 'lucide-react'
import { usePins } from '@/lib/hooks/usePins'
import { useCurrentUser } from '@/lib/hooks/useAuth'
import { useModules } from '@/lib/hooks/useModules'
import { useCities } from '@/lib/hooks/useCities'
import { useAdCampaigns, interleaveSponsored } from '@/lib/hooks/useAdCampaigns'
import { useFriendRequests, usePinInvites } from '@/lib/hooks/useFriends'
import { useCityStore } from '@/lib/stores'
import { useGeolocation } from '@/lib/hooks/useGeolocation'
import { useCityDetection } from '@/lib/hooks/useCityDetection'
import { CategoryFilter } from '@/components/ui/CategoryBadge'
import { PinCard } from '@/components/pin/PinCard'
import { SponsoredCard } from '@/components/pin/SponsoredCard'
import { StoriesBar } from '@/components/friends/Stories'
import { BottomNav } from '@/components/ui/BottomNav'
import { CityChangePrompt } from '@/components/map/CityChangePrompt'
import { FeatureBoundary } from '@/shared/components/FeatureBoundary'
import { QueryError } from '@/shared/components/QueryError'
import { NewPinForm } from '@/components/pin/NewPinForm'
import { useMapStore } from '@/lib/stores'
import type { Pin } from '@/types'

/**
 * "Ahora" — la pantalla de entrada. Responde a una sola pregunta: ¿qué hay
 * para hacer ya, cerca de mí? Ordena lo que está por acabarse primero
 * (los planes viven 1 h, 3 h u hoy) y deja el mapa a un toque.
 */
export default function HomePage() {
  useGeolocation()
  useCityDetection()

  const { userId, profile } = useCurrentUser()
  const activeCityKey = useCityStore((s) => s.activeCityKey)
  const { data: cities = [] } = useCities()
  const { isEnabled, getModule } = useModules()
  const { selectedCategory, setSelectedCategory, showNewPinModal, setShowNewPinModal, setNewPinCoords } = useMapStore()
  const [query, setQuery] = useState('')

  const { data: pins = [], isLoading, isError, refetch } = usePins(selectedCategory, activeCityKey)
  const { data: campaigns = [] } = useAdCampaigns(activeCityKey ?? undefined)
  const { data: friendRequests = [] } = useFriendRequests(userId ?? undefined)
  const { data: pinInvites = [] } = usePinInvites(userId ?? undefined)
  const notifCount = friendRequests.length + pinInvites.length

  const cityName = cities.find((c) => c.key === activeCityKey)?.name ?? 'Medellín'
  const firstName = profile?.display_name?.split(' ')[0]

  const isVip = !!profile?.pro_until && new Date(profile.pro_until) > new Date()
  const adModuleOn = isEnabled('advertising')
  const rotationEvery = (getModule('advertising')?.config?.rotation_every as number | undefined) ?? 4

  const { hero, rest } = useMemo(() => {
    const q = query.trim().toLowerCase()
    const filtered = pins.filter((p: Pin) =>
      !q || [p.title, p.description, p.venue_name, p.meeting_point].some((f) => f?.toLowerCase().includes(q))
    )
    // Lo que se acaba antes va primero; los llenos al final.
    const sorted = [...filtered].sort((a, b) => {
      const fullA = (a.member_count ?? 0) >= a.max_members ? 1 : 0
      const fullB = (b.member_count ?? 0) >= b.max_members ? 1 : 0
      if (fullA !== fullB) return fullA - fullB
      return new Date(a.expires_at).getTime() - new Date(b.expires_at).getTime()
    })
    return { hero: sorted[0], rest: sorted.slice(1) }
  }, [pins, query])

  const feed = interleaveSponsored(rest, campaigns, rotationEvery, isVip || !adModuleOn)

  return (
    <div className="aurora min-h-screen pb-36">
      <header className="flex items-center justify-between px-5 pt-[max(1.5rem,env(safe-area-inset-top))] pr-[72px]">
        <div className="glass flex items-center gap-2 h-11 pl-3 pr-3.5 rounded-full text-[13.5px] font-semibold text-mist-050">
          <MapPin className="w-4 h-4 text-brand-500" />
          {cityName}
          <ChevronDown className="w-3.5 h-3.5 text-mist-300" />
        </div>
      </header>

      <section className="px-5 pt-5">
        {firstName && <p className="text-sm font-semibold text-mist-300">Hola, {firstName}</p>}
        <h1 className="text-[31px] leading-[1.1] font-bold tracking-tight text-mist-050 mt-0.5">
          ¿Qué hacemos <span className="text-grad">ahora</span>?
        </h1>
      </section>

      <div className="px-5 pt-4">
        <label className="glass flex items-center gap-2.5 h-14 px-[18px] rounded-full focus-within:border-brand-500/60">
          <Search className="w-[19px] h-[19px] text-mist-300 flex-shrink-0" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar un plan o un lugar"
            aria-label="Buscar un plan o un lugar"
            className="flex-1 min-w-0 bg-transparent text-[14.5px] text-mist-050 placeholder:text-mist-500 outline-none"
          />
        </label>
      </div>

      {userId && profile && isEnabled('stories') && (
        <FeatureBoundary name="home-stories">
          <div className="pt-2">
            <StoriesBar myUserId={userId} myProfile={profile} />
          </div>
        </FeatureBoundary>
      )}

      <div className="px-5 pt-3">
        <CategoryFilter selected={selectedCategory} onChange={(c) => setSelectedCategory(c)} />
      </div>

      {isError && (
        <div className="px-5 pt-4">
          <QueryError what="los outloops cercanos" onRetry={refetch} compact />
        </div>
      )}

      {isLoading && (
        <div className="px-5 pt-6 space-y-3">
          <div className="h-[300px] rounded-[30px] bg-white/5 animate-pulse" />
          {[1, 2].map((i) => <div key={i} className="h-[88px] rounded-3xl bg-white/5 animate-pulse" />)}
        </div>
      )}

      {!isLoading && !isError && !hero && (
        <div className="px-5 pt-10 text-center">
          <div className="mx-auto w-14 h-14 rounded-full bg-white/5 flex items-center justify-center mb-3">
            <Sparkles className="w-6 h-6 text-brand-500" />
          </div>
          <p className="font-display text-lg font-semibold text-mist-050">
            {query ? 'Nada coincide con tu búsqueda' : 'Todavía no hay planes cerca'}
          </p>
          <p className="text-sm text-mist-300 mt-1">
            {query ? 'Prueba con otra palabra.' : 'Sé la primera persona en crear uno con el botón +.'}
          </p>
        </div>
      )}

      {hero && (
        <section className="pt-6">
          <div className="flex items-baseline justify-between px-5 pb-3">
            <h2 className="text-xl font-semibold text-mist-050">Se acaba pronto</h2>
            <Link href="/map" className="min-h-11 flex items-center text-[13px] font-bold text-brand-500">Ver en el mapa</Link>
          </div>
          <div className="px-5"><PinCard pin={hero} variant="hero" /></div>
        </section>
      )}

      {feed.length > 0 && (
        <section className="pt-7">
          <h2 className="px-5 pb-3 text-xl font-semibold text-mist-050">Cerca de ti</h2>
          <div className="px-5 space-y-2.5">
            {feed.map((item) =>
              item.kind === 'pin'
                ? <PinCard key={item.data.id} pin={item.data} variant="row" />
                : <SponsoredCard key={`ad-${item.data.id}`} campaign={item.data} />
            )}
          </div>
        </section>
      )}

      {(isEnabled('communities') || isEnabled('real_estate')) && (
        <section className="pt-8 px-5">
          <h2 className="pb-3 text-xl font-semibold text-mist-050">Más allá de un plan</h2>
          <div className="grid grid-cols-2 gap-3">
            {isEnabled('communities') && (
              <Link href="/communities" className="glass rounded-3xl p-4 active:scale-[0.98] transition-transform">
                <span className="w-10 h-10 rounded-2xl bg-brand-500/15 text-brand-500 flex items-center justify-center"><Users className="w-5 h-5" /></span>
                <span className="block font-display font-semibold text-mist-050 mt-3">Comunidades</span>
                <span className="flex items-center gap-1 text-xs text-mist-300 mt-0.5">Grupos por afinidad <ArrowRight className="w-3 h-3" /></span>
              </Link>
            )}
            {isEnabled('real_estate') && (
              <Link href="/properties" className="glass rounded-3xl p-4 active:scale-[0.98] transition-transform">
                <span className="w-10 h-10 rounded-2xl bg-accent-500/15 text-accent-400 flex items-center justify-center"><HomeIcon className="w-5 h-5" /></span>
                <span className="block font-display font-semibold text-mist-050 mt-3">Inmuebles</span>
                <span className="flex items-center gap-1 text-xs text-mist-300 mt-0.5">Arriendo y venta <ArrowRight className="w-3 h-3" /></span>
              </Link>
            )}
          </div>
        </section>
      )}

      <FeatureBoundary name="bottom-nav">
        <BottomNav notifCount={notifCount} />
      </FeatureBoundary>
      <CityChangePrompt />

      {showNewPinModal && (
        <NewPinForm onClose={() => { setShowNewPinModal(false); setNewPinCoords(null) }} />
      )}
    </div>
  )
}
