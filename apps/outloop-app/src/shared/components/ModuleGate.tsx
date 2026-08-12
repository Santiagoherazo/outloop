'use client'

import type { ReactNode } from 'react'
import { AlertTriangle } from 'lucide-react'
import { useModules } from '@/lib/hooks/useModules'

interface ModuleGateProps {
  moduleKey: string
  children: ReactNode
  // Qué mostrar si el módulo está apagado y el admin NO dejó una
  // razón. Por defecto null — se oculta en silencio, igual que el
  // patrón que ya usan stories/communities/support/etc.
  fallback?: ReactNode
  // Fuerza el aviso de mantenimiento aunque no haya razón puesta.
  // Pensado para pantallas completas a las que se llega navegando
  // directo (ej. /friends/chat/[id]) — ahí desaparecer en silencio
  // confunde más de lo que ayuda.
  alwaysShowNotice?: boolean
}

/**
 * Envuelve una función gobernada por el sistema de módulos (ver
 * useModules()). Si el módulo está prendido, renderiza los children
 * normal. Si está apagado:
 *   - con razón puesta por el admin (o alwaysShowNotice) → aviso de
 *     mantenimiento con esa razón
 *   - sin razón → fallback (por defecto, nada)
 *
 * Uso:
 *   <ModuleGate moduleKey="chats" alwaysShowNotice>
 *     <DirectChat ... />
 *   </ModuleGate>
 */
export function ModuleGate({ moduleKey, children, fallback = null, alwaysShowNotice = false }: ModuleGateProps) {
  const { isEnabled, getModule, isLoading } = useModules()

  if (isLoading) return null
  if (isEnabled(moduleKey)) return <>{children}</>

  const reason = getModule(moduleKey)?.disabledReason
  if (reason || alwaysShowNotice) {
    return <MaintenanceNotice reason={reason ?? undefined} />
  }
  return <>{fallback}</>
}

export function MaintenanceNotice({ reason }: { reason?: string }) {
  return (
    <div className="flex-1 flex flex-col items-center justify-center text-center px-8 py-16 gap-2">
      <AlertTriangle className="w-6 h-6 text-mist-500" />
      <p className="text-sm font-medium text-mist-300">Esta función no está disponible por ahora</p>
      {reason && <p className="text-xs text-mist-500 max-w-xs">{reason}</p>}
    </div>
  )
}
