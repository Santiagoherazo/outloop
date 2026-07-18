'use client'

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { createClient } from '@/lib/supabase/client'
import { SupportTicket, SupportTicketType } from '@/types'

export function useMySupportTickets(userId?: string) {
  return useQuery({
    queryKey: ['support-tickets', userId],
    enabled: !!userId,
    queryFn: async (): Promise<SupportTicket[]> => {
      const supabase = createClient()
      const { data, error } = await supabase
        .from('support_tickets')
        .select('*')
        .eq('user_id', userId!)
        .order('created_at', { ascending: false })

      if (error) throw error
      return (data ?? []) as SupportTicket[]
    },
    staleTime: 30_000,
  })
}

interface CreateTicketInput {
  type: SupportTicketType
  subject: string
  message: string
}

export function useCreateSupportTicket() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (input: CreateTicketInput) => {
      const supabase = createClient()
      const { data: { user }, error: authErr } = await supabase.auth.getUser()
      if (authErr || !user) throw new Error('Debes iniciar sesión para contactar a soporte')

      const { data, error } = await supabase
        .from('support_tickets')
        .insert({
          user_id: user.id,
          type: input.type,
          subject: input.subject,
          message: input.message,
          status: 'open',
        })
        .select()
        .single()

      if (error) throw new Error(error.message)
      return data as SupportTicket
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['support-tickets'] })
    },
  })
}
