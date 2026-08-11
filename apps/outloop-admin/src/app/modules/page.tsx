'use client'

import { useState, useEffect } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import {
  ToggleLeft, ToggleRight, Settings2, Users, Globe, Code2, SlidersHorizontal, Plus, Trash2,
} from 'lucide-react'
import { Badge, Spinner, EmptyState, Modal, Button, Input, cn } from '@outloop/ui'
import { createClient } from '@/shared/supabase/client'
import { SupabaseModuleRepository } from '@/modules/modules/infrastructure/SupabaseModuleRepository'
import { ListModules, ToggleModule, UpdateModuleConfig } from '@/modules/modules/application'
import { CORE_MODULE_KEYS, type AppModule } from '@outloop/domain'

function useDeps() {
  const supabase = createClient()
  const repo = new SupabaseModuleRepository(supabase)
  return {
    listModules: new ListModules(repo),
    toggleModule: new ToggleModule(repo),
    updateModuleConfig: new UpdateModuleConfig(repo),
  }
}

// ─── Editor de config: por campos (toggles/texto) o JSON crudo ─────

type FieldKind = 'boolean' | 'number' | 'string' | 'json'

interface ConfigField {
  key: string
  kind: FieldKind
  value: unknown
  raw: string // representación en texto, usada para number/string/json mientras se edita
}

function kindOf(value: unknown): FieldKind {
  if (typeof value === 'boolean') return 'boolean'
  if (typeof value === 'number') return 'number'
  if (typeof value === 'string') return 'string'
  return 'json' // objetos, arrays, null → se editan como JSON puntual
}

function toFields(config: Record<string, unknown>): ConfigField[] {
  return Object.entries(config).map(([key, value]) => {
    const kind = kindOf(value)
    return {
      key,
      kind,
      value,
      raw: kind === 'json' ? JSON.stringify(value, null, 2) : String(value),
    }
  })
}

function fieldsToConfig(fields: ConfigField[]): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  for (const f of fields) out[f.key] = f.value
  return out
}

export default function ModulesPage() {
  const deps = useDeps()
  const qc = useQueryClient()
  const [configModal, setConfigModal] = useState<AppModule | null>(null)
  const [disableModal, setDisableModal] = useState<AppModule | null>(null)
  const [disableReason, setDisableReason] = useState('')
  const [viewMode, setViewMode] = useState<'fields' | 'json'>('fields')
  const [fields, setFields] = useState<ConfigField[]>([])
  const [jsonDraft, setJsonDraft] = useState('')
  const [configError, setConfigError] = useState('')
  const [newFieldKey, setNewFieldKey] = useState('')
  const [newFieldKind, setNewFieldKind] = useState<FieldKind>('boolean')

  const { data: modules, isLoading } = useQuery({
    queryKey: ['admin', 'modules'],
    queryFn: () => deps.listModules.execute(),
  })

  // Si dos admins tienen /modules abierto a la vez, que el cambio de
  // uno le llegue al otro sin que tenga que recargar.
  useEffect(() => {
    const supabase = createClient()
    const channel = supabase
      .channel('admin-modules-live')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'modules' }, () => {
        qc.invalidateQueries({ queryKey: ['admin', 'modules'] })
      })
      .subscribe()
    return () => { supabase.removeChannel(channel) }
  }, [qc])

  const [toggleError, setToggleError] = useState('')

  const toggle = useMutation({
    mutationFn: ({ key, enabled, reason }: { key: string; enabled: boolean; reason?: string }) =>
      deps.toggleModule.execute(key, enabled, reason),
    onSuccess: () => {
      setToggleError('')
      setDisableModal(null)
      setDisableReason('')
      qc.invalidateQueries({ queryKey: ['admin', 'modules'] })
    },
    onError: (err: Error) => setToggleError(err.message),
  })

  const openDisableModal = (mod: AppModule) => {
    setDisableModal(mod)
    setDisableReason('')
    setToggleError('')
  }

  const updateConfig = useMutation({
    mutationFn: ({ key, config }: { key: string; config: Record<string, unknown> }) =>
      deps.updateModuleConfig.execute(key, config),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin', 'modules'] })
      setConfigModal(null)
    },
    onError: (err: Error) => setConfigError(err.message),
  })

  const openConfig = (mod: AppModule) => {
    setConfigModal(mod)
    setFields(toFields(mod.config ?? {}))
    setJsonDraft(JSON.stringify(mod.config ?? {}, null, 2))
    setViewMode('fields')
    setConfigError('')
    setNewFieldKey('')
    setNewFieldKind('boolean')
  }

  // Al cambiar de modo, sincroniza el otro para que nunca se pierdan cambios
  const switchTo = (mode: 'fields' | 'json') => {
    setConfigError('')
    if (mode === 'json' && viewMode === 'fields') {
      setJsonDraft(JSON.stringify(fieldsToConfig(fields), null, 2))
    }
    if (mode === 'fields' && viewMode === 'json') {
      try {
        const parsed = JSON.parse(jsonDraft)
        if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
          setConfigError('El JSON debe ser un objeto de configuración (clave: valor).')
          return
        }
        setFields(toFields(parsed))
      } catch {
        setConfigError('JSON inválido — corrígelo antes de pasar a la vista de campos.')
        return
      }
    }
    setViewMode(mode)
  }

  const updateFieldValue = (key: string, updates: Partial<ConfigField>) => {
    setFields((prev) => prev.map((f) => (f.key === key ? { ...f, ...updates } : f)))
  }

  const removeField = (key: string) => {
    setFields((prev) => prev.filter((f) => f.key !== key))
  }

  const addField = () => {
    const key = newFieldKey.trim()
    if (!key) return
    if (fields.some((f) => f.key === key)) {
      setConfigError(`Ya existe un campo "${key}"`)
      return
    }
    const defaults: Record<FieldKind, unknown> = { boolean: false, number: 0, string: '', json: {} }
    const value = defaults[newFieldKind]
    setFields((prev) => [
      ...prev,
      { key, kind: newFieldKind, value, raw: newFieldKind === 'json' ? '{}' : String(value) },
    ])
    setNewFieldKey('')
    setConfigError('')
  }

  const saveConfig = () => {
    if (!configModal) return
    setConfigError('')

    if (viewMode === 'json') {
      try {
        const parsed = JSON.parse(jsonDraft)
        if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
          setConfigError('El JSON debe ser un objeto de configuración (clave: valor).')
          return
        }
        updateConfig.mutate({ key: configModal.key, config: parsed })
      } catch {
        setConfigError('JSON inválido — revisa la sintaxis antes de guardar.')
      }
      return
    }

    // Modo campos: valida y castea los campos numéricos/JSON antes de guardar
    const casted: ConfigField[] = []
    for (const f of fields) {
      if (f.kind === 'number') {
        const n = Number(f.raw)
        if (Number.isNaN(n)) {
          setConfigError(`El campo "${f.key}" no es un número válido`)
          return
        }
        casted.push({ ...f, value: n })
      } else if (f.kind === 'string') {
        casted.push({ ...f, value: f.raw })
      } else if (f.kind === 'json') {
        try {
          casted.push({ ...f, value: JSON.parse(f.raw) })
        } catch {
          setConfigError(`El campo "${f.key}" tiene JSON inválido`)
          return
        }
      } else {
        casted.push(f)
      }
    }
    updateConfig.mutate({ key: configModal.key, config: fieldsToConfig(casted) })
  }

  return (
    <>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-mist-050">Módulos</h1>
          <p className="text-sm text-mist-500 mt-0.5">
            Activa, desactiva y configura cada función de la app de forma independiente.
            Los módulos marcados con <Users className="w-3 h-3 inline" /> también permiten que
            cada usuario ajuste su propia preferencia (solo si el módulo sigue prendido acá).
          </p>
        </div>

        {toggleError && (
          <p className="text-xs text-live-500 bg-live-500/10 rounded-xl px-3 py-2">{toggleError}</p>
        )}

        {isLoading ? (
          <div className="py-20"><Spinner /></div>
        ) : !modules?.length ? (
          <EmptyState icon="🧩" title="Sin módulos" description="No hay módulos registrados aún" />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {modules.map((mod) => {
              const isCore = (CORE_MODULE_KEYS as readonly string[]).includes(mod.key)
              return (
              <div
                key={mod.key}
                className="bg-ink-900 rounded-2xl border border-ink-800 p-5 flex flex-col gap-3"
              >
                <div className="flex items-start justify-between">
                  <div>
                    <div className="flex items-center gap-2">
                      <p className="text-sm font-semibold text-mist-050">{mod.name}</p>
                      {mod.userConfigurable && (
                        <span title="Los usuarios pueden ajustar su propia preferencia">
                          <Users className="w-3.5 h-3.5 text-mist-500" />
                        </span>
                      )}
                      <span title="Control global — afecta a todos los usuarios">
                        <Globe className="w-3.5 h-3.5 text-mist-300" />
                      </span>
                    </div>
                    <p className="text-xs text-mist-500 mt-1">{mod.description}</p>
                  </div>
                  {isCore ? (
                    <span
                      title="Módulo núcleo — no se puede desactivar, es la pantalla de entrada de la app"
                      className="shrink-0 flex items-center gap-1 bg-ink-800 text-mist-300 text-[10px] font-semibold uppercase tracking-wide rounded-full px-2.5 py-1"
                    >
                      🔒 Núcleo
                    </span>
                  ) : (
                    <button
                      onClick={() => (mod.enabled ? openDisableModal(mod) : toggle.mutate({ key: mod.key, enabled: true }))}
                      disabled={toggle.isPending}
                      className="shrink-0"
                      aria-label={mod.enabled ? `Desactivar ${mod.name}` : `Activar ${mod.name}`}
                    >
                      {mod.enabled ? (
                        <ToggleRight className="w-9 h-9 text-brand-400" />
                      ) : (
                        <ToggleLeft className="w-9 h-9 text-mist-300" />
                      )}
                    </button>
                  )}
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-ink-800">
                  <Badge variant={mod.enabled ? 'success' : 'default'}>
                    {mod.enabled ? 'Activo' : 'Inactivo'}
                  </Badge>
                  <button
                    onClick={() => openConfig(mod)}
                    className="flex items-center gap-1 text-xs font-medium text-mist-500 hover:text-brand-400 transition-colors"
                  >
                    <Settings2 className="w-3.5 h-3.5" />
                    Configurar
                  </button>
                </div>
                {!mod.enabled && mod.disabledReason && (
                  <p className="text-xs text-mist-500 bg-ink-800/50 rounded-lg px-2.5 py-1.5">
                    Razón: {mod.disabledReason}
                  </p>
                )}
              </div>
            )})}
          </div>
        )}
      </div>

      <Modal
        open={!!configModal}
        onClose={() => setConfigModal(null)}
        title={configModal ? `Configuración — ${configModal.name}` : ''}
      >
        <div className="space-y-4">
          {/* Selector de vista: campos (toggles/texto) vs JSON crudo */}
          <div className="inline-flex rounded-xl bg-ink-800 p-1">
            <button
              onClick={() => switchTo('fields')}
              className={cn(
                'flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors',
                viewMode === 'fields' ? 'bg-brand-500 text-white' : 'text-mist-500 hover:text-mist-050'
              )}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              Campos
            </button>
            <button
              onClick={() => switchTo('json')}
              className={cn(
                'flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors',
                viewMode === 'json' ? 'bg-brand-500 text-white' : 'text-mist-500 hover:text-mist-050'
              )}
            >
              <Code2 className="w-3.5 h-3.5" />
              JSON
            </button>
          </div>

          {viewMode === 'fields' ? (
            <div className="space-y-3">
              {fields.length === 0 && (
                <p className="text-xs text-mist-500">Este módulo no tiene campos de configuración todavía. Agrega uno abajo.</p>
              )}
              {fields.map((f) => (
                <div key={f.key} className="flex items-start gap-2 bg-ink-800/50 rounded-xl p-3">
                  <div className="flex-1 min-w-0 space-y-1.5">
                    <p className="text-xs font-mono text-mist-300">{f.key}</p>
                    {f.kind === 'boolean' ? (
                      <button
                        onClick={() => updateFieldValue(f.key, { value: !f.value })}
                        className="flex items-center gap-2"
                      >
                        {f.value ? (
                          <ToggleRight className="w-8 h-8 text-brand-400" />
                        ) : (
                          <ToggleLeft className="w-8 h-8 text-mist-300" />
                        )}
                        <span className="text-xs text-mist-500">{f.value ? 'Activado' : 'Desactivado'}</span>
                      </button>
                    ) : f.kind === 'number' ? (
                      <Input
                        type="number"
                        value={f.raw}
                        onChange={(e) => updateFieldValue(f.key, { raw: e.target.value })}
                      />
                    ) : f.kind === 'string' ? (
                      <Input
                        value={f.raw}
                        onChange={(e) => updateFieldValue(f.key, { raw: e.target.value })}
                      />
                    ) : (
                      <textarea
                        value={f.raw}
                        onChange={(e) => updateFieldValue(f.key, { raw: e.target.value })}
                        rows={3}
                        spellCheck={false}
                        className="w-full font-mono text-xs rounded-xl border border-ink-700 p-2.5 bg-ink-900 focus:outline-none focus:ring-2 focus:ring-brand-500"
                      />
                    )}
                  </div>
                  <button
                    onClick={() => removeField(f.key)}
                    className="p-1.5 rounded-lg text-mist-500 hover:text-live-500 hover:bg-ink-800 transition-colors shrink-0"
                    aria-label={`Eliminar ${f.key}`}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}

              {/* Agregar un nuevo campo de configuración */}
              <div className="flex items-end gap-2 pt-1">
                <div className="flex-1">
                  <Input
                    label="Nuevo campo"
                    placeholder="ej. max_participantes"
                    value={newFieldKey}
                    onChange={(e) => setNewFieldKey(e.target.value)}
                  />
                </div>
                <select
                  value={newFieldKind}
                  onChange={(e) => setNewFieldKind(e.target.value as FieldKind)}
                  className="h-11 rounded-xl border border-ink-700 bg-ink-800 px-2.5 text-sm text-mist-050 focus:outline-none focus:ring-2 focus:ring-brand-500"
                >
                  <option value="boolean">Sí/No</option>
                  <option value="string">Texto</option>
                  <option value="number">Número</option>
                  <option value="json">JSON</option>
                </select>
                <Button variant="secondary" onClick={addField}>
                  <Plus className="w-4 h-4" />
                </Button>
              </div>
            </div>
          ) : (
            <textarea
              value={jsonDraft}
              onChange={(e) => setJsonDraft(e.target.value)}
              rows={10}
              className="w-full font-mono text-xs rounded-xl border border-ink-700 p-3 focus:outline-none focus:ring-2 focus:ring-brand-500"
              spellCheck={false}
            />
          )}

          {configError && <p className="text-xs text-live-500">{configError}</p>}
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setConfigModal(null)}>Cancelar</Button>
            <Button onClick={saveConfig} loading={updateConfig.isPending}>Guardar</Button>
          </div>
        </div>
      </Modal>

      <Modal
        open={!!disableModal}
        onClose={() => setDisableModal(null)}
        title={disableModal ? `Desactivar — ${disableModal.name}` : ''}
      >
        <div className="space-y-4">
          <p className="text-sm text-mist-500">
            Opcional: escribe una razón (ej. &quot;en mantenimiento, volvemos pronto&quot;).
            Si la dejas vacía, la función simplemente desaparece de la app sin ningún aviso.
          </p>
          <textarea
            value={disableReason}
            onChange={(e) => setDisableReason(e.target.value)}
            rows={3}
            placeholder="Razón (opcional)"
            className="w-full text-sm rounded-xl border border-ink-700 p-2.5 bg-ink-900 focus:outline-none focus:ring-2 focus:ring-brand-500"
          />
          {toggleError && <p className="text-xs text-live-500">{toggleError}</p>}
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setDisableModal(null)}>Cancelar</Button>
            <Button
              onClick={() => disableModal && toggle.mutate({ key: disableModal.key, enabled: false, reason: disableReason })}
              loading={toggle.isPending}
            >
              Desactivar
            </Button>
          </div>
        </div>
      </Modal>
    </>
  )
}
