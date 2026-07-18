'use client'

import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { Rocket, Plus, ToggleLeft, ToggleRight, Trash2, AlertTriangle, Moon } from 'lucide-react'
import { Badge, Button, Spinner, EmptyState, Modal, Input, cn } from '@outloop/ui'
import { createClient } from '@/shared/supabase/client'
import { SupabaseAppReleaseRepository } from '@/modules/releases/infrastructure/SupabaseAppReleaseRepository'
import { ListReleases, PublishRelease, ToggleReleaseActive, DeleteRelease } from '@/modules/releases/application'
import type { AppRelease, ReleasePlatform } from '@outloop/domain'

function useDeps() {
  const supabase = createClient()
  const repo = new SupabaseAppReleaseRepository(supabase)
  return {
    listReleases: new ListReleases(repo),
    publishRelease: new PublishRelease(repo),
    toggleActive: new ToggleReleaseActive(repo),
    deleteRelease: new DeleteRelease(repo),
  }
}

const platformLabel: Record<ReleasePlatform, string> = { web: 'Web', android: 'Android (APK)', ios: 'iOS' }

const emptyForm = {
  platform: 'web' as ReleasePlatform,
  version: '',
  mandatory: false,
  downloadUrl: '',
  sizeMb: '0',
  releaseNotes: '',
  offpeakStartHour: '2',
  offpeakEndHour: '5',
}

export default function ReleasesPage() {
  const deps = useDeps()
  const qc = useQueryClient()
  const [platformFilter, setPlatformFilter] = useState<ReleasePlatform | undefined>(undefined)
  const [publishModal, setPublishModal] = useState(false)
  const [form, setForm] = useState(emptyForm)
  const [error, setError] = useState('')
  const [deleteModal, setDeleteModal] = useState<AppRelease | null>(null)

  const { data: releases, isLoading } = useQuery({
    queryKey: ['admin', 'releases', platformFilter],
    queryFn: () => deps.listReleases.execute(platformFilter),
  })

  const invalidate = () => qc.invalidateQueries({ queryKey: ['admin', 'releases'] })

  const publishMut = useMutation({
    mutationFn: () => deps.publishRelease.execute({
      platform: form.platform,
      version: form.version.trim(),
      mandatory: form.mandatory,
      downloadUrl: form.downloadUrl || null,
      sizeBytes: Math.round((Number(form.sizeMb) || 0) * 1024 * 1024),
      releaseNotes: form.releaseNotes || null,
      offpeakStartHour: Number(form.offpeakStartHour) || 2,
      offpeakEndHour: Number(form.offpeakEndHour) || 5,
    }),
    onSuccess: () => { invalidate(); setPublishModal(false); setForm(emptyForm) },
    onError: (e: Error) => setError(e.message),
  })

  const toggleMut = useMutation({
    mutationFn: ({ id, active }: { id: string; active: boolean }) => deps.toggleActive.execute(id, active),
    onSuccess: invalidate,
  })

  const deleteMut = useMutation({
    mutationFn: (id: string) => deps.deleteRelease.execute(id),
    onSuccess: () => { invalidate(); setDeleteModal(null) },
  })

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-2xl font-bold text-mist-050 flex items-center gap-2">
            <Rocket className="w-6 h-6 text-brand-400" /> Versiones
          </h1>
          <p className="text-sm text-mist-500 mt-0.5 max-w-2xl">
            Publica una nueva versión por plataforma. La app la detecta sola en la pantalla de carga: si es
            obligatoria o liviana se aplica casi de inmediato; si es pesada y no crítica, se descarga en
            segundo plano y se instala en la ventana de horas de bajo uso que definas abajo.
          </p>
        </div>
        <Button onClick={() => { setForm(emptyForm); setError(''); setPublishModal(true) }}>
          <Plus className="w-4 h-4" /> Publicar versión
        </Button>
      </div>

      <div className="flex gap-2">
        {([undefined, 'web', 'android', 'ios'] as const).map((p) => (
          <button
            key={p ?? 'all'}
            onClick={() => setPlatformFilter(p)}
            className={cn('px-3 py-1.5 rounded-full text-xs font-medium', platformFilter === p ? 'bg-brand-500 text-white' : 'bg-ink-800 text-mist-500')}
          >
            {p === undefined ? 'Todas' : platformLabel[p]}
          </button>
        ))}
      </div>

      {isLoading ? (
        <div className="py-20"><Spinner /></div>
      ) : !releases?.length ? (
        <EmptyState icon="🚀" title="Sin versiones" description="Publica la primera versión para activar la auto-actualización" />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {releases.map((r) => (
            <div key={r.id} className="bg-ink-900 rounded-2xl border border-ink-800 p-5 flex flex-col gap-3">
              <div className="flex items-start justify-between">
                <div>
                  <div className="flex items-center gap-2">
                    <p className="text-sm font-semibold text-mist-050">{platformLabel[r.platform]} · v{r.version}</p>
                    {r.mandatory && <Badge variant="danger"><AlertTriangle className="w-3 h-3 inline mr-0.5" />Obligatoria</Badge>}
                  </div>
                  <p className="text-xs text-mist-500 mt-1">{r.releaseNotes}</p>
                </div>
                <button onClick={() => toggleMut.mutate({ id: r.id, active: !r.active })} aria-label={r.active ? 'Desactivar' : 'Activar'}>
                  {r.active ? <ToggleRight className="w-8 h-8 text-brand-400" /> : <ToggleLeft className="w-8 h-8 text-mist-300" />}
                </button>
              </div>

              <div className="flex items-center gap-3 text-xs text-mist-500">
                <span>{(r.sizeBytes / (1024 * 1024)).toFixed(1)} MB</span>
                <span className="flex items-center gap-1"><Moon className="w-3 h-3" /> {r.offpeakStartHour}:00–{r.offpeakEndHour}:00</span>
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-ink-800 mt-auto">
                <Badge variant={r.active ? 'success' : 'default'}>{r.active ? 'Publicada' : 'Retirada'}</Badge>
                <button onClick={() => setDeleteModal(r)} className="p-1.5 rounded-lg text-mist-500 hover:text-live-500 hover:bg-ink-800">
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal open={publishModal} onClose={() => setPublishModal(false)} title="Publicar versión">
        <div className="space-y-3">
          <div className="space-y-1.5">
            <label className="block text-sm font-medium text-mist-300">Plataforma</label>
            <select
              value={form.platform} onChange={(e) => setForm((f) => ({ ...f, platform: e.target.value as ReleasePlatform }))}
              className="w-full h-11 rounded-xl border border-ink-700 bg-ink-800 px-3 text-sm text-mist-050 focus:outline-none focus:ring-2 focus:ring-brand-500"
            >
              <option value="web">Web</option>
              <option value="android">Android (APK)</option>
              <option value="ios">iOS</option>
            </select>
          </div>
          <Input label="Versión (semver)" placeholder="1.4.0" value={form.version} onChange={(e) => setForm((f) => ({ ...f, version: e.target.value }))} />
          <Input label="URL de descarga / store" placeholder="https://..." value={form.downloadUrl} onChange={(e) => setForm((f) => ({ ...f, downloadUrl: e.target.value }))} />
          <div className="grid grid-cols-2 gap-3">
            <Input label="Tamaño (MB)" type="number" value={form.sizeMb} onChange={(e) => setForm((f) => ({ ...f, sizeMb: e.target.value }))} />
            <button onClick={() => setForm((f) => ({ ...f, mandatory: !f.mandatory }))} className="flex items-center gap-2 self-end pb-2.5">
              {form.mandatory ? <ToggleRight className="w-8 h-8 text-brand-400" /> : <ToggleLeft className="w-8 h-8 text-mist-300" />}
              <span className="text-xs text-mist-500">Obligatoria</span>
            </button>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Input label="Hora inicio bajo uso" type="number" value={form.offpeakStartHour} onChange={(e) => setForm((f) => ({ ...f, offpeakStartHour: e.target.value }))} />
            <Input label="Hora fin bajo uso" type="number" value={form.offpeakEndHour} onChange={(e) => setForm((f) => ({ ...f, offpeakEndHour: e.target.value }))} />
          </div>
          <div className="space-y-1.5">
            <label className="block text-sm font-medium text-mist-300">Notas de la versión</label>
            <textarea
              value={form.releaseNotes} onChange={(e) => setForm((f) => ({ ...f, releaseNotes: e.target.value }))}
              rows={3} className="w-full text-sm rounded-xl border border-ink-700 bg-ink-800 p-3 text-mist-050 focus:outline-none focus:ring-2 focus:ring-brand-500"
            />
          </div>
          {error && <p className="text-xs text-live-500">{error}</p>}
          <div className="flex justify-end gap-2 pt-1">
            <Button variant="secondary" onClick={() => setPublishModal(false)}>Cancelar</Button>
            <Button onClick={() => publishMut.mutate()} loading={publishMut.isPending}>Publicar</Button>
          </div>
        </div>
      </Modal>

      <Modal open={!!deleteModal} onClose={() => setDeleteModal(null)} title="Eliminar versión">
        <div className="space-y-4">
          <p className="text-sm text-mist-300">¿Eliminar la versión <strong>{deleteModal?.version}</strong> de {deleteModal && platformLabel[deleteModal.platform]}?</p>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setDeleteModal(null)}>Cancelar</Button>
            <Button variant="danger" onClick={() => deleteModal && deleteMut.mutate(deleteModal.id)} loading={deleteMut.isPending}>Eliminar</Button>
          </div>
        </div>
      </Modal>
    </div>
  )
}
