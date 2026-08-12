'use client'

import { useMemo, useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import {
  Megaphone, Plus, Pencil, Trash2, Pause, Play, ImageOff, Link2, ExternalLink,
} from 'lucide-react'
import { Badge, Button, Spinner, EmptyState, Modal, Input } from '@outloop/ui'
import { createClient } from '@/shared/supabase/client'
import { SupabaseAdCampaignRepository } from '@/modules/ad-campaigns/infrastructure/SupabaseAdCampaignRepository'
import {
  listVenueOptions, listCityOptions, listPinOptions, listExperienceOptions,
} from '@/modules/ad-campaigns/infrastructure/options'
import {
  ListAdCampaigns, CreateAdCampaign, UpdateAdCampaign, ToggleAdCampaignActive, DeleteAdCampaign,
  type CampaignImageInput,
} from '@/modules/ad-campaigns/application'
import type { AdCampaign, AdCampaignLinkType } from '@outloop/domain'

function useDeps() {
  const supabase = createClient()
  const repo = new SupabaseAdCampaignRepository(supabase)
  return {
    supabase,
    listCampaigns: new ListAdCampaigns(repo),
    createCampaign: new CreateAdCampaign(repo),
    updateCampaign: new UpdateAdCampaign(repo),
    toggleActive: new ToggleAdCampaignActive(repo),
    deleteCampaign: new DeleteAdCampaign(repo),
  }
}

function toLocalInputValue(iso: string): string {
  if (!iso) return ''
  return new Date(iso).toISOString().slice(0, 16)
}

const emptyForm = {
  venueId: '',
  headline: '',
  subheadline: '',
  city: '',
  linkType: 'venue' as AdCampaignLinkType,
  linkPinId: '',
  linkExperienceId: '',
  startsAt: '',
  endsAt: '',
}
type FormState = typeof emptyForm

function statusOf(c: AdCampaign): { label: string; variant: 'success' | 'warning' | 'default' } {
  const expired = new Date(c.endsAt) < new Date()
  if (expired) return { label: 'Vencida', variant: 'default' }
  if (c.active) return { label: 'Activa', variant: 'success' }
  return { label: 'Pausada', variant: 'warning' }
}

export default function AdCampaignsPage() {
  const deps = useDeps()
  const qc = useQueryClient()

  const [modal, setModal] = useState<'create' | 'edit' | null>(null)
  const [editing, setEditing] = useState<AdCampaign | null>(null)
  const [form, setForm] = useState<FormState>(emptyForm)
  const [imageMode, setImageMode] = useState<'file' | 'url'>('url')
  const [file, setFile] = useState<File | null>(null)
  const [imageUrlInput, setImageUrlInput] = useState('')
  const [error, setError] = useState('')
  const [deleteTarget, setDeleteTarget] = useState<AdCampaign | null>(null)

  const { data: campaigns, isLoading } = useQuery({
    queryKey: ['admin', 'ad-campaigns'],
    queryFn: () => deps.listCampaigns.execute(),
  })
  const { data: venues } = useQuery({ queryKey: ['admin', 'ad-campaigns', 'venues'], queryFn: () => listVenueOptions(deps.supabase) })
  const { data: cities } = useQuery({ queryKey: ['admin', 'ad-campaigns', 'cities'], queryFn: () => listCityOptions(deps.supabase) })
  const { data: pins } = useQuery({ queryKey: ['admin', 'ad-campaigns', 'pins'], queryFn: () => listPinOptions(deps.supabase) })
  const { data: experiences } = useQuery({ queryKey: ['admin', 'ad-campaigns', 'experiences'], queryFn: () => listExperienceOptions(deps.supabase) })

  const invalidate = () => qc.invalidateQueries({ queryKey: ['admin', 'ad-campaigns'] })

  function openCreate() {
    setEditing(null)
    setForm(emptyForm)
    setImageMode('url')
    setFile(null)
    setImageUrlInput('')
    setError('')
    setModal('create')
  }

  function openEdit(c: AdCampaign) {
    setEditing(c)
    setForm({
      venueId: c.venueId,
      headline: c.headline,
      subheadline: c.subheadline ?? '',
      city: c.city,
      linkType: c.linkType,
      linkPinId: c.linkPinId ?? '',
      linkExperienceId: c.linkExperienceId ?? '',
      startsAt: toLocalInputValue(c.startsAt),
      endsAt: toLocalInputValue(c.endsAt),
    })
    setImageMode('url')
    setFile(null)
    setImageUrlInput(c.imageUrl ?? '')
    setError('')
    setModal('edit')
  }

  function closeModal() {
    setModal(null)
    setEditing(null)
  }

  function buildImageInput(): CampaignImageInput {
    if (imageMode === 'file') {
      if (!file) return { kind: 'none' }
      return { kind: 'file', file, filename: file.name }
    }
    return { kind: 'url', url: imageUrlInput.trim() }
  }

  const saveMut = useMutation({
    mutationFn: () => {
      const payload = {
        venueId: form.venueId,
        headline: form.headline,
        subheadline: form.subheadline || null,
        city: form.city,
        linkType: form.linkType,
        linkPinId: form.linkPinId || null,
        linkExperienceId: form.linkExperienceId || null,
        startsAt: form.startsAt ? new Date(form.startsAt).toISOString() : '',
        endsAt: form.endsAt ? new Date(form.endsAt).toISOString() : '',
        image: buildImageInput(),
      }
      return editing ? deps.updateCampaign.execute(editing.id, payload) : deps.createCampaign.execute(payload)
    },
    onSuccess: () => { invalidate(); closeModal() },
    onError: (e: Error) => setError(e.message),
  })

  const toggleMut = useMutation({
    mutationFn: (c: AdCampaign) => deps.toggleActive.execute(c.id, !c.active),
    onSuccess: invalidate,
    onError: (e: Error) => setError(e.message),
  })

  const deleteMut = useMutation({
    mutationFn: (id: string) => deps.deleteCampaign.execute(id),
    onSuccess: () => { invalidate(); setDeleteTarget(null) },
    onError: (e: Error) => setError(e.message),
  })

  const rows = useMemo(() => campaigns ?? [], [campaigns])

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-2xl font-bold text-mist-050 flex items-center gap-2">
            <Megaphone className="w-6 h-6 text-brand-400" /> Publicidad
          </h1>
          <p className="text-sm text-mist-500 mt-0.5 max-w-2xl">
            Tarjetas patrocinadas que se intercalan en el feed de la app. Cada campaña pertenece a un
            venue, tiene una ventana de fechas y puede pausarse sin borrarla.
          </p>
        </div>
        <Button onClick={openCreate}>
          <Plus className="w-4 h-4" /> Nueva campaña
        </Button>
      </div>

      {isLoading ? (
        <div className="py-20"><Spinner /></div>
      ) : rows.length === 0 ? (
        <EmptyState icon="📣" title="Sin campañas todavía" description="Creá la primera campaña para empezar a mostrar publicidad en el feed." />
      ) : (
        <div className="bg-ink-900 rounded-2xl border border-ink-800 overflow-hidden">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-ink-800 text-left text-mist-500">
                <th className="px-4 py-3 font-medium">Campaña</th>
                <th className="px-4 py-3 font-medium">Venue</th>
                <th className="px-4 py-3 font-medium">Ciudad</th>
                <th className="px-4 py-3 font-medium">Ventana</th>
                <th className="px-4 py-3 font-medium">Impresiones</th>
                <th className="px-4 py-3 font-medium">Estado</th>
                <th className="px-4 py-3 font-medium text-right">Acciones</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((c) => {
                const status = statusOf(c)
                return (
                  <tr key={c.id} className="border-b border-ink-800 last:border-0">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <div className="w-12 h-12 rounded-xl bg-ink-800 border border-ink-700 overflow-hidden flex items-center justify-center shrink-0">
                          {c.imageUrl ? (
                            <img src={c.imageUrl} alt={c.headline} className="w-full h-full object-cover" />
                          ) : (
                            <ImageOff className="w-4 h-4 text-mist-600" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <p className="text-mist-050 font-medium truncate max-w-[220px]">{c.headline}</p>
                          {c.subheadline && <p className="text-[11px] text-mist-500 truncate max-w-[220px]">{c.subheadline}</p>}
                          <p className="text-[11px] text-mist-600 flex items-center gap-1 mt-0.5">
                            <Link2 className="w-3 h-3" /> {c.linkType}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-mist-300">{c.venueName ?? '—'}</td>
                    <td className="px-4 py-3 text-mist-300">{c.city}</td>
                    <td className="px-4 py-3 text-mist-500 text-[12px]">
                      {new Date(c.startsAt).toLocaleDateString('es-CO')} → {new Date(c.endsAt).toLocaleDateString('es-CO')}
                    </td>
                    <td className="px-4 py-3 text-mist-300">{c.impressions.toLocaleString('es-CO')}</td>
                    <td className="px-4 py-3"><Badge variant={status.variant}>{status.label}</Badge></td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-3">
                        <button
                          className="text-mist-500 hover:text-mist-300"
                          title={c.active ? 'Pausar' : 'Activar'}
                          disabled={toggleMut.isPending}
                          onClick={() => toggleMut.mutate(c)}
                        >
                          {c.active ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                        </button>
                        <button className="text-mist-500 hover:text-mist-300" title="Editar" onClick={() => openEdit(c)}>
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button className="text-live-500 hover:text-live-400" title="Eliminar" onClick={() => setDeleteTarget(c)}>
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Create / edit modal */}
      <Modal open={modal !== null} onClose={closeModal} title={editing ? 'Editar campaña' : 'Nueva campaña'}>
        <div className="space-y-4 max-h-[70vh] overflow-y-auto pr-1">
          <div>
            <label className="block text-sm font-medium text-mist-300 mb-1.5">Venue</label>
            <select
              value={form.venueId}
              onChange={(e) => setForm((f) => ({ ...f, venueId: e.target.value }))}
              className="w-full h-11 rounded-xl border border-ink-700 bg-ink-800 px-3 text-sm text-mist-050 focus:outline-none focus:ring-2 focus:ring-brand-500"
            >
              <option value="">Selecciona un venue</option>
              {(venues ?? []).map((v) => <option key={v.id} value={v.id}>{v.label}</option>)}
            </select>
          </div>

          <Input
            label="Título"
            placeholder="ej. 2x1 en cócteles todo julio"
            value={form.headline}
            maxLength={80}
            onChange={(e) => setForm((f) => ({ ...f, headline: e.target.value }))}
          />

          <div className="space-y-1.5">
            <label className="block text-sm font-medium text-mist-300">Subtítulo (opcional)</label>
            <textarea
              value={form.subheadline}
              maxLength={140}
              rows={2}
              onChange={(e) => setForm((f) => ({ ...f, subheadline: e.target.value }))}
              placeholder="ej. Válido de lunes a jueves, presentando la app"
              className="w-full rounded-xl border bg-ink-800 px-3.5 py-2.5 text-sm border-ink-700 placeholder-mist-500 text-mist-050 focus:outline-none focus:ring-2 focus:ring-brand-500 focus:border-transparent resize-none"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-mist-300 mb-1.5">Ciudad</label>
            <select
              value={form.city}
              onChange={(e) => setForm((f) => ({ ...f, city: e.target.value }))}
              className="w-full h-11 rounded-xl border border-ink-700 bg-ink-800 px-3 text-sm text-mist-050 focus:outline-none focus:ring-2 focus:ring-brand-500"
            >
              <option value="">Selecciona una ciudad</option>
              {(cities ?? []).map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <Input
              type="datetime-local"
              label="Desde"
              value={form.startsAt}
              onChange={(e) => setForm((f) => ({ ...f, startsAt: e.target.value }))}
            />
            <Input
              type="datetime-local"
              label="Hasta"
              value={form.endsAt}
              onChange={(e) => setForm((f) => ({ ...f, endsAt: e.target.value }))}
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-mist-300 mb-1.5 flex items-center gap-1">
              <ExternalLink className="w-3.5 h-3.5" /> A dónde lleva la tarjeta al tocarla
            </label>
            <select
              value={form.linkType}
              onChange={(e) => setForm((f) => ({ ...f, linkType: e.target.value as AdCampaignLinkType, linkPinId: '', linkExperienceId: '' }))}
              className="w-full h-11 rounded-xl border border-ink-700 bg-ink-800 px-3 text-sm text-mist-050 focus:outline-none focus:ring-2 focus:ring-brand-500"
            >
              <option value="venue">Perfil del venue</option>
              <option value="pin">Un Outloop (pin) específico</option>
              <option value="experience">Una Experience específica</option>
            </select>
          </div>

          {form.linkType === 'pin' && (
            <div>
              <label className="block text-sm font-medium text-mist-300 mb-1.5">Pin</label>
              <select
                value={form.linkPinId}
                onChange={(e) => setForm((f) => ({ ...f, linkPinId: e.target.value }))}
                className="w-full h-11 rounded-xl border border-ink-700 bg-ink-800 px-3 text-sm text-mist-050 focus:outline-none focus:ring-2 focus:ring-brand-500"
              >
                <option value="">Selecciona un pin</option>
                {(pins ?? []).map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
              </select>
            </div>
          )}

          {form.linkType === 'experience' && (
            <div>
              <label className="block text-sm font-medium text-mist-300 mb-1.5">Experience</label>
              <select
                value={form.linkExperienceId}
                onChange={(e) => setForm((f) => ({ ...f, linkExperienceId: e.target.value }))}
                className="w-full h-11 rounded-xl border border-ink-700 bg-ink-800 px-3 text-sm text-mist-050 focus:outline-none focus:ring-2 focus:ring-brand-500"
              >
                <option value="">Selecciona una experience</option>
                {(experiences ?? []).map((e) => <option key={e.id} value={e.id}>{e.label}</option>)}
              </select>
            </div>
          )}

          <div className="pt-2 border-t border-ink-800 space-y-2">
            <label className="block text-sm font-medium text-mist-300">Imagen de la tarjeta</label>
            <div className="flex gap-2 text-xs">
              <button
                type="button"
                onClick={() => setImageMode('url')}
                className={`px-3 py-1.5 rounded-lg border ${imageMode === 'url' ? 'border-brand-500 text-brand-400 bg-brand-500/10' : 'border-ink-700 text-mist-500'}`}
              >
                Pegar URL
              </button>
              <button
                type="button"
                onClick={() => setImageMode('file')}
                className={`px-3 py-1.5 rounded-lg border ${imageMode === 'file' ? 'border-brand-500 text-brand-400 bg-brand-500/10' : 'border-ink-700 text-mist-500'}`}
              >
                Subir archivo
              </button>
            </div>

            {imageMode === 'url' ? (
              <Input
                placeholder="https://…"
                value={imageUrlInput}
                onChange={(e) => setImageUrlInput(e.target.value)}
              />
            ) : (
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                className="text-sm text-mist-300 file:mr-3 file:py-2 file:px-3 file:rounded-xl file:border-0 file:bg-ink-800 file:text-mist-300"
              />
            )}

            {(imageMode === 'url' ? imageUrlInput : file) ? (
              <div className="w-full h-28 rounded-xl border border-ink-700 overflow-hidden bg-ink-800">
                <img
                  src={imageMode === 'url' ? imageUrlInput : (file ? URL.createObjectURL(file) : '')}
                  alt="preview"
                  className="w-full h-full object-cover"
                />
              </div>
            ) : editing?.imageUrl && (
              <p className="text-[11px] text-mist-600">Dejalo vacío para conservar la imagen actual.</p>
            )}
          </div>

          {error && <p className="text-xs text-live-500">{error}</p>}

          <Button className="w-full" disabled={saveMut.isPending} onClick={() => { setError(''); saveMut.mutate() }}>
            {saveMut.isPending ? <Spinner size="sm" /> : editing ? 'Guardar cambios' : 'Crear campaña'}
          </Button>
        </div>
      </Modal>

      {/* Delete confirmation */}
      <Modal open={!!deleteTarget} onClose={() => setDeleteTarget(null)} title="¿Eliminar campaña?">
        <div className="space-y-4">
          <p className="text-sm text-mist-300">
            Vas a eliminar <strong>{deleteTarget?.headline}</strong>. Esta acción no se puede deshacer.
          </p>
          <div className="flex gap-3">
            <Button variant="secondary" className="flex-1" onClick={() => setDeleteTarget(null)}>Cancelar</Button>
            <Button
              variant="danger"
              className="flex-1"
              disabled={deleteMut.isPending}
              onClick={() => deleteTarget && deleteMut.mutate(deleteTarget.id)}
            >
              {deleteMut.isPending ? <Spinner size="sm" /> : 'Eliminar'}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  )
}
