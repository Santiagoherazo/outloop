'use client'

import { useState } from 'react'
import { Plus, Trash2, Megaphone, Eye } from 'lucide-react'
import { Button, Input, Modal, Badge, Spinner, EmptyState } from '@outloop/ui'
import { useCurrentUser } from '@/lib/hooks/useAuth'
import { useMyVenue, useCampaigns, useCreateCampaign, useUpdateCampaign, useDeleteCampaign } from '@/lib/hooks/useDashboard'
import { QueryError } from '@/shared/components/QueryError'
import { ConfirmDialog } from '@/shared/components/ConfirmDialog'

export default function CampaignsPage() {
  const { userId } = useCurrentUser()
  const { data: venue } = useMyVenue(userId)
  const { data: campaigns = [], isLoading, isError, refetch } = useCampaigns(venue?.id)
  const createCampaign = useCreateCampaign(venue)
  const updateCampaign = useUpdateCampaign(venue?.id)
  const deleteCampaign = useDeleteCampaign(venue?.id)

  const [showNew, setShowNew] = useState(false)
  const [headline, setHeadline] = useState('')
  const [subheadline, setSubheadline] = useState('')
  const [endsAt, setEndsAt] = useState('')
  const [formError, setFormError] = useState('')
  const [confirmingDelete, setConfirmingDelete] = useState<string | null>(null)

  const resetForm = () => { setHeadline(''); setSubheadline(''); setEndsAt(''); setFormError('') }

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault()
    setFormError('')
    if (!endsAt) { setFormError('Elegí una fecha de fin'); return }
    createCampaign.mutate({
      headline,
      subheadline: subheadline.trim() || null,
      imageUrl: null,
      city: 'medellin',
      startsAt: new Date().toISOString(),
      endsAt: new Date(endsAt).toISOString(),
    }, {
      onSuccess: () => { setShowNew(false); resetForm() },
      onError: (err) => setFormError(err instanceof Error ? err.message : 'No se pudo crear'),
    })
  }

  if (venue && !venue.hasActiveSubscription) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-xl font-semibold text-mist-050">Publicidad</h1>
          <p className="text-sm text-mist-500 mt-0.5">Tarjetas patrocinadas en el feed del mapa de Outloop.</p>
        </div>
        <div className="bg-ink-900 rounded-2xl border border-ink-800 p-6 text-center">
          <Megaphone className="w-8 h-8 text-mist-500 mx-auto mb-3" />
          <p className="text-sm text-mist-300">Necesitás una suscripción activa para publicar anuncios.</p>
          <p className="text-xs text-mist-500 mt-1">Escríbenos por soporte para activarla.</p>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold text-mist-050">Publicidad</h1>
          <p className="text-sm text-mist-500 mt-0.5">Tarjetas patrocinadas en el feed del mapa.</p>
        </div>
        <Button onClick={() => setShowNew(true)} size="sm" className="gap-1.5">
          <Plus className="w-4 h-4" /> Nueva campaña
        </Button>
      </div>

      {isLoading && <div className="flex justify-center py-16"><Spinner size="lg" /></div>}
      {isError && <QueryError what="tus campañas" onRetry={refetch} />}

      {!isLoading && !isError && campaigns.length === 0 && (
        <EmptyState icon="📢" title="Sin campañas todavía" description="Creá tu primer anuncio patrocinado." />
      )}

      <div className="space-y-3">
        {campaigns.map((c) => {
          const expired = new Date(c.endsAt) < new Date()
          return (
            <div key={c.id} className="bg-ink-900 rounded-2xl border border-ink-800 p-4 flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <p className="text-sm font-medium text-mist-050">{c.headline}</p>
                  <Badge variant={expired ? 'default' : c.active ? 'success' : 'default'}>
                    {expired ? 'Vencida' : c.active ? 'Activa' : 'Pausada'}
                  </Badge>
                </div>
                {c.subheadline && <p className="text-xs text-mist-500 mt-1">{c.subheadline}</p>}
                <div className="flex items-center gap-3 mt-1.5">
                  <p className="text-[11px] text-mist-500 flex items-center gap-1"><Eye className="w-3 h-3" /> {c.impressions.toLocaleString('es-CO')} impresiones</p>
                  <p className="text-[11px] text-mist-500">Hasta {new Date(c.endsAt).toLocaleDateString('es-CO')}</p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {!expired && (
                  <button
                    onClick={() => updateCampaign.mutate({ id: c.id, updates: { active: !c.active } })}
                    className="text-xs font-medium text-mist-500 hover:text-brand-400 transition-colors"
                  >
                    {c.active ? 'Pausar' : 'Activar'}
                  </button>
                )}
                <button
                  onClick={() => setConfirmingDelete(c.id)}
                  aria-label="Borrar campaña"
                  className="p-1.5 rounded-lg hover:bg-ink-800 text-mist-500 hover:text-live-500 transition-colors"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )
        })}
      </div>

      <Modal open={showNew} onClose={() => { setShowNew(false); resetForm() }} title="Nueva campaña">
        <form onSubmit={handleCreate} className="space-y-4">
          <Input label="Titular" placeholder="20% off en tu primera visita" value={headline} onChange={e => setHeadline(e.target.value)} required maxLength={80} />
          <Input label="Subtítulo (opcional)" value={subheadline} onChange={e => setSubheadline(e.target.value)} maxLength={140} />
          <Input label="Corre hasta" type="date" value={endsAt} onChange={e => setEndsAt(e.target.value)} required />
          {formError && <p className="text-xs text-live-500">{formError}</p>}
          <Button type="submit" loading={createCampaign.isPending} fullWidth>Crear campaña</Button>
        </form>
      </Modal>

      {confirmingDelete && (
        <ConfirmDialog
          title="Borrar campaña"
          message="Esta acción no se puede deshacer."
          confirmLabel="Borrar"
          danger
          onConfirm={() => { deleteCampaign.mutate(confirmingDelete); setConfirmingDelete(null) }}
          onCancel={() => setConfirmingDelete(null)}
        />
      )}
    </div>
  )
}
