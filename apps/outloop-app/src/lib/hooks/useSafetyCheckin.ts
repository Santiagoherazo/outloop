'use client'

import { useMutation } from '@tanstack/react-query'
import { createClient } from '@/lib/supabase/client'

/**
 * Mismo patrón que "Date Check-In" de Tinder/Match: avisarle a un
 * amigo cuándo/dónde/con quién es un plan al que te uniste. Toda la
 * validación (sos miembro activo del pin, el destinatario es tu amigo
 * aceptado) vive en la función de Postgres — acá solo se llama al RPC.
 */
export function useSafetyCheckin() {
  return useMutation({
    mutationFn: async ({ pinId, contactId, message }: { pinId: string; contactId: string; message?: string }) => {
      const supabase = createClient()
      const { data, error } = await supabase.rpc('create_safety_checkin', {
        p_pin_id: pinId,
        p_contact_id: contactId,
        p_message: message ?? null,
      })
      if (error) throw new Error(error.message)
      return data as string
    },
  })
}
