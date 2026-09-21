
// Antes un enum fijo; ahora las categorías viven en la tabla `categories`
// (editable desde /categories en el admin), así que el tipo se relaja a
// string. `CATEGORY_META` se conserva como fallback estático para el
// primer render antes de que cargue `useCategories()`.
export type PinCategory = string

export type PinStatus = 'active' | 'full' | 'expired' | 'cancelled'
export type PinDuration = '1h' | '3h' | 'today'
export type FriendshipStatus = 'pending' | 'accepted' | 'blocked'

export type UserGoal = 'networking' | 'friends' | 'experiences' | 'romantic'

export type PropertyListingType = 'venta' | 'arriendo'
export type PropertyType = 'apartamento' | 'casa' | 'local' | 'oficina' | 'lote' | 'finca'
export type PropertyStatus = 'active' | 'sold' | 'rented' | 'inactive'

export interface Profile {
  id: string
  username: string | null
  display_name: string
  avatar_url: string | null
  bio: string | null
  languages: string[]
  interests: string[]
  mood_tags: string[]
  goals: UserGoal[]
  is_local: boolean
  home_country: string | null
  verified: boolean
  is_real_estate_agent: boolean
  pro_until: string | null
  onboarding_completed: boolean
  banned: boolean
  ban_reason: string | null
  deactivated: boolean
  deactivated_at: string | null
  deactivation_reason: string | null
  created_at: string
}

/**
 * Módulo "Promoción de Inmuebles" — ver
 * supabase/migrations/setup.sql (sección PROMOCIÓN DE INMUEBLES).
 * `featured` es admin-only (protegido por trigger en la DB, no solo
 * en el frontend); no hay flujo de pago conectado todavía, es gratis.
 */
export interface Property {
  id: string
  owner_id: string
  title: string
  description: string | null
  listing_type: PropertyListingType
  property_type: PropertyType
  price: number
  currency: string
  area_m2: number | null
  bedrooms: number | null
  bathrooms: number | null
  address: string | null
  neighborhood: string | null
  city: string
  lat: number
  lng: number
  photo_urls: string[]
  contact_phone: string | null
  contact_whatsapp: string | null
  status: PropertyStatus
  featured: boolean
  created_at: string
  updated_at: string | null
  owner?: Profile
}


export interface Pin {
  id: string
  creator_id: string
  title: string
  description: string | null
  category: PinCategory
  lat: number
  lng: number
  city: string
  venue_id: string | null
  venue_name: string | null
  max_members: number
  expires_at: string
  status: PinStatus
  meeting_point: string | null
  created_at: string
  featured_until: string | null
  // Solo trae 5 campos (ver usePins.ts) — es lo único que necesita
  // PinCard para el avatar del creador en la lista. Si algún consumidor
  // llega a necesitar más del perfil del creador, hay que ampliar el
  // select en usePins.ts primero y recién entonces este tipo.
  creator?: Pick<Profile, 'id' | 'display_name' | 'avatar_url' | 'is_local' | 'home_country'>
  member_count?: number
  members?: PinMember[]
  is_member?: boolean
}

export interface PinMember {
  pin_id: string
  user_id: string
  joined_at: string
  status: 'active' | 'left'
  confirmed_attendance: boolean
  profile?: Profile
}

export interface Message {
  id: string
  pin_id: string
  sender_id: string
  content: string
  type: 'text' | 'system' | 'icebreaker'
  created_at: string
  sender?: Profile
}

export interface Friendship {
  id: string
  requester_id: string
  addressee_id: string
  status: FriendshipStatus
  created_at: string
  updated_at: string
  requester?: Profile
  addressee?: Profile
}

export interface PinInvite {
  id: string
  pin_id: string
  inviter_id: string
  invitee_id: string
  status: 'pending' | 'accepted' | 'declined'
  created_at: string
  pin?: Pin
  inviter?: Profile
}

export interface DirectMessage {
  id: string
  sender_id: string
  receiver_id: string
  content: string | null
  media_url: string | null
  media_type: 'image' | 'video' | 'audio' | null
  expires_at: string | null
  delivered_at: string | null
  seen_at: string | null
  created_at: string
  sender?: Profile
  receiver?: Profile
}

export interface FriendLocation {
  user_id: string
  lat: number
  lng: number
  sharing_with: string[]
  updated_at: string
  profile?: Profile
}

export interface Story {
  id: string
  author_id: string
  media_url: string
  media_type: 'image' | 'video'
  caption: string | null
  expires_at: string
  view_count: number
  created_at: string
  author?: Profile
  viewed?: boolean
}

export const CATEGORY_META: Record<
  PinCategory,
  { label: string; emoji: string; color: string; bg: string }
> = {
  tech:             { label: 'Tech & Networking', emoji: '💻', color: '#5AC8FA', bg: 'rgba(255,255,255,0.06)' },
  arte:             { label: 'Arte & Cultura',    emoji: '🎨', color: '#F472B6', bg: 'rgba(255,255,255,0.06)' },
  naturaleza:       { label: 'Naturaleza',        emoji: '🌿', color: '#4ADE80', bg: 'rgba(255,255,255,0.06)' },
  social:           { label: 'Social',            emoji: '🎉', color: '#FB923C', bg: 'rgba(255,255,255,0.06)' },
  food:             { label: 'Food & Coffee',     emoji: '☕', color: '#F2794F', bg: 'rgba(255,255,255,0.06)' },
  nuevos_comienzos: { label: 'Nuevos Comienzos',  emoji: '🌱', color: '#2DD4BF', bg: 'rgba(255,255,255,0.06)' },
}

export const DURATION_OPTIONS: { value: PinDuration; label: string; hours: number }[] = [
  { value: '1h',    label: '1 hora',    hours: 1  },
  { value: '3h',    label: '3 horas',   hours: 3  },
  { value: 'today', label: 'Hasta hoy', hours: 12 },
]

// Igual que PinCategory: ahora vive en `categories` (scope='venue').
export type VenueCategory = string

export interface Venue {
  id: string
  name: string
  category: VenueCategory
  lat: number
  lng: number
  city: string
  address: string | null
  neighborhood: string | null
  email: string | null
  phone: string | null
  discount_pct: number
  partner_tier: 'basic' | 'premium'
  active: boolean
  photo_urls: string[]
  hours: string | null
  description: string | null
  created_at: string
}

// Tarjeta patrocinada — exclusiva para aliados ya verificados en
// `venues` (ver supabase/migrations/2026-advertising-and-vip.sql).
// Nunca marcas externas. `link_type` decide a dónde navega al
// tocarla: siempre contenido real de la app, nunca una URL externa.
export type AdLinkType = 'venue' | 'pin' | 'experience'

export interface AdCampaign {
  id: string
  venue_id: string
  headline: string
  subheadline: string | null
  image_url: string | null
  city: string
  link_type: AdLinkType
  link_pin_id: string | null
  link_experience_id: string | null
  starts_at: string
  ends_at: string
  venue?: Pick<Venue, 'id' | 'name' | 'category'> | null
}

export interface City {
  key: string
  name: string
  center_lat: number
  center_lng: number
  radius_km: number
  active: boolean
}

export const VENUE_CATEGORY_META: Record<VenueCategory, { label: string; emoji: string; color: string }> = {
  cafe:       { label: 'Café',         emoji: '☕', color: '#E8A33D' },
  bar:        { label: 'Bar',          emoji: '🍸', color: '#E86A9B' },
  restaurant: { label: 'Restaurante',  emoji: '🍽️', color: '#F2794F' },
  coworking:  { label: 'Coworking',    emoji: '💼', color: '#5B9BEF' },
  arte:       { label: 'Arte & Cultura', emoji: '🎨', color: '#F472B6' },
  deporte:    { label: 'Deporte',      emoji: '⚽', color: '#3FD9A0' },
}

// Fallback usado cuando `venue.category` no coincide con ninguna key de
// arriba (dato viejo/corrupto o categoría nueva agregada solo en la BD),
// para que el mapa nunca truene por un valor inesperado.
export const VENUE_CATEGORY_FALLBACK = { label: 'Aliado', emoji: '🤝', color: '#3C3489' }

export type SupportTicketType = 'bug' | 'suggestion' | 'complaint' | 'account' | 'other'
export type SupportTicketStatus = 'open' | 'in_progress' | 'resolved' | 'closed'

export interface SupportTicket {
  id: string
  user_id: string
  type: SupportTicketType
  subject: string
  message: string
  status: SupportTicketStatus
  admin_response: string | null
  resolved_at: string | null
  created_at: string
  user?: Profile
}

export const SUPPORT_TYPE_META: Record<SupportTicketType, { label: string; emoji: string }> = {
  bug:        { label: 'Reportar un error', emoji: '🐛' },
  suggestion: { label: 'Sugerencia o mejora', emoji: '💡' },
  complaint:  { label: 'Queja', emoji: '⚠️' },
  account:    { label: 'Mi cuenta', emoji: '👤' },
  other:      { label: 'Otro', emoji: '💬' },
}

// Reportes de usuarios/contenido (moderación) — distinto de
// SupportTicket, que es para soporte técnico/soporte al usuario.
export type ReportReason =
  | 'harassment'
  | 'inappropriate_content'
  | 'fake_profile'
  | 'scam'
  | 'spam'
  | 'safety_concern'
  | 'other'

export type ReportStatus = 'pending' | 'reviewed' | 'dismissed'

export interface Report {
  id: string
  reporter_id: string
  target_id: string
  pin_id: string | null
  reason: ReportReason
  details: string | null
  status: ReportStatus
  created_at: string
}

export const REPORT_REASON_META: Record<ReportReason, { label: string; emoji: string }> = {
  harassment:            { label: 'Acoso o comportamiento abusivo', emoji: '🚫' },
  inappropriate_content: { label: 'Contenido inapropiado', emoji: '🔞' },
  fake_profile:          { label: 'Perfil falso o suplantación', emoji: '🎭' },
  scam:                  { label: 'Estafa o fraude', emoji: '💸' },
  spam:                  { label: 'Spam o publicidad no deseada', emoji: '📢' },
  safety_concern:        { label: 'Me siento inseguro/a', emoji: '⚠️' },
  other:                 { label: 'Otro motivo', emoji: '💬' },
}
