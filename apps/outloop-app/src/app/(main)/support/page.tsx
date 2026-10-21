'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { ArrowLeft, Send, CheckCircle2, Lock } from 'lucide-react'
import { useCurrentUser } from '@/lib/hooks/useAuth'
import { useMySupportTickets, useCreateSupportTicket } from '@/lib/hooks/useSupport'
import { useModules } from '@/lib/hooks/useModules'
import { SUPPORT_TYPE_META, SupportTicketType, SupportTicketStatus } from '@/types'
import { cn } from '@/lib/utils'

const STATUS_LABEL: Record<SupportTicketStatus, { label: string; className: string }> = {
  open:        { label: 'Enviado', className: 'text-mist-500 bg-ink-800' },
  in_progress: { label: 'En revisión', className: 'text-amber-400 bg-amber-400/10' },
  resolved:    { label: 'Resuelto', className: 'text-brand-400 bg-brand-500/10' },
  closed:      { label: 'Cerrado', className: 'text-mist-500 bg-ink-800' },
}

export default function SupportPage() {
  const router = useRouter()
  const { userId } = useCurrentUser()
  const { isEnabled, isLoading: modulesLoading } = useModules()
  const { data: tickets = [] } = useMySupportTickets(userId ?? undefined)
  const createTicket = useCreateSupportTicket()

  const [type, setType] = useState<SupportTicketType>('suggestion')
  const [subject, setSubject] = useState('')
  const [message, setMessage] = useState('')
  const [sent, setSent] = useState(false)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!subject.trim() || !message.trim()) return
    await createTicket.mutateAsync({ type, subject: subject.trim(), message: message.trim() })
    setSubject('')
    setMessage('')
    setSent(true)
    setTimeout(() => setSent(false), 3000)
  }

  // No basta con esconder el link desde /profile — alguien podía
  // entrar directo por URL con el módulo apagado y el formulario
  // seguía funcionando igual. Mientras carga el estado del módulo no
  // mostramos nada todavía (evita el parpadeo "disponible → bloqueado").
  if (!modulesLoading && !isEnabled('support')) {
    return (
      <div className="flex flex-col items-center justify-center min-h-screen aurora text-center p-8">
        <div className="w-14 h-14 mx-auto mb-3 rounded-full glass flex items-center justify-center text-accent-400"><Lock className="w-6 h-6" /></div>
        <p className="text-sm font-medium text-mist-300">Soporte no está disponible en este momento</p>
        <button onClick={() => router.back()} className="mt-4 text-sm text-accent-500 font-medium">
          Volver
        </button>
      </div>
    )
  }

  return (
    <div className="relative min-h-screen aurora overflow-hidden">
      <div className="pointer-events-none absolute -z-10 -top-24 left-1/2 -translate-x-1/2 w-[32rem] h-[32rem] rounded-full bg-cyan-500/10 blur-[110px]" />

      <div className="bg-ink-900/90 backdrop-blur-md border-b border-white/10 sticky top-0 z-10">
        <div className="flex items-center gap-3 px-4 py-3">
          <button onClick={() => router.back()} className="p-2 -ml-2 rounded-xl hover:bg-ink-800">
            <ArrowLeft className="w-5 h-5 text-mist-300" />
          </button>
          <div>
            <h1 className="text-base font-semibold text-mist-050">Soporte</h1>
            <p className="text-xs text-mist-500">Contáctanos o cuéntanos qué mejorar</p>
          </div>
        </div>
      </div>

      <div className="p-4 space-y-5 max-w-md mx-auto pb-16">

        {/* Formulario */}
        <form onSubmit={handleSubmit} className="bg-ink-900/80 backdrop-blur-sm border border-ink-700 rounded-[1.75rem] p-5 space-y-4">
          <div>
            <label className="block text-xs font-semibold text-mist-500 uppercase tracking-wide mb-2">
              ¿De qué se trata?
            </label>
            <div className="grid grid-cols-2 gap-2">
              {(Object.entries(SUPPORT_TYPE_META) as [SupportTicketType, typeof SUPPORT_TYPE_META[SupportTicketType]][]).map(([key, meta]) => (
                <button
                  type="button"
                  key={key}
                  onClick={() => setType(key)}
                  className={cn(
                    'flex items-center gap-2 p-3 rounded-2xl border text-sm font-medium transition-colors text-left',
                    type === key
                      ? 'border-brand-500 bg-brand-500/10 text-mist-050'
                      : 'border-ink-700 bg-ink-800 text-mist-300 hover:border-mist-500'
                  )}
                >
                  <span>{meta.emoji}</span>
                  <span className="truncate">{meta.label}</span>
                </button>
              ))}
            </div>
          </div>

          <input
            type="text"
            required
            placeholder="Asunto"
            value={subject}
            onChange={e => setSubject(e.target.value)}
            maxLength={120}
            className="w-full px-4 py-3 rounded-2xl bg-ink-800 border border-ink-700 text-mist-050 placeholder:text-mist-500 text-sm focus:outline-none focus:ring-2 focus:ring-accent-500 focus:border-transparent"
          />

          <textarea
            required
            placeholder="Cuéntanos con detalle…"
            value={message}
            onChange={e => setMessage(e.target.value)}
            rows={5}
            maxLength={2000}
            className="w-full px-4 py-3 rounded-2xl bg-ink-800 border border-ink-700 text-mist-050 placeholder:text-mist-500 text-sm resize-none focus:outline-none focus:ring-2 focus:ring-accent-500 focus:border-transparent"
          />

          {createTicket.isError && (
            <p className="text-xs text-live-500">{(createTicket.error as Error).message}</p>
          )}

          <button
            type="submit"
            disabled={createTicket.isPending || !subject.trim() || !message.trim()}
            className="w-full h-12 rounded-full bg-accent-500 text-ink-950 font-semibold text-sm flex items-center justify-center gap-2 hover:bg-accent-400 disabled:opacity-40 transition-colors shadow-lg shadow-accent-500/20"
          >
            {sent ? <><CheckCircle2 className="w-4 h-4" /> Enviado</> : <><Send className="w-4 h-4" /> Enviar a soporte</>}
          </button>
        </form>

        {/* Historial */}
        {tickets.length > 0 && (
          <div>
            <p className="text-xs font-semibold text-mist-500 uppercase tracking-wide mb-2 px-1">
              Tus mensajes anteriores
            </p>
            <div className="space-y-2">
              {tickets.map(ticket => (
                <div key={ticket.id} className="bg-ink-900/80 backdrop-blur-sm border border-ink-700 rounded-[1.5rem] p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-mist-050 truncate">
                        {SUPPORT_TYPE_META[ticket.type].emoji} {ticket.subject}
                      </p>
                      <p className="text-xs text-mist-500 mt-1 line-clamp-2">{ticket.message}</p>
                    </div>
                    <span className={cn('text-[10px] font-semibold px-2.5 py-1 rounded-full shrink-0', STATUS_LABEL[ticket.status].className)}>
                      {STATUS_LABEL[ticket.status].label}
                    </span>
                  </div>
                  {ticket.admin_response && (
                    <div className="mt-3 pt-3 border-t border-white/10">
                      <p className="text-[10px] font-semibold text-cyan-400 uppercase tracking-wide mb-1">Respuesta de Outloop</p>
                      <p className="text-xs text-mist-300">{ticket.admin_response}</p>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
