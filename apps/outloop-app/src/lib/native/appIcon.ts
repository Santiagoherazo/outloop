import { registerPlugin } from '@capacitor/core'

/**
 * Puente hacia AppIconPlugin.java (android/app/.../AppIconPlugin.java).
 * Solo funciona en Android nativo — en web/iOS no hay implementación
 * registrada, así que cada llamado se protege con `isNativePlatform()`
 * antes de invocar (ver AppIconSync.tsx).
 */
export interface AppIconPlugin {
  /**
   * Intenta activar la variante `key`. Si esa key no está empaquetada
   * en este build (`success: false, reason: 'not_bundled'`), el
   * llamador no debe reintentar — hace falta una nueva versión de la
   * app que la incluya.
   *
   * `silent`: pasar `true` cuando se sabe que la app está en background
   * (ej. `document.visibilityState === 'hidden'`) — en ese caso el lado
   * nativo mata el proceso para refrescar el ícono pero NO fuerza que
   * la app vuelva a foreground (el usuario la dejó atrás a propósito;
   * forzarla de vuelta sería peor que no tocar nada). Con `silent: false`
   * (default), el nativo sí se relanza solo después del kill, pensado
   * para el caso en que el cambio se dispara con la app visible.
   */
  setIcon(options: { key: string; silent?: boolean }): Promise<{ success: boolean; key: string; changed?: boolean; reason?: string }>
  /** Key actualmente aplicada en el dispositivo (persistida en SharedPreferences nativo). */
  getIcon(): Promise<{ key: string }>
  /** Keys que este build sabe aplicar sin necesitar una actualización. */
  listBundledKeys(): Promise<{ keys: string[] }>
}

export const AppIcon = registerPlugin<AppIconPlugin>('AppIcon')
