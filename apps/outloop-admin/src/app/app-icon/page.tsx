'use client'

import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { Smartphone, Plus, CheckCircle2, Clock, Trash2, AlertTriangle, PackageCheck, UploadCloud } from 'lucide-react'
import { Badge, Button, Spinner, EmptyState, Modal, Input } from '@outloop/ui'
import { createClient } from '@/shared/supabase/client'
import { SupabaseAppIconRepository } from '@/modules/app-icon/infrastructure/SupabaseAppIconRepository'
import {
  ListIconVariants, UploadIconVariant, ActivateIconVariant,
  ScheduleIconVariant, DeleteIconVariant, ReplaceVariantArt,
} from '@/modules/app-icon/application'
import type { AppIconVariant } from '@outloop/domain'

function useDeps() {
  const supabase = createClient()
  const repo = new SupabaseAppIconRepository(supabase)
  return {
    listVariants: new ListIconVariants(repo),
    uploadVariant: new UploadIconVariant(repo),
    activateVariant: new ActivateIconVariant(repo),
    scheduleVariant: new ScheduleIconVariant(repo),
    deleteVariant: new DeleteIconVariant(repo),
    replaceArt: new ReplaceVariantArt(repo),
  }
}

const emptyForm = { key: '', name: '', description: '', backgroundColor: '#FFD23F' }

function toLocalInputValue(iso: string | null): string {
  if (!iso) return ''
  return new Date(iso).toISOString().slice(0, 16)
}

export default function AppIconPage() {
  const deps = useDeps()
  const qc = useQueryClient()
  const [uploadModal, setUploadModal] = useState(false)
  const [form, setForm] = useState(emptyForm)
  const [file, setFile] = useState<File | null>(null)
  const [error, setError] = useState('')
  const [deleteModal, setDeleteModal] = useState<AppIconVariant | null>(null)
  const [scheduleTarget, setScheduleTarget] = useState<AppIconVariant | null>(null)
  const [scheduleForm, setScheduleForm] = useState({ start: '', end: '' })
  const [replacingKey, setReplacingKey] = useState<string | null>(null)

  const { data: variants, isLoading } = useQuery({
    queryKey: ['admin', 'app-icon-variants'],
    queryFn: () => deps.listVariants.execute(),
  })

  const invalidate = () => qc.invalidateQueries({ queryKey: ['admin', 'app-icon-variants'] })

  const uploadMut = useMutation({
    mutationFn: () => {
      if (!file) throw new Error('Selecciona un archivo PNG')
      return deps.uploadVariant.execute({
        key: form.key.trim(),
        name: form.name.trim(),
        description: form.description.trim() || null,
        backgroundColor: form.backgroundColor,
        file,
        filename: file.name,
      })
    },
    onSuccess: () => { invalidate(); setUploadModal(false); setForm(emptyForm); setFile(null) },
    onError: (e: Error) => setError(e.message),
  })

  const activateMut = useMutation({
    mutationFn: (key: string) => deps.activateVariant.execute(key),
    onSuccess: invalidate,
    onError: (e: Error) => setError(e.message),
  })

  const scheduleMut = useMutation({
    mutationFn: () => {
      if (!scheduleTarget) throw new Error('Sin variante seleccionada')
      return deps.scheduleVariant.execute(scheduleTarget.key, {
        autoStartAt: scheduleForm.start ? new Date(scheduleForm.start).toISOString() : null,
        autoEndAt: scheduleForm.end ? new Date(scheduleForm.end).toISOString() : null,
      })
    },
    onSuccess: () => { invalidate(); setScheduleTarget(null) },
    onError: (e: Error) => setError(e.message),
  })

  const deleteMut = useMutation({
    mutationFn: (key: string) => deps.deleteVariant.execute(key),
    onSuccess: () => { invalidate(); setDeleteModal(null) },
    onError: (e: Error) => setError(e.message),
  })

  const replaceArtMut = useMutation({
    mutationFn: ({ key, file }: { key: string; file: File }) =>
      deps.replaceArt.execute({ key, file, filename: file.name }),
    onSuccess: () => { invalidate(); setReplacingKey(null) },
    onError: (e: Error) => { setError(e.message); setReplacingKey(null) },
  })

  function onReplaceFileSelected(key: string, fileList: FileList | null) {
    const file = fileList?.[0]
    if (!file) return
    setError('')
    setReplacingKey(key)
    replaceArtMut.mutate({ key, file })
  }

  const bundled = (variants ?? []).filter((v) => v.bundled)
  const pending = (variants ?? []).filter((v) => !v.bundled)

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-2xl font-bold text-mist-050 flex items-center gap-2">
            <Smartphone className="w-6 h-6 text-brand-400" /> Ícono de la app
          </h1>
          <p className="text-sm text-mist-500 mt-0.5 max-w-2xl">
            Android no permite reemplazar el ícono del launcher con una imagen subida en caliente:
            solo puedes <strong className="text-mist-300">activar variantes que ya vienen empaquetadas</strong> en
            la última versión publicada (abajo). Si subes arte nuevo, un dev debe correr el workflow
            &quot;Empaquetar variante de ícono&quot; en GitHub Actions y mergear el PR — recién ahí
            podrás activarlo.
          </p>
        </div>
        <Button onClick={() => { setForm(emptyForm); setFile(null); setError(''); setUploadModal(true) }}>
          <Plus className="w-4 h-4" /> Subir arte nuevo
        </Button>
      </div>

      {isLoading ? (
        <div className="py-20"><Spinner /></div>
      ) : (variants ?? []).length === 0 ? (
        <EmptyState icon="🎨" title="Sin variantes todavía" description="Sube el primer diseño para empezar." />
      ) : (
        <div className="space-y-8">
          <section>
            <h2 className="text-sm font-semibold text-mist-050 mb-3 flex items-center gap-2">
              <PackageCheck className="w-4 h-4 text-brand-400" /> Empaquetadas — se pueden activar ya
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {bundled.map((v) => (
                <div key={v.key} className="bg-ink-900 rounded-2xl border border-ink-800 p-4 space-y-3">
                  <div className="flex items-center gap-3">
                    <div
                      className="w-14 h-14 rounded-2xl border border-ink-700 flex items-center justify-center overflow-hidden shrink-0"
                      style={{ backgroundColor: v.backgroundColor }}
                    >
                      {v.foregroundUrl && <img src={v.foregroundUrl} alt={v.name} className="w-9 h-9 object-contain" />}
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-mist-050 truncate">{v.name}</p>
                      <p className="text-[11px] text-mist-500 font-mono">{v.key}</p>
                    </div>
                  </div>

                  {v.active ? (
                    <Badge variant="success"><CheckCircle2 className="w-3 h-3 mr-1 inline" /> Activa ahora</Badge>
                  ) : (
                    <Button size="sm" className="w-full" onClick={() => activateMut.mutate(v.key)}>
                      Activar ahora
                    </Button>
                  )}

                  <label className="text-[11px] text-mist-500 hover:text-mist-300 hover:underline flex items-center gap-1 cursor-pointer w-fit">
                    <UploadCloud className="w-3 h-3" />
                    {replacingKey === v.key && replaceArtMut.isPending ? 'Subiendo…' : 'Reemplazar arte'}
                    <input
                      type="file"
                      accept="image/png"
                      className="hidden"
                      disabled={replaceArtMut.isPending}
                      onChange={(e) => { onReplaceFileSelected(v.key, e.target.files); e.target.value = '' }}
                    />
                  </label>
                  <p className="text-[10px] text-mist-600 -mt-1">
                    Solo actualiza el arte en Supabase. Para que se vea en la app, corre después el
                    workflow &quot;Empaquetar variante de ícono&quot; con key=&quot;{v.key}&quot; y mergea el PR.
                  </p>

                  <div className="pt-2 border-t border-ink-800 space-y-1.5">
                    {v.autoStartAt && v.autoEndAt ? (
                      <p className="text-[11px] text-mist-500 flex items-center gap-1">
                        <Clock className="w-3 h-3" />
                        {new Date(v.autoStartAt).toLocaleDateString('es-CO')} → {new Date(v.autoEndAt).toLocaleDateString('es-CO')}
                      </p>
                    ) : (
                      <p className="text-[11px] text-mist-500">Sin programación automática</p>
                    )}
                    <button
                      className="text-[11px] text-brand-400 hover:underline"
                      onClick={() => {
                        setScheduleTarget(v)
                        setScheduleForm({ start: toLocalInputValue(v.autoStartAt), end: toLocalInputValue(v.autoEndAt) })
                      }}
                    >
                      Programar fechas
                    </button>
                  </div>

                  {!v.active && (
                    <button
                      className="text-[11px] text-live-500 hover:underline flex items-center gap-1"
                      onClick={() => setDeleteModal(v)}
                    >
                      <Trash2 className="w-3 h-3" /> Eliminar
                    </button>
                  )}
                </div>
              ))}
            </div>
          </section>

          {pending.length > 0 && (
            <section>
              <h2 className="text-sm font-semibold text-mist-050 mb-3 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-400" /> Pendientes — necesitan un build nuevo
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {pending.map((v) => (
                  <div key={v.key} className="bg-ink-900 rounded-2xl border border-ink-800 p-4 space-y-3 opacity-80">
                    <div className="flex items-center gap-3">
                      <div
                        className="w-14 h-14 rounded-2xl border border-ink-700 flex items-center justify-center overflow-hidden shrink-0"
                        style={{ backgroundColor: v.backgroundColor }}
                      >
                        {v.foregroundUrl && <img src={v.foregroundUrl} alt={v.name} className="w-9 h-9 object-contain" />}
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-mist-050 truncate">{v.name}</p>
                        <p className="text-[11px] text-mist-500 font-mono">{v.key}</p>
                      </div>
                    </div>
                    <Badge variant="warning">Pendiente de empaquetar</Badge>
                    <p className="text-[11px] text-mist-500">
                      Pídele a un dev que agregue el <code>activity-alias</code> + mipmap para esta key
                      en el proyecto Android y publique una nueva versión en /releases.
                    </p>
                    <button
                      className="text-[11px] text-live-500 hover:underline flex items-center gap-1"
                      onClick={() => setDeleteModal(v)}
                    >
                      <Trash2 className="w-3 h-3" /> Eliminar
                    </button>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      )}

      {/* Upload modal */}
      <Modal open={uploadModal} onClose={() => setUploadModal(false)} title="Subir arte nuevo">
        <div className="space-y-4">
          <Input
            label="Key (identificador único)"
            placeholder="ej. navidad_2026"
            value={form.key}
            onChange={(e) => setForm({ ...form, key: e.target.value })}
            hint="Solo minúsculas, números y guión bajo"
          />
          <Input
            label="Nombre"
            placeholder="ej. Edición Navidad"
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
          />
          <Input
            label="Descripción (opcional)"
            value={form.description}
            onChange={(e) => setForm({ ...form, description: e.target.value })}
          />
          <div>
            <label className="block text-sm font-medium text-mist-300 mb-1.5">Color de fondo</label>
            <input
              type="color"
              value={form.backgroundColor}
              onChange={(e) => setForm({ ...form, backgroundColor: e.target.value })}
              className="h-11 w-20 rounded-xl border border-ink-700 bg-ink-800"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-mist-300 mb-1.5">Logo (PNG, fondo transparente)</label>
            <input
              type="file"
              accept="image/png"
              onChange={(e) => setFile(e.target.files?.[0] ?? null)}
              className="text-sm text-mist-300 file:mr-3 file:py-2 file:px-3 file:rounded-xl file:border-0 file:bg-ink-800 file:text-mist-300"
            />
          </div>
          {error && <p className="text-xs text-live-500">{error}</p>}
          <Button className="w-full" disabled={uploadMut.isPending} onClick={() => { setError(''); uploadMut.mutate() }}>
            {uploadMut.isPending ? <Spinner size="sm" /> : 'Subir'}
          </Button>
        </div>
      </Modal>

      {/* Schedule modal */}
      <Modal open={!!scheduleTarget} onClose={() => setScheduleTarget(null)} title={`Programar "${scheduleTarget?.name ?? ''}"`}>
        <div className="space-y-4">
          <p className="text-xs text-mist-500">
            Si defines un rango, esta variante se activa sola dentro de esa ventana (sin importar cuál
            esté marcada &quot;Activa ahora&quot;) y vuelve a la anterior al terminar. Deja los campos vacíos
            para quitar la programación.
          </p>
          <Input
            type="datetime-local"
            label="Desde"
            value={scheduleForm.start}
            onChange={(e) => setScheduleForm({ ...scheduleForm, start: e.target.value })}
          />
          <Input
            type="datetime-local"
            label="Hasta"
            value={scheduleForm.end}
            onChange={(e) => setScheduleForm({ ...scheduleForm, end: e.target.value })}
          />
          {error && <p className="text-xs text-live-500">{error}</p>}
          <Button className="w-full" disabled={scheduleMut.isPending} onClick={() => { setError(''); scheduleMut.mutate() }}>
            {scheduleMut.isPending ? <Spinner size="sm" /> : 'Guardar programación'}
          </Button>
        </div>
      </Modal>

      {/* Delete confirmation */}
      <Modal open={!!deleteModal} onClose={() => setDeleteModal(null)} title="¿Eliminar variante?">
        <div className="space-y-4">
          <p className="text-sm text-mist-300">
            Vas a eliminar <strong>{deleteModal?.name}</strong>. Esta acción no se puede deshacer.
          </p>
          <div className="flex gap-3">
            <Button variant="secondary" className="flex-1" onClick={() => setDeleteModal(null)}>Cancelar</Button>
            <Button
              variant="danger"
              className="flex-1"
              disabled={deleteMut.isPending}
              onClick={() => deleteModal && deleteMut.mutate(deleteModal.key)}
            >
              {deleteMut.isPending ? <Spinner size="sm" /> : 'Eliminar'}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  )
}
