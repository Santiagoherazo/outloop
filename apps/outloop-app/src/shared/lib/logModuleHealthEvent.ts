import { createClient } from '@/lib/supabase/client'

/**
 * Best-effort: guarda un error atrapado por FeatureBoundary o por un
 * error.tsx en `module_health_events` para que /monitoring (admin) lo
 * vea. Nunca debe poder tumbar nada — si el insert mismo falla (sin
 * red, RLS, lo que sea), se traga el error y sigue. El punto de este
 * logueo es justamente ser una red de seguridad; una red de seguridad
 * que puede lanzar excepciones no sirve como red de seguridad.
 */
export function logModuleHealthEvent(moduleKey: string, error: Error, route?: string) {
  try {
    const supabase = createClient()
    supabase.auth.getUser().then(({ data: { user } }) => {
      supabase.from('module_health_events').insert({
        module_key: moduleKey,
        message: error.message?.slice(0, 2000) ?? 'Error sin mensaje',
        stack: error.stack?.slice(0, 4000) ?? null,
        route: route ?? (typeof window !== 'undefined' ? window.location.pathname : null),
        user_id: user?.id ?? null,
      }).then(({ error: insertError }) => {
        if (insertError) console.error('[logModuleHealthEvent] no se pudo guardar:', insertError.message)
      })
    })
  } catch (e) {
    console.error('[logModuleHealthEvent] falló por completo:', e)
  }
}
