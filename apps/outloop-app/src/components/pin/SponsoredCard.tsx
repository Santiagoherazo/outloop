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
      className={cn(
        'hero-surface relative w-full text-left overflow-hidden rounded-3xl border border-amber-400/30',
        'hover:border-amber-400/60 transition-all active:scale-[0.98]',
        compact ? 'h-40' : 'h-52',
        className
      )}
    >
      {campaign.image_url && (
        <img
          src={campaign.image_url}
          alt=""
          aria-hidden
          className="absolute inset-0 w-full h-full object-cover opacity-40"
        />
      )}

      {/* Etiqueta "Patrocinado" — nunca se oculta, es la regla de confianza */}
      <div className="absolute top-0 left-0 right-0 flex items-start justify-between p-3.5">
        <span className="inline-flex items-center gap-1 rounded-full bg-amber-400/15 text-amber-300 text-[11px] font-medium px-2.5 py-1">
          <Megaphone className="w-3 h-3" />
          Patrocinado
        </span>
      </div>

      <div className="absolute bottom-0 left-0 right-0 p-4 pt-10 bg-gradient-to-t from-black/75 via-black/25 to-transparent">
        <h3 className={cn('font-bold text-mist-050 leading-snug', compact ? 'text-base' : 'text-lg')}>
          {campaign.headline}
        </h3>
        {campaign.subheadline && !compact && (
          <p className="text-xs text-mist-300 mt-1 line-clamp-2">{campaign.subheadline}</p>
        )}
        {campaign.venue?.name && (
          <div className="flex items-center gap-1 text-xs text-mist-300 mt-2.5">
            <MapPin className="w-3 h-3" />
            <span className="truncate max-w-[160px]">{campaign.venue.name}</span>
          </div>
        )}
      </div>
    </button>
  )
}
