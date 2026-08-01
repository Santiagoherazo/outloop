'use client'

import { useMutation, useQueryClient } from '@tanstack/react-query'
import { createClient } from '@/lib/supabase/client'
import { Report, ReportReason } from '@/types'

interface CreateReportInput {
  targetId: string
  reason: ReportReason
  details?: string
  pinId?: string
}

// Códigos de error de Postgres/PostgREST que nos interesa distinguir
// para mostrar un mensaje útil en vez de "Error interno":
// 23505 = unique_violation (choca con reports_no_duplicate_pending,
//         ver setup.sql/reset.sql) — ya hay un reporte pendiente igual.
// 23514 = check_violation (choca con no_self_report) — te reportaste a
//         vos mismo, no debería poder pasar desde la UI pero por las dudas.
export function useCreateReport() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (input: CreateReportInput) => {
      const supabase = createClient()
      const { data: { user }, error: authErr } = await supabase.auth.getUser()
      if (authErr || !user) throw new Error('Debes iniciar sesión para reportar')

      if (user.id === input.targetId) {
        throw new Error('No podés reportarte a vos mismo')
      }

      const { data, error } = await supabase
        .from('reports')
        .insert({
          reporter_id: user.id,
          target_id: input.targetId,
          reason: input.reason,
          details: input.details?.trim() || null,
          pin_id: input.pinId ?? null,
          status: 'pending',
        })
        .select()
        .single()

      if (error) {
        if (error.code === '23505') {
          throw new Error('Ya tenés un reporte pendiente sobre esta persona por este motivo')
        }
        if (error.code === '23514') {
          throw new Error('No se pudo enviar el reporte')
        }
        throw new Error(error.message)
      }
      return data as Report
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['my-reports'] })
    },
  })
}
