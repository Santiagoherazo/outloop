import { createClient } from '@/lib/supabase/client'

/**
 * Registra un evento básico de un venue (vista, clic en "cómo llegar",
 * clic en "llamar") para las estadísticas de su dashboard. Fire-and-
 * forget a propósito: si falla, no queremos romper ni demorar nada de
 * la experiencia del usuario en el mapa por un insert de analítica.
 */
export function trackVenueEvent(venueId: string, eventType: 'view' | 'click_directions' | 'click_call') {
  const supabase = createClient()
  supabase.from('venue_events').insert({ venue_id: venueId, event_type: eventType }).then(() => {})
}
