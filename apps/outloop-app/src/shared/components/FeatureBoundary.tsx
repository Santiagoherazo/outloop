'use client'

import { Component, type ReactNode } from 'react'
import { logModuleHealthEvent } from '@/shared/lib/logModuleHealthEvent'

interface FeatureBoundaryProps {
  children: ReactNode
  // Nombre corto para el log — no se le muestra al usuario, es para
  // poder identificar en la consola/Sentry qué widget se cayó cuando
  // hay varios montados en la misma pantalla.
  name: string
  // Qué mostrar en el lugar del widget roto. Por defecto, nada (el
  // widget simplemente desaparece) — apropiado para cosas secundarias
  // como la campana o un carrusel de stories, donde un hueco en
  // blanco es mejor que un mensaje de error llamativo por algo que ni
  // siquiera es el contenido principal de la pantalla.
  fallback?: ReactNode
}

interface FeatureBoundaryState {
  hasError: boolean
}

/**
 * Aísla fallos de UN widget/feature para que un error de render ahí
 * no se propague hacia arriba y tumbe TODA la pantalla (o, si el
 * widget está montado a nivel de layout como la campana o el nav
 * inferior, TODA la app). Antes no existía ningún ErrorBoundary en
 * el proyecto — cualquier excepción durante el render, sin importar
 * cuán aislada fuera la función que la tiraba, rompía todo lo demás
 * con ella.
 *
 * React solo soporta error boundaries como class components (no hay
 * equivalente en hooks todavía) — por eso esto no es una función.
 *
 * Uso:
 *   <FeatureBoundary name="notification-bell">
 *     <NotificationBell />
 *   </FeatureBoundary>
 */
export class FeatureBoundary extends Component<FeatureBoundaryProps, FeatureBoundaryState> {
  state: FeatureBoundaryState = { hasError: false }

  static getDerivedStateFromError() {
    return { hasError: true }
  }

  componentDidCatch(error: Error, info: { componentStack?: string | null }) {
    console.error(`[FeatureBoundary:${this.props.name}]`, error, info.componentStack)
    logModuleHealthEvent(this.props.name, error)
  }

  render() {
    if (this.state.hasError) {
      return this.props.fallback ?? null
    }
    return this.props.children
  }
}
