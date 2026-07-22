import type { SupabaseClient } from '@supabase/supabase-js'

export interface SimpleOption {
  id: string
  label: string
}

/**
 * Estos helpers solo leen de `venues`/`pins`/`experiences`/`cities` para
 * llenar los selects del formulario de campañas — no son el
 * repositorio de `ad_campaigns` en sí, por eso viven aparte. Devuelven
 * el mínimo de columnas necesarias (nada de lógica de negocio).
 */

export async function listVenueOptions(supabase: SupabaseClient): Promise<SimpleOption[]> {
  const { data, error } = await supabase
    .from('venues')
    .select('id, name')
    .order('name', { ascending: true })
  if (error) throw new Error(error.message)
  return (data ?? []).map((v) => ({ id: v.id as string, label: v.name as string }))
}

export async function listCityOptions(supabase: SupabaseClient): Promise<SimpleOption[]> {
  const { data, error } = await supabase
    .from('cities')
    .select('key, name')
    .eq('active', true)
    .order('name', { ascending: true })
  if (error) throw new Error(error.message)
  return (data ?? []).map((c) => ({ id: c.key as string, label: c.name as string }))
}

/** Si se pasa `venueId`, prioriza pines de ese venue pero igual permite elegir cualquiera. */
export async function listPinOptions(supabase: SupabaseClient): Promise<SimpleOption[]> {
  const { data, error } = await supabase
    .from('pins')
    .select('id, title, venue_id')
    .order('created_at', { ascending: false })
    .limit(200)
  if (error) throw new Error(error.message)
  return (data ?? []).map((p) => ({ id: p.id as string, label: p.title as string }))
}

export async function listExperienceOptions(supabase: SupabaseClient): Promise<SimpleOption[]> {
  const { data, error } = await supabase
    .from('experiences')
    .select('id, title')
    .order('created_at', { ascending: false })
    .limit(200)
  if (error) throw new Error(error.message)
  return (data ?? []).map((e) => ({ id: e.id as string, label: e.title as string }))
}
