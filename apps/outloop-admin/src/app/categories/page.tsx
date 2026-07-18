'use client'

import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { Plus, Pencil, CheckCircle, XCircle } from 'lucide-react'
import { Badge, Button, Input, Spinner, EmptyState, Modal } from '@outloop/ui'
import { createClient } from '@/shared/supabase/client'
import { SupabaseCategoryRepository } from '@/modules/categories/infrastructure/SupabaseCategoryRepository'
import {
  ListCategories, CreateCategory, UpdateCategory, DeactivateCategory, ActivateCategory,
} from '@/modules/categories/application'
import type { Category, CategoryScope } from '@outloop/domain'

function useDeps() {
  const supabase = createClient()
  const repo = new SupabaseCategoryRepository(supabase)
  return {
    listCategories: new ListCategories(repo),
    createCategory: new CreateCategory(repo),
    updateCategory: new UpdateCategory(repo),
    deactivateCategory: new DeactivateCategory(repo),
    activateCategory: new ActivateCategory(repo),
  }
}

const SCOPE_LABEL: Record<CategoryScope, string> = {
  pin: 'Categorías de Outloops',
  venue: 'Categorías de Venues',
}

type FormState = { key: string; label: string; emoji: string; color: string; sortOrder: string }
const EMPTY_FORM: FormState = { key: '', label: '', emoji: '🏷️', color: '#3C3489', sortOrder: '0' }

export default function CategoriesPage() {
  const deps = useDeps()
  const qc = useQueryClient()
  const [scope, setScope] = useState<CategoryScope>('pin')
  const [modal, setModal] = useState<'create' | 'edit' | null>(null)
  const [editing, setEditing] = useState<Category | null>(null)
  const [form, setForm] = useState<FormState>(EMPTY_FORM)
  const [error, setError] = useState<string | null>(null)

  const { data, isLoading } = useQuery({
    queryKey: ['admin', 'categories', scope],
    queryFn: () => deps.listCategories.execute(scope),
  })

  const invalidate = () => qc.invalidateQueries({ queryKey: ['admin', 'categories'] })

  const createMut = useMutation({
    mutationFn: () => deps.createCategory.execute({
      key: form.key.trim().toLowerCase().replace(/\s+/g, '_'),
      scope,
      label: form.label.trim(),
      emoji: form.emoji.trim(),
      color: form.color.trim(),
      sortOrder: Number(form.sortOrder) || 0,
    }),
    onSuccess: () => { invalidate(); closeModal() },
    onError: (e: Error) => setError(e.message),
  })

  const updateMut = useMutation({
    mutationFn: () => {
      if (!editing) return Promise.resolve()
      return deps.updateCategory.execute(editing.key, editing.scope, {
        label: form.label.trim(),
        emoji: form.emoji.trim(),
        color: form.color.trim(),
        sortOrder: Number(form.sortOrder) || 0,
      })
    },
    onSuccess: () => { invalidate(); closeModal() },
    onError: (e: Error) => setError(e.message),
  })

  const toggleActive = useMutation({
    mutationFn: (cat: Category) =>
      cat.active
        ? deps.deactivateCategory.execute(cat.key, cat.scope)
        : deps.activateCategory.execute(cat.key, cat.scope),
    onSuccess: invalidate,
  })

  function openCreate() {
    setForm(EMPTY_FORM)
    setError(null)
    setModal('create')
  }

  function openEdit(cat: Category) {
    setEditing(cat)
    setForm({ key: cat.key, label: cat.label, emoji: cat.emoji, color: cat.color, sortOrder: String(cat.sortOrder) })
    setError(null)
    setModal('edit')
  }

  function closeModal() {
    setModal(null)
    setEditing(null)
    setError(null)
  }

  return (
    <>
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-mist-050">Categorías</h1>
            <p className="text-sm text-mist-500 mt-0.5">
              {data?.length ?? '—'} categorías · nunca se eliminan, solo se desactivan
            </p>
          </div>
          <Button onClick={openCreate}>
            <Plus className="w-4 h-4" /> Nueva categoría
          </Button>
        </div>

        <div className="flex gap-2">
          {(Object.keys(SCOPE_LABEL) as CategoryScope[]).map((s) => (
            <button
              key={s}
              onClick={() => setScope(s)}
              className={`px-3 py-1.5 rounded-xl text-xs font-medium transition-colors ${
                scope === s
                  ? 'bg-brand-500 text-white'
                  : 'bg-ink-900 border border-ink-700 text-mist-300 hover:border-brand-400'
              }`}
            >
              {SCOPE_LABEL[s]}
            </button>
          ))}
        </div>

        <div className="bg-ink-900 rounded-2xl border border-ink-800 overflow-hidden">
          {isLoading ? (
            <div className="py-20"><Spinner /></div>
          ) : !data?.length ? (
            <EmptyState icon="🏷️" title="Sin categorías" description="Crea la primera categoría para este ámbito" />
          ) : (
            <table className="w-full">
              <thead>
                <tr className="border-b border-ink-800">
                  {['Categoría', 'Clave', 'Color', 'Orden', 'Estado', 'Acciones'].map((h) => (
                    <th key={h} className="px-4 py-3 text-left text-xs font-semibold text-mist-500 uppercase tracking-wide">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-ink-800">
                {data.map((cat) => (
                  <tr key={`${cat.scope}-${cat.key}`} className="hover:bg-ink-950 transition-colors">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <div
                          className="w-8 h-8 rounded-xl flex items-center justify-center text-base"
                          style={{ backgroundColor: `color-mix(in srgb, ${cat.color} 18%, transparent)` }}
                        >
                          {cat.emoji}
                        </div>
                        <p className="text-sm font-medium text-mist-050">{cat.label}</p>
                      </div>
                    </td>
                    <td className="px-4 py-3"><code className="text-xs text-mist-500">{cat.key}</code></td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-1.5">
                        <span className="w-3.5 h-3.5 rounded-full" style={{ backgroundColor: cat.color }} />
                        <span className="text-xs text-mist-500">{cat.color}</span>
                      </div>
                    </td>
                    <td className="px-4 py-3"><span className="text-sm text-mist-300">{cat.sortOrder}</span></td>
                    <td className="px-4 py-3">
                      <Badge variant={cat.active ? 'success' : 'warning'}>
                        {cat.active ? '● Activa' : '○ Desactivada'}
                      </Badge>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-1">
                        <button
                          onClick={() => openEdit(cat)}
                          title="Editar"
                          className="p-1.5 rounded-lg text-mist-500 hover:text-brand-400 hover:bg-brand-500/10 transition-colors"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => toggleActive.mutate(cat)}
                          title={cat.active ? 'Desactivar' : 'Activar'}
                          className={`p-1.5 rounded-lg transition-colors ${
                            cat.active
                              ? 'text-mist-500 hover:text-live-500 hover:bg-live-500/10'
                              : 'text-mist-500 hover:text-brand-400 hover:bg-brand-500/10'
                          }`}
                        >
                          {cat.active ? <XCircle className="w-4 h-4" /> : <CheckCircle className="w-4 h-4" />}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      <Modal
        open={modal !== null}
        onClose={closeModal}
        title={modal === 'create' ? `Nueva categoría — ${SCOPE_LABEL[scope]}` : 'Editar categoría'}
      >
        <div className="space-y-4 mt-3 px-6 pb-6">
          {modal === 'create' && (
            <Input
              label="Clave (sin espacios, ej. arte_urbano)"
              value={form.key}
              onChange={(e) => setForm((f) => ({ ...f, key: e.target.value }))}
              placeholder="arte_urbano"
            />
          )}
          <Input
            label="Nombre visible"
            value={form.label}
            onChange={(e) => setForm((f) => ({ ...f, label: e.target.value }))}
            placeholder="Arte Urbano"
          />
          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Emoji"
              value={form.emoji}
              onChange={(e) => setForm((f) => ({ ...f, emoji: e.target.value }))}
              placeholder="🎨"
            />
            <Input
              label="Color (hex)"
              value={form.color}
              onChange={(e) => setForm((f) => ({ ...f, color: e.target.value }))}
              placeholder="#534AB7"
            />
          </div>
          <Input
            label="Orden"
            type="number"
            value={form.sortOrder}
            onChange={(e) => setForm((f) => ({ ...f, sortOrder: e.target.value }))}
          />

          {error && <p className="text-xs text-live-500">{error}</p>}

          <div className="flex gap-2 pt-1">
            <Button
              onClick={() => (modal === 'create' ? createMut.mutate() : updateMut.mutate())}
              loading={createMut.isPending || updateMut.isPending}
              fullWidth
            >
              {modal === 'create' ? 'Crear categoría' : 'Guardar cambios'}
            </Button>
            <Button variant="secondary" onClick={closeModal} fullWidth>
              Cancelar
            </Button>
          </div>
        </div>
      </Modal>
    </>
  )
}
