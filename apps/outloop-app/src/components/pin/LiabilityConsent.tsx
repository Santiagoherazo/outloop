'use client'

import { useState } from 'react'
import { LIABILITY_TEXT_SHORT, LIABILITY_TEXT_FULL } from '@/lib/legal'
import { ShieldCheck } from 'lucide-react'

interface LiabilityConsentProps {
  checked: boolean
  onChange: (checked: boolean) => void
}

/**
 * Checkbox de consentimiento de responsabilidad — reutilizado en el
 * flujo de crear (NewPinForm) y unirse a un pin (pin/[id]/page.tsx).
 * Es la contraparte de UI del trigger en
 * setup.sql / reset.sql (tabla plan_liability_acceptances): la base
 * de datos ya bloquea el insert
 * sin el registro correspondiente, esto solo hace que la persona lo
 * vea y lo confirme a propósito, no como letra chica.
 */
export function LiabilityConsent({ checked, onChange }: LiabilityConsentProps) {
  const [expanded, setExpanded] = useState(false)

  return (
    <div className="rounded-2xl border border-ink-700 bg-ink-950 p-3.5">
      <label className="flex items-start gap-2.5 cursor-pointer">
        <input
          type="checkbox"
          checked={checked}
          onChange={(e) => onChange(e.target.checked)}
          className="mt-0.5 w-4 h-4 rounded border-ink-700 accent-accent-500 shrink-0"
        />
        <span className="text-xs text-mist-300 leading-relaxed">
          <ShieldCheck className="w-3.5 h-3.5 inline -mt-0.5 mr-1 text-mist-500" />
          {LIABILITY_TEXT_SHORT}{' '}
          <button
            type="button"
            onClick={(e) => { e.preventDefault(); setExpanded(!expanded) }}
            className="text-accent-500 underline underline-offset-2"
          >
            {expanded ? 'Ver menos' : 'Leer más'}
          </button>
        </span>
      </label>

      {expanded && (
        <div className="mt-2.5 pl-6.5 space-y-1.5">
          {LIABILITY_TEXT_FULL.map((p, i) => (
            <p key={i} className="text-[11px] text-mist-500 leading-relaxed">{p}</p>
          ))}
        </div>
      )}
    </div>
  )
}
