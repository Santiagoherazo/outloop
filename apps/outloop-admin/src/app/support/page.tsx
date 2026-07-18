'use client'

import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { ChevronLeft, ChevronRight, Send } from 'lucide-react'
import { Badge, Avatar, Button, Spinner, EmptyState } from '@outloop/ui'
import { createClient } from '@/shared/supabase/client'

type TicketStatus = 'open' | 'in_progress' | 'resolved' | 'closed'
type TicketType = 'bug' | 'suggestion' | 'complaint' | 'account' | 'other'

interface Ticket {
  id: string
  user_id: string
  type: TicketType
  subject: string
  message: string
  status: TicketStatus
  admin_response: string | null
  resolved_at: string | null
  created_at: string
  user: { id: string; display_name: string; avatar_url: string | null } | null
}

const STATUS_FILTER: { value: TicketStatus | ''; label: string }[] = [
  { value: '', label: 'Todos' },
  { value: 'open', label: 'Abiertos' },
  { value: 'in_progress', label: 'En revisión' },
  { value: 'resolved', label: 'Resueltos' },
  { value: 'closed', label: 'Cerrados' },
]

const STATUS_VARIANT: Record<TicketStatus, 'danger' | 'warning' | 'success' | 'default'> = {
  open: 'danger',
  in_progress: 'warning',
  resolved: 'success',
  closed: 'default',
}

const TYPE_EMOJI: Record<TicketType, string> = {
  bug: '🐛', suggestion: '💡', complaint: '⚠️', account: '👤', other: '💬',
}

export default function SupportAdminPage() {
  const qc = useQueryClient()
  const [page, setPage] = useState(1)
  const [status, setStatus] = useState<TicketStatus | ''>('open')
  const [replying, setReplying] = useState<string | null>(null)
  const [responseText, setResponseText] = useState('')
  const LIMIT = 20

  const { data, isLoading } = useQuery({
    queryKey: ['admin', 'support-tickets', page, status],
    queryFn: async () => {
      const supabase = createClient()
      let query = supabase
        .from('support_tickets')
        .select(`
          id, user_id, type, subject, message, status, admin_response, resolved_at, created_at,
          user:profiles!support_tickets_user_id_fkey(id, display_name, avatar_url)
        `, { count: 'exact' })
        .order('created_at', { ascending: false })
        .range((page - 1) * LIMIT, page * LIMIT - 1)

      if (status) query = query.eq('status', status)

      const { data, count, error } = await query
      if (error) throw new Error(error.message)
      return { data: data as unknown as Ticket[], total: count ?? 0 }
    },
    placeholderData: (p) => p,
  })

  const respond = useMutation({
    mutationFn: async ({ id, response, newStatus }: { id: string; response: string; newStatus: TicketStatus }) => {
      const supabase = createClient()
      const { error } = await supabase
        .from('support_tickets')
        .update({
          admin_response: response,
          status: newStatus,
          resolved_at: newStatus === 'resolved' ? new Date().toISOString() : null,
        })
        .eq('id', id)
      if (error) throw new Error(error.message)
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin', 'support-tickets'] })
      setReplying(null)
      setResponseText('')
    },
  })

  const setStatusOnly = useMutation({
    mutationFn: async ({ id, newStatus }: { id: string; newStatus: TicketStatus }) => {
      const supabase = createClient()
      const { error } = await supabase.from('support_tickets').update({ status: newStatus }).eq('id', id)
      if (error) throw new Error(error.message)
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin', 'support-tickets'] }),
  })

  const totalPages = Math.ceil((data?.total ?? 0) / LIMIT)

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-bold text-mist-050">Soporte</h1>
          <p className="text-sm text-mist-500 mt-0.5">
            {data?.total.toLocaleString('es-CO') ?? '—'} tickets en total
          </p>
        </div>
        <div className="flex gap-2 flex-wrap">
          {STATUS_FILTER.map(({ value, label }) => (
            <button
              key={label}
              onClick={() => { setStatus(value); setPage(1) }}
              className={`px-3 py-1.5 rounded-xl text-xs font-medium transition-colors ${
                status === value
                  ? 'bg-brand-500 text-white'
                  : 'bg-ink-900 border border-ink-700 text-mist-300 hover:border-brand-400'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-3">
        {isLoading ? (
          <div className="py-20"><Spinner /></div>
        ) : !data?.data.length ? (
          <div className="bg-ink-900 rounded-[1.75rem] border border-ink-700">
            <EmptyState icon="💬" title="Sin tickets" description="No hay tickets de soporte con este filtro" />
          </div>
        ) : (
          data.data.map((ticket) => (
            <div key={ticket.id} className="bg-ink-900 rounded-[1.75rem] border border-ink-700 p-5">
              <div className="flex items-start justify-between gap-4 flex-wrap">
                <div className="flex items-start gap-3 min-w-0">
                  {ticket.user && (
                    <Avatar src={ticket.user.avatar_url} displayName={ticket.user.display_name} size="sm" />
                  )}
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-mist-050">
                      {TYPE_EMOJI[ticket.type]} {ticket.subject}
                    </p>
                    <p className="text-xs text-mist-500 mt-0.5">
                      {ticket.user?.display_name ?? 'Usuario eliminado'} ·{' '}
                      {new Date(ticket.created_at).toLocaleDateString('es-CO', { day: '2-digit', month: 'short', year: 'numeric' })}
                    </p>
                    <p className="text-sm text-mist-300 mt-2 whitespace-pre-wrap">{ticket.message}</p>
                  </div>
                </div>
                <Badge variant={STATUS_VARIANT[ticket.status]}>
                  {ticket.status === 'open' ? 'Abierto'
                    : ticket.status === 'in_progress' ? 'En revisión'
                    : ticket.status === 'resolved' ? 'Resuelto' : 'Cerrado'}
                </Badge>
              </div>

              {ticket.admin_response && (
                <div className="mt-4 ml-11 p-3 rounded-2xl bg-brand-500/10 border border-brand-500/20">
                  <p className="text-[10px] font-semibold text-brand-400 uppercase tracking-wide mb-1">Tu respuesta</p>
                  <p className="text-xs text-mist-300">{ticket.admin_response}</p>
                </div>
              )}

              <div className="mt-4 ml-11 flex items-center gap-2 flex-wrap">
                {replying === ticket.id ? (
                  <div className="w-full space-y-2">
                    <textarea
                      autoFocus
                      value={responseText}
                      onChange={e => setResponseText(e.target.value)}
                      placeholder="Escribe una respuesta para el usuario…"
                      rows={3}
                      className="w-full px-3.5 py-2.5 rounded-2xl bg-ink-800 border border-ink-700 text-mist-050 placeholder-mist-500 text-sm resize-none focus:outline-none focus:ring-2 focus:ring-brand-400"
                    />
                    <div className="flex gap-2">
                      <Button
                        size="sm"
                        disabled={!responseText.trim() || respond.isPending}
                        onClick={() => respond.mutate({ id: ticket.id, response: responseText.trim(), newStatus: 'resolved' })}
                      >
                        <Send className="w-3.5 h-3.5" /> Enviar y marcar resuelto
                      </Button>
                      <Button size="sm" variant="secondary" onClick={() => { setReplying(null); setResponseText('') }}>
                        Cancelar
                      </Button>
                    </div>
                  </div>
                ) : (
                  <>
                    <Button size="sm" variant="secondary" onClick={() => { setReplying(ticket.id); setResponseText(ticket.admin_response ?? '') }}>
                      Responder
                    </Button>
                    {ticket.status === 'open' && (
                      <Button size="sm" variant="ghost" onClick={() => setStatusOnly.mutate({ id: ticket.id, newStatus: 'in_progress' })}>
                        Marcar en revisión
                      </Button>
                    )}
                    {ticket.status !== 'closed' && (
                      <Button size="sm" variant="ghost" className="text-mist-500" onClick={() => setStatusOnly.mutate({ id: ticket.id, newStatus: 'closed' })}>
                        Cerrar sin responder
                      </Button>
                    )}
                  </>
                )}
              </div>
            </div>
          ))
        )}
      </div>

      {totalPages > 1 && (
        <div className="flex items-center justify-between">
          <p className="text-sm text-mist-500">Página {page} de {totalPages} · {data?.total} tickets</p>
          <div className="flex gap-2">
            <Button variant="secondary" size="sm" onClick={() => setPage(p => Math.max(1, p - 1))} disabled={page === 1}>
              <ChevronLeft className="w-4 h-4" />
            </Button>
            <Button variant="secondary" size="sm" onClick={() => setPage(p => p + 1)} disabled={page >= totalPages}>
              <ChevronRight className="w-4 h-4" />
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}
