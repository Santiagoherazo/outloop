'use client'

import { useState } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import { Button, Input, Modal, Badge, Spinner, EmptyState } from '@outloop/ui'
import { useCurrentUser } from '@/lib/hooks/useAuth'
import {
  useMyVenue, usePromotions, useCreatePromotion, useUpdatePromotion, useDeletePromotion,
} from '@/lib/hooks/useDashboard'
import { QueryError } from '@/shared/components/QueryError'
import { ConfirmDialog } from '@/shared/components/ConfirmDialog'

export default function PromotionsPage() {
  const { userId } = useCurrentUser()
  const { data: venue } = useMyVenue(userId)
  const { data: promotions = [], isLoading, isError, refetch } = usePromotions(venue?.id)
  const createPromo = useCreatePromotion(venue?.id)
  const updatePromo = useUpdatePromotion(venue?.id)
  const deletePromo = useDeletePromotion(venue?.id)

  const [showNew, setShowNew] = useState(false)
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [discountPct, setDiscountPct] = useState('')
  const [endsAt, setEndsAt] = useState('')
  const [formError, setFormError] = useState('')
  const [confirmingDelete, setConfirmingDelete] = useState<string | null>(null)

  const resetForm = () => { setTitle(''); setDescription(''); setDiscountPct(''); setEndsAt(''); setFormError('') }

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault()
    setFormError('')
    createPromo.mutate({
      title,
      description: description.trim() || null,
      discountPct: discountPct ? Number(discountPct) : null,
      startsAt: new Date().toISOString(),
      endsAt: endsAt ? new Date(endsAt).toISOString() : null,
      createdBy: userId as string,
    }, {
      onSuccess: () => { setShowNew(false); resetForm() },
      onError: (err) => setFormError(err instanceof Error ? err.message : 'No se pudo crear'),
    })
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold text-mist-050">Promociones</h1>
          <p className="text-sm text-mist-500 mt-0.5">Beneficios que ven los usuarios de Outloop.</p>
        </div>
        <Button onClick={() => setShowNew(true)} size="sm" className="gap-1.5">
          <Plus className="w-4 h-4" /> Nueva
        </Button>
      </div>

      {isLoading && <div className="flex justify-center py-16"><Spinner size="lg" /></div>}
      {isError && <QueryError what="tus promociones" onRetry={refetch} />}

      {!isLoading && !isError && promotions.length === 0 && (
        <EmptyState icon="🏷️" title="Sin promociones todavía" description="Creá la primera para que la vean los usuarios de Outloop." />
      )}

      <div className="space-y-3">
        {promotions.map((promo) => (
          <div key={promo.id} className="bg-ink-900 rounded-2xl border border-ink-800 p-4 flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <p className="text-sm font-medium text-mist-050">{promo.title}</p>
                <Badge variant={promo.active ? 'success' : 'default'}>{promo.active ? 'Activa' : 'Pausada'}</Badge>
                {promo.discountPct !== null && <Badge variant="info">{promo.discountPct}% off</Badge>}
              </div>
              {promo.description && <p className="text-xs text-mist-500 mt-1">{promo.description}</p>}
              {promo.endsAt && (
                <p className="text-[11px] text-mist-500 mt-1">Vence {new Date(promo.endsAt).toLocaleDateString('es-CO')}</p>
              )}
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                onClick={() => updatePromo.mutate({ id: promo.id, updates: { active: !promo.active } })}
                className="text-xs font-medium text-mist-500 hover:text-brand-400 transition-colors"
              >
                {promo.active ? 'Pausar' : 'Activar'}
              </button>
              <button
                onClick={() => setConfirmingDelete(promo.id)}
                aria-label="Borrar promoción"
                className="p-1.5 rounded-lg hover:bg-ink-800 text-mist-500 hover:text-live-500 transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        ))}
      </div>

      <Modal open={showNew} onClose={() => { setShowNew(false); resetForm() }} title="Nueva promoción">
        <form onSubmit={handleCreate} className="space-y-4">
          <Input label="Título" placeholder="2x1 los martes" value={title} onChange={e => setTitle(e.target.value)} required />
          <Input label="Descripción (opcional)" value={description} onChange={e => setDescription(e.target.value)} />
          <div className="grid grid-cols-2 gap-3">
            <Input label="Descuento % (opcional)" type="number" min={0} max={100} value={discountPct} onChange={e => setDiscountPct(e.target.value)} />
            <Input label="Vence (opcional)" type="date" value={endsAt} onChange={e => setEndsAt(e.target.value)} />
          </div>
          {formError && <p className="text-xs text-live-500">{formError}</p>}
          <Button type="submit" loading={createPromo.isPending} fullWidth>Crear promoción</Button>
        </form>
      </Modal>

      {confirmingDelete && (
        <ConfirmDialog
          title="Borrar promoción"
          message="Esta acción no se puede deshacer."
          confirmLabel="Borrar"
          danger
          onConfirm={() => { deletePromo.mutate(confirmingDelete); setConfirmingDelete(null) }}
          onCancel={() => setConfirmingDelete(null)}
        />
      )}
    </div>
  )
}
