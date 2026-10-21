'use client'

import { AdCampaign } from '@/types'
import { cn } from '@/lib/utils'
import { Megaphone, MapPin } from 'lucide-react'
import { useRouter } from 'next/navigation'

interface SponsoredCardProps {
  campaign: AdCampaign
  compact?: boolean
  className?: string
}

/**
 * Tarjeta patrocinada — exclusiva para aliados ya verificados (nunca
 * marcas externas, ver MODELO_DE_NEGOCIO.md). Visualmente hermana de
 * `PinCard` para que no se sienta ajena al feed, pero con la etiqueta
 * "Patrocinado" siempre visible: la idea nunca es camuflarla como un
 * plan orgánico, solo que no rompa el ritmo visual del scroll.
 *
 * Nunca navega fuera de la app: `link_type` siempre apunta a un pin,
 * una Experience, o el perfil del venue — todo contenido real dentro
 * de Outloop.
 */
export function SponsoredCard({ campaign, compact = false, className }: SponsoredCardProps) {
  const router = useRouter()

  const go = () => {
    if (campaign.link_type === 'pin' && campaign.link_pin_id) {
      router.push(`/pin/${campaign.link_pin_id}`)
    } else if (campaign.link_type === 'experience' && campaign.link_experience_id) {
      router.push(`/experiences/${campaign.link_experience_id}`)
    } else {
      router.push(`/venues/${campaign.venue_id}`)
    }
  }

  return (
    <button
      onClick={go}
      aria-label={`Patrocinado: ${campaign.headline}`}
      className={cn(
        'relative w-full text-left flex items-center gap-3.5 p-2.5 pr-3.5 rounded-3xl overflow-hidden',
        'bg-gradient-to-r from-ember-500/15 to-white/5 border border-ember-500/40',
        'hover:border-ember-500/70 transition-all active:scale-[0.98]',
        className
      )}
    >
      <span className="w-[68px] h-[68px] rounded-[20px] flex-shrink-0 overflow-hidden bg-gradient-to-br from-[#4a2a14] to-ink-950 flex items-center justify-center text-ember-400">
        {campaign.image_url ? (
          <img src={campaign.image_url} alt="" aria-hidden className="w-full h-full object-cover" />
        ) : (
          <Megaphone className="w-6 h-6" />
        )}
      </span>
      <span className="flex-1 min-w-0">
        {/* Etiqueta "Patrocinado" — nunca se oculta, es la regla de confianza */}
        <span className="inline-flex items-center gap-1.5 h-[22px] px-2.5 rounded-full bg-ember-500/20 text-ember-400 text-[11px] font-extrabold tracking-wide">
          <Megaphone className="w-3 h-3" />
          PATROCINADO
        </span>
        <span className="block font-display font-semibold text-base text-mist-050 mt-1 leading-snug line-clamp-2">
          {campaign.headline}
        </span>
        {(campaign.subheadline || campaign.venue?.name) && (
          <span className="flex items-center gap-1 text-[12.5px] text-mist-300 mt-0.5">
            <MapPin className="w-3 h-3 flex-shrink-0" />
            <span className="truncate">{campaign.venue?.name ?? campaign.subheadline}</span>
          </span>
        )}
      </span>
    </button>
  )
}
