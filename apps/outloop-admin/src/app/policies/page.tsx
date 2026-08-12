'use client'

import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { FileText, Plus, Trash2, Clock } from 'lucide-react'
import { Badge, Spinner, EmptyState, Modal, Button, Input } from '@outloop/ui'
import { createClient } from '@/shared/supabase/client'
import { SupabasePolicyRepository } from '@/modules/policies/infrastructure/SupabasePolicyRepository'
import { ListPolicies, UpdatePolicy } from '@/modules/policies/application'
import type { LegalPolicy, LegalPolicySection } from '@outloop/domain'

function useDeps() {
  const supabase = createClient()
  const repo = new SupabasePolicyRepository(supabase)
  return {
    listPolicies: new ListPolicies(repo),
    updatePolicy: new UpdatePolicy(repo),
  }
}

// ─── Estado del editor: secciones con título + líneas de cuerpo ────

interface SectionDraft {
  title: string
  bodyText: string // una línea por bullet, se separa al guardar
}

function toDrafts(sections: LegalPolicySection[]): SectionDraft[] {
  return sections.map((s) => ({ title: s.title, bodyText: s.body.join('\n') }))
}

function draftsToSections(drafts: SectionDraft[]): LegalPolicySection[] {
  return drafts.map((d) => ({
    title: d.title,
    body: d.bodyText.split('\n').map((line) => line.trim()).filter(Boolean),
  }))
}

function formatDate(iso: string | null): string {
  if (!iso) return 'Nunca editada'
  return new Date(iso).toLocaleDateString('es-CO', { day: '2-digit', month: 'short', year: 'numeric' })
}

export default function PoliciesPage() {
  const deps = useDeps()
  const qc = useQueryClient()
  const [editing, setEditing] = useState<LegalPolicy | null>(null)
  const [title, setTitle] = useState('')
  const [disclaimer, setDisclaimer] = useState('')
  const [sections, setSections] = useState<SectionDraft[]>([])
  const [formError, setFormError] = useState('')

  const { data: policies, isLoading } = useQuery({
    queryKey: ['admin', 'policies'],
    queryFn: () => deps.listPolicies.execute(),
  })

  const update = useMutation({
    mutationFn: ({ slug, title, disclaimer, sections }: {
      slug: string; title: string; disclaimer: string; sections: LegalPolicySection[]
    }) => deps.updatePolicy.execute(slug, { title, disclaimer: disclaimer.trim() || null, sections }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin', 'policies'] })
      setEditing(null)
    },
    onError: (err: Error) => setFormError(err.message),
  })

  const openEditor = (policy: LegalPolicy) => {
    setEditing(policy)
    setTitle(policy.title)
    setDisclaimer(policy.disclaimer ?? '')
    setSections(toDrafts(policy.sections))
    setFormError('')
  }

  const updateSectionTitle = (index: number, value: string) => {
    setSections((prev) => prev.map((s, i) => (i === index ? { ...s, title: value } : s)))
  }

  const updateSectionBody = (index: number, value: string) => {
    setSections((prev) => prev.map((s, i) => (i === index ? { ...s, bodyText: value } : s)))
  }

  const removeSection = (index: number) => {
    setSections((prev) => prev.filter((_, i) => i !== index))
  }

  const addSection = () => {
    setSections((prev) => [...prev, { title: `${prev.length + 1}. Nueva sección`, bodyText: '' }])
  }

  const moveSection = (index: number, direction: -1 | 1) => {
    setSections((prev) => {
      const next = [...prev]
      const target = index + direction
      if (target < 0 || target >= next.length) return prev
      ;[next[index], next[target]] = [next[target], next[index]]
      return next
    })
  }

  const save = () => {
    if (!editing) return
    setFormError('')
    if (!title.trim()) {
      setFormError('El título no puede estar vacío')
      return
    }
    update.mutate({ slug: editing.slug, title, disclaimer, sections: draftsToSections(sections) })
  }

  return (
    <>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-mist-050">Políticas</h1>
          <p className="text-sm text-mist-500 mt-0.5">
            Edita el contenido legal (privacidad, términos, etc.) que se muestra dentro de la app —
            los cambios se publican al instante, sin necesidad de un nuevo deploy.
          </p>
        </div>

        {isLoading ? (
          <div className="py-20"><Spinner /></div>
        ) : !policies?.length ? (
          <EmptyState icon="📄" title="Sin políticas" description="No hay políticas registradas aún" />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {policies.map((policy) => (
              <div
                key={policy.slug}
                className="bg-ink-900 rounded-2xl border border-ink-800 p-5 flex flex-col gap-3"
              >
                <div className="flex items-start justify-between">
                  <div>
                    <div className="flex items-center gap-2">
                      <FileText className="w-3.5 h-3.5 text-mist-300" />
                      <p className="text-sm font-semibold text-mist-050">{policy.title}</p>
                    </div>
                    <p className="text-xs text-mist-500 mt-1 font-mono">/{policy.slug}</p>
                  </div>
                  <Badge variant="default">{policy.sections.length} secciones</Badge>
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-ink-800">
                  <span className="flex items-center gap-1.5 text-xs text-mist-500">
                    <Clock className="w-3.5 h-3.5" />
                    {formatDate(policy.updatedAt)}
                  </span>
                  <button
                    onClick={() => openEditor(policy)}
                    className="text-xs font-medium text-mist-500 hover:text-brand-400 transition-colors"
                  >
                    Editar
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <Modal
        open={!!editing}
        onClose={() => setEditing(null)}
        title={editing ? `Editar política — /${editing.slug}` : ''}
        className="max-w-2xl"
      >
        <div className="space-y-4">
          <Input
            label="Título"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />

          <div>
            <label className="text-xs font-medium text-mist-300 mb-1.5 block">
              Aviso (opcional — se muestra como recuadro de advertencia arriba del contenido)
            </label>
            <textarea
              value={disclaimer}
              onChange={(e) => setDisclaimer(e.target.value)}
              rows={3}
              className="w-full text-xs rounded-xl border border-ink-700 p-2.5 bg-ink-800 text-mist-050 focus:outline-none focus:ring-2 focus:ring-brand-500"
              placeholder="ej. Este texto es una plantilla y no sustituye asesoría legal…"
            />
          </div>

          <div className="space-y-3">
            <p className="text-xs font-medium text-mist-300">Secciones</p>
            {sections.map((section, i) => (
              <div key={i} className="bg-ink-800/50 rounded-xl p-3 space-y-2">
                <div className="flex items-start gap-2">
                  <div className="flex-1 space-y-2">
                    <Input
                      value={section.title}
                      onChange={(e) => updateSectionTitle(i, e.target.value)}
                      placeholder="Título de la sección"
                    />
                    <textarea
                      value={section.bodyText}
                      onChange={(e) => updateSectionBody(i, e.target.value)}
                      rows={3}
                      className="w-full text-xs rounded-xl border border-ink-700 p-2.5 bg-ink-900 text-mist-050 focus:outline-none focus:ring-2 focus:ring-brand-500"
                      placeholder="Un punto por línea…"
                      spellCheck={false}
                    />
                  </div>
                  <div className="flex flex-col gap-1 shrink-0">
                    <button
                      onClick={() => moveSection(i, -1)}
                      disabled={i === 0}
                      className="p-1.5 rounded-lg text-mist-500 hover:text-mist-050 hover:bg-ink-800 transition-colors disabled:opacity-30 disabled:hover:bg-transparent"
                      aria-label="Mover arriba"
                    >
                      ↑
                    </button>
                    <button
                      onClick={() => moveSection(i, 1)}
                      disabled={i === sections.length - 1}
                      className="p-1.5 rounded-lg text-mist-500 hover:text-mist-050 hover:bg-ink-800 transition-colors disabled:opacity-30 disabled:hover:bg-transparent"
                      aria-label="Mover abajo"
                    >
                      ↓
                    </button>
                    <button
                      onClick={() => removeSection(i)}
                      className="p-1.5 rounded-lg text-mist-500 hover:text-live-500 hover:bg-ink-800 transition-colors"
                      aria-label={`Eliminar sección ${section.title}`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            ))}

            <Button variant="secondary" size="sm" onClick={addSection}>
              <Plus className="w-3.5 h-3.5" />
              Agregar sección
            </Button>
          </div>

          {formError && <p className="text-xs text-live-500">{formError}</p>}
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setEditing(null)}>Cancelar</Button>
            <Button onClick={save} loading={update.isPending}>Guardar</Button>
          </div>
        </div>
      </Modal>
    </>
  )
}
