'use client'

import { useState } from 'react'
import { X, Flag, CheckCircle2 } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { useCreateReport } from '@/lib/hooks/useReports'
import { ReportReason, REPORT_REASON_META } from '@/types'

const REASON_ORDER: ReportReason[] = [
  'harassment', 'safety_concern', 'inappropriate_content',
  'fake_profile', 'scam', 'spam', 'other',
]

const DETAILS_MAX = 1000

interface ReportModalProps {
  targetId: string
  targetName: string
  pinId?: string
  onClose: () => void
}

export function ReportModal({ targetId, targetName, pinId, onClose }: ReportModalProps) {
  const [reason, setReason] = useState<ReportReason | null>(null)
  const [details, setDetails] = useState('')
  const createReport = useCreateReport()

  const handleSubmit = () => {
    if (!reason) return
    createReport.mutate({ targetId, reason, details, pinId })
  }

  // Estado de éxito: confirmación simple, no hace falta seguir
  // mostrando el formulario. Se cierra sola o el usuario la cierra.
  if (createReport.isSuccess) {
    return (
      <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-end sm:items-center justify-center p-4">
        <div className="glass-strong rounded-3xl w-full max-w-sm p-6 flex flex-col items-center text-center animate-slide-up">
          <CheckCircle2 className="w-10 h-10 text-brand-400 mb-3" />
          <h2 className="text-base font-semibold text-mist-050">Reporte enviado</h2>
          <p className="text-sm text-mist-500 mt-1.5">
            Gracias por avisarnos. Nuestro equipo lo va a revisar lo antes posible.
          </p>
          <Button variant="secondary" size="md" onClick={onClose} className="w-full mt-5">
            Listo
          </Button>
        </div>
      </div>
    )
  }

  return (
    <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-end sm:items-center justify-center p-4">
      <div className="glass-strong rounded-3xl w-full max-w-sm max-h-[85vh] flex flex-col animate-slide-up">
        <div className="flex items-center justify-between p-5 border-b border-white/10">
          <div className="flex items-center gap-2">
            <Flag className="w-4 h-4 text-live-500" />
            <div>
              <h2 className="text-base font-semibold text-mist-050">Reportar</h2>
              <p className="text-xs text-mist-500 mt-0.5 truncate max-w-[220px]">{targetName}</p>
            </div>
          </div>
          <button onClick={onClose} aria-label="Cerrar" className="p-1.5 rounded-xl hover:bg-ink-800">
            <X className="w-5 h-5 text-mist-500" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          <div>
            <p className="text-xs font-semibold text-mist-500 uppercase tracking-wide mb-2">
              ¿Cuál es el motivo?
            </p>
            <div className="space-y-1.5">
              {REASON_ORDER.map((key) => {
                const meta = REPORT_REASON_META[key]
                const selected = reason === key
                return (
                  <button
                    key={key}
                    onClick={() => setReason(key)}
                    className={`w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-2xl text-left text-sm font-medium transition-colors ${
                      selected
                        ? 'bg-brand-500/15 border border-brand-400 text-mist-050'
                        : 'bg-ink-950 border border-ink-800 text-mist-300 hover:border-ink-700'
                    }`}
                  >
                    <span>{meta.emoji}</span>
                    <span className="flex-1">{meta.label}</span>
                  </button>
                )
              })}
            </div>
          </div>

          <div>
            <label className="text-xs font-semibold text-mist-500 uppercase tracking-wide mb-2 block">
              Detalles (opcional)
            </label>
            <textarea
              value={details}
              onChange={(e) => setDetails(e.target.value.slice(0, DETAILS_MAX))}
              placeholder="Contanos qué pasó — nos ayuda a revisarlo más rápido"
              rows={3}
              className="w-full bg-ink-950 border border-ink-800 rounded-2xl px-3.5 py-2.5 text-sm text-mist-050 placeholder:text-mist-500 focus:outline-none focus:border-brand-400 resize-none"
            />
            <p className="text-[11px] text-mist-500 mt-1 text-right">{details.length}/{DETAILS_MAX}</p>
          </div>

          {createReport.isError && (
            <p className="text-xs text-live-500 bg-live-500/10 rounded-xl px-3 py-2">
              {createReport.error instanceof Error ? createReport.error.message : 'No se pudo enviar el reporte'}
            </p>
          )}
        </div>

        <div className="p-4 border-t border-white/10 space-y-2">
          <Button
            variant="danger"
            size="md"
            fullWidth
            disabled={!reason}
            loading={createReport.isPending}
            onClick={handleSubmit}
          >
            Enviar reporte
          </Button>
          <Button variant="ghost" size="md" fullWidth onClick={onClose}>
            Cancelar
          </Button>
        </div>
      </div>
    </div>
  )
}
