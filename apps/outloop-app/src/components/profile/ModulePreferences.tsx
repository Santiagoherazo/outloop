'use client'

import { ToggleLeft, ToggleRight } from 'lucide-react'
import { useModules } from '@/lib/hooks/useModules'

export function ModulePreferences() {
  const { modules, isLoading, setPreference } = useModules()

  const configurable = (modules ?? []).filter(m => m.enabled && m.userConfigurable)

  if (isLoading || configurable.length === 0) return null

  return (
    <div className="border-t border-ink-700 pt-4 space-y-1">
      <p className="text-xs font-semibold text-mist-500 uppercase tracking-wide px-1 mb-2">
        Preferencias
      </p>
      {configurable.map((mod) => (
        <button
          key={mod.key}
          onClick={() => setPreference.mutate({ key: mod.key, enabled: !mod.enabledForUser })}
          disabled={setPreference.isPending}
          className="w-full flex items-center justify-between px-1 py-2.5 rounded-xl hover:bg-ink-950 transition-colors"
        >
          <div className="text-left">
            <p className="text-sm font-medium text-mist-050">{mod.name}</p>
            {mod.description && <p className="text-xs text-mist-500">{mod.description}</p>}
          </div>
          {mod.enabledForUser
            ? <ToggleRight className="w-8 h-8 text-brand-500 shrink-0" />
            : <ToggleLeft className="w-8 h-8 text-ink-700 shrink-0" />
          }
        </button>
      ))}
    </div>
  )
}
