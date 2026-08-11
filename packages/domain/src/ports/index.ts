
import { User, Pin, Venue } from '../entities'
import { PinCategoryValue, PinStatusValue, UserGoalValue } from '../value-objects'

export interface PaginationOptions {
  page?: number
  limit?: number
}

export interface PaginatedResult<T> {
  data: T[]
  total: number
  page: number
  limit: number
  hasMore: boolean
}

export interface IUserRepository {
  findById(id: string): Promise<User | null>
  findByUsername(username: string): Promise<User | null>
  save(user: User): Promise<User>
  update(id: string, updates: Partial<{
    username: string
    displayName: string
    avatarUrl: string
    bio: string
    languages: string[]
    interests: string[]
    moodTags: string[]
    isLocal: boolean
    homeCountry: string | null
    goals: UserGoalValue[]
    onboardingCompleted: boolean
  }>): Promise<User>
  findCompatibleUsers(userId: string, limit?: number): Promise<Array<{
    user: User
    score: number
  }>>
  list(opts?: PaginationOptions & {
    search?: string
    verified?: boolean
    isLocal?: boolean
    deactivated?: boolean
    isRealEstateAgent?: boolean
  }): Promise<PaginatedResult<User>>
  ban(id: string, reason: string, actorId?: string | null): Promise<void>
  grantPro(id: string, until: Date, actorId?: string | null): Promise<void>
  revokePro(id: string, actorId?: string | null): Promise<void>
  verify(id: string, actorId?: string | null): Promise<void>
  /** Habilita/deshabilita el flag `is_real_estate_agent` — único requisito
   * (junto con ser admin) para publicar en el módulo de inmuebles. */
  setRealEstateAgent(id: string, value: boolean, actorId?: string | null): Promise<void>
  deactivate(id: string, reason: string | null, actorId?: string | null): Promise<void>
  reactivate(id: string, actorId?: string | null): Promise<void>
}

export interface IPinRepository {
  findById(id: string): Promise<Pin | null>
  findActive(opts?: {
    lat?: number
    lng?: number
    radiusKm?: number
    category?: PinCategoryValue
    userId?: string
  }): Promise<Pin[]>
  create(pin: Omit<Pin['toPlain'] extends () => infer R ? R : never,
    'id' | 'createdAt' | 'memberCount'>): Promise<Pin>
  updateStatus(id: string, status: PinStatusValue): Promise<void>
  expireOldPins(): Promise<number>
  list(opts?: PaginationOptions & {
    status?: PinStatusValue
    category?: PinCategoryValue
    creatorId?: string
  }): Promise<PaginatedResult<Pin>>
  delete(id: string, requesterId: string): Promise<void>
}

export interface IVenueRepository {
  findById(id: string): Promise<Venue | null>
  findActive(opts?: {
    lat?: number
    lng?: number
    radiusKm?: number
    category?: string
  }): Promise<Venue[]>
  create(venue: Omit<Venue['toPlain'] extends () => infer R ? R : never,
    'id' | 'createdAt'>): Promise<Venue>
  update(id: string, updates: Partial<{
    name: string
    category: string
    address: string
    neighborhood: string
    email: string
    phone: string
    city: string
    discountPct: number
    partnerTier: 'basic' | 'premium'
    active: boolean
    photoUrls: string[]
    hours: string
    description: string
  }>): Promise<Venue>
  delete(id: string): Promise<void>
  list(opts?: PaginationOptions & {
    active?: boolean
    category?: string
    partnerTier?: 'basic' | 'premium'
    city?: string
  }): Promise<PaginatedResult<Venue>>
}

export interface IIcebreakerParams {
  pinTitle: string
  pinCategory: string
  members: Array<{
    displayName: string
    interests: string[]
    isLocal: boolean
    homeCountry: string | null
  }>
}

export interface IAIService {
  generateIcebreaker(params: IIcebreakerParams): Promise<string>
  generateBio(interests: string[], goals: string[], isLocal: boolean): Promise<string>
}

export interface IEmailPayload {
  to: string
  subject: string
  html: string
  text?: string
}

export interface IEmailService {
  send(payload: IEmailPayload): Promise<void>
  sendWelcome(to: string, displayName: string): Promise<void>
  sendPinInvite(to: string, inviterName: string, pinTitle: string, pinId: string): Promise<void>
}

export interface IPushPayload {
  userId: string
  title: string
  body: string
  data?: Record<string, string>
}

export interface IPushService {
  send(payload: IPushPayload): Promise<void>
  sendToMany(userIds: string[], payload: Omit<IPushPayload, 'userId'>): Promise<void>
  registerToken(userId: string, token: string, platform: 'android' | 'ios'): Promise<void>
}

export interface IStorageService {
  upload(
    bucket: string,
    path: string,
    file: Blob | Buffer,
    contentType: string
  ): Promise<{ url: string; path: string }>
  delete(bucket: string, path: string): Promise<void>
  getPublicUrl(bucket: string, path: string): string
}

export interface IMetricsRepository {
  getDashboardStats(): Promise<{
    totalUsers: number
    activeUsersToday: number
    activePins: number
    pinsCreatedToday: number
    messagesTotal: number
    messagesToday: number
    newUsersThisWeek: number
    topCategories: Array<{ category: string; count: number }>
  }>
  getUserGrowth(days: number): Promise<Array<{ date: string; count: number }>>
  getPinActivity(days: number): Promise<Array<{ date: string; count: number }>>
}

export interface LegalPolicySection {
  title: string
  body: string[]
}

export interface LegalPolicy {
  slug: string
  title: string
  disclaimer: string | null
  sections: LegalPolicySection[]
  updatedAt: string | null
}

export interface IPolicyRepository {
  /** Todas las políticas legales registradas (para el panel admin). */
  findAll(): Promise<LegalPolicy[]>
  /** Una política puntual por su slug (ej. 'privacy'), para mostrarla en la app. */
  findBySlug(slug: string): Promise<LegalPolicy | null>
  /** Crea o actualiza (upsert) el contenido de una política. Solo admins. */
  upsertPolicy(
    slug: string,
    updates: Partial<{ title: string; disclaimer: string | null; sections: LegalPolicySection[] }>
  ): Promise<void>
}

/**
 * Configuración básica del sitio (nombre, logo, contacto). Es una fila
 * única — antes estos valores vivían hardcodeados en el código de la
 * app (el emoji 📍 como logo, "Outloop" como título). Ahora el panel
 * admin los edita desde /settings y tanto la app como la web los leen
 * en vivo, mismo principio que `LegalPolicy`.
 */
export interface SiteSettings {
  siteName: string
  tagline: string | null
  logoUrl: string | null
  faviconUrl: string | null
  primaryColor: string | null
  supportEmail: string | null
  contactPhone: string | null
  updatedAt: string | null
}

export interface ISiteSettingsRepository {
  /** La fila única de configuración (con defaults si aún no se ha editado). */
  get(): Promise<SiteSettings>
  /** Actualiza uno o más campos. Solo admins. */
  update(updates: Partial<Omit<SiteSettings, 'updatedAt'>>): Promise<void>
}

export interface IAuthService {
  getCurrentUserId(): Promise<string | null>
  signOut(): Promise<void>
  isAdmin(userId: string): Promise<boolean>
}

export interface AppModule {
  key: string
  name: string
  description: string | null
  enabled: boolean
  userConfigurable: boolean
  // Motivo visible para el usuario cuando enabled = false (ej. "en
  // mantenimiento"). Null → la función simplemente se oculta, sin
  // aviso (comportamiento histórico). Aplica a cualquier módulo, no
  // solo a los internos del mapa.
  disabledReason: string | null
  config: Record<string, unknown>
  updatedAt: string | null
}

// Módulo núcleo: no se puede apagar desde /modules. `map` es la
// pantalla de entrada de la app — no tiene sentido de negocio dejarla
// sin navegación principal.
//
// `friends` y `chats` (antes un solo módulo `friends`) SÍ se pueden
// apagar aunque también sean centrales, a propósito: son dos
// funciones independientes (agregar/gestionar amigos vs. mensajería)
// y useModules() ya resuelve cada una por separado en la app — así
// que si una falla se puede apagar sin tumbar la otra. Ver ADMIN
// /modules — solo `map` se muestra con badge "Núcleo" sin toggle.
export const CORE_MODULE_KEYS = ['map'] as const

export interface UserModuleSetting {
  moduleKey: string
  enabled: boolean
  settings: Record<string, unknown>
}

export interface IModuleRepository {
  /** Todos los módulos con su config global (para el panel admin). */
  findAll(): Promise<AppModule[]>
  /** Actualiza el flag global, la razón de apagado y/o la config de un módulo (solo admin). */
  updateModule(key: string, updates: Partial<{ enabled: boolean; disabledReason: string | null; config: Record<string, unknown> }>): Promise<void>
  /** Módulos + resolución final para un usuario puntual (para la app). */
  findEnabledForUser(userId: string): Promise<Array<AppModule & { enabledForUser: boolean }>>
  /** Guarda la preferencia propia de un usuario dentro de un módulo user_configurable. */
  updateUserSetting(userId: string, moduleKey: string, updates: Partial<{ enabled: boolean; settings: Record<string, unknown> }>): Promise<void>
}

// ─── Planes y suscripciones (billing) ──────────────────────────────
// Modelo agnóstico de pasarela de pago: hoy la activación/cobro es
// manual desde el panel admin (transferencia, efectivo, etc.), pero
// `paymentMethod` + `externalReference` quedan listos para cuando se
// conecte Stripe/Wompi/ePayco sin tener que migrar el esquema otra vez.
export type PlanAudience = 'user' | 'venue'
export type BillingPeriod = 'monthly' | 'yearly' | 'one_time'
export type SubscriptionStatus = 'active' | 'trialing' | 'past_due' | 'canceled' | 'expired'

export interface Plan {
  key: string
  audience: PlanAudience
  name: string
  description: string | null
  priceCents: number
  currency: string
  billingPeriod: BillingPeriod
  /**
   * Efecto automático opcional al activarse (déjalo null si el plan no
   * necesita uno — la mayoría de los planes B2B de esta versión no lo usan):
   * - audience 'user' → 'pro' sincroniza profiles.pro_until
   * - audience 'venue' → 'basic' | 'premium' sincroniza venues.partner_tier
   */
  tier: string | null
  /** Solo para planes de comisión (ej. venue_comision_reservas): % que se cobra sobre cada reserva. */
  commissionPct: number | null
  features: string[]
  active: boolean
  sortOrder: number
  createdAt: string
  updatedAt: string | null
}

export interface Subscription {
  id: string
  subscriberType: PlanAudience
  subscriberId: string
  subscriberName: string | null
  planKey: string
  planName: string | null
  status: SubscriptionStatus
  startsAt: string
  currentPeriodEnd: string | null
  canceledAt: string | null
  paymentMethod: string
  externalReference: string | null
  notes: string | null
  createdAt: string
  updatedAt: string | null
}

export interface IPlanRepository {
  findAll(): Promise<Plan[]>
  findByKey(key: string): Promise<Plan | null>
  create(plan: {
    key: string
    audience: PlanAudience
    name: string
    description?: string | null
    priceCents: number
    currency?: string
    billingPeriod: BillingPeriod
    tier?: string | null
    commissionPct?: number | null
    features?: string[]
    active?: boolean
    sortOrder?: number
  }): Promise<void>
  update(key: string, updates: Partial<{
    name: string
    description: string | null
    priceCents: number
    currency: string
    billingPeriod: BillingPeriod
    tier: string | null
    commissionPct: number | null
    features: string[]
    active: boolean
    sortOrder: number
  }>): Promise<void>
  delete(key: string): Promise<void>
}

export interface ISubscriptionRepository {
  findAll(): Promise<Subscription[]>
  findById(id: string): Promise<Subscription | null>
  findBySubscriber(subscriberType: PlanAudience, subscriberId: string): Promise<Subscription | null>
  create(input: {
    subscriberType: PlanAudience
    subscriberId: string
    planKey: string
    status?: SubscriptionStatus
    currentPeriodEnd?: string | null
    paymentMethod?: string
    externalReference?: string | null
    notes?: string | null
  }): Promise<void>
  update(id: string, updates: Partial<{
    planKey: string
    status: SubscriptionStatus
    currentPeriodEnd: string | null
    paymentMethod: string
    externalReference: string | null
    notes: string | null
  }>): Promise<void>
  cancel(id: string): Promise<void>
}

// ─── Releases / auto-actualización ─────────────────────────────────
export type ReleasePlatform = 'web' | 'android' | 'ios'

export interface AppRelease {
  id: string
  platform: ReleasePlatform
  version: string
  buildNumber: number
  minSupportedVersion: string | null
  mandatory: boolean
  downloadUrl: string | null
  sizeBytes: number
  releaseNotes: string | null
  offpeakStartHour: number
  offpeakEndHour: number
  active: boolean
  publishedAt: string | null
  createdAt: string
  updatedAt: string | null
}

export interface IAppReleaseRepository {
  findAll(): Promise<AppRelease[]>
  findLatestActive(platform: ReleasePlatform): Promise<AppRelease | null>
  create(release: {
    platform: ReleasePlatform
    version: string
    buildNumber?: number
    minSupportedVersion?: string | null
    mandatory?: boolean
    downloadUrl?: string | null
    sizeBytes?: number
    releaseNotes?: string | null
    offpeakStartHour?: number
    offpeakEndHour?: number
    active?: boolean
  }): Promise<void>
  update(id: string, updates: Partial<{
    mandatory: boolean
    downloadUrl: string | null
    sizeBytes: number
    releaseNotes: string | null
    offpeakStartHour: number
    offpeakEndHour: number
    active: boolean
    minSupportedVersion: string | null
  }>): Promise<void>
  delete(id: string): Promise<void>
}

// ─── Experiences curadas (eventos de pago, cupo individual o grupal) ──
// Ver MODELO_DE_NEGOCIO.md §2.4 — es venta por evento, NO una
// suscripción: cada Experience es un evento con cupos limitados, y cada
// compra (individual o grupal) es un registro aparte en `bookings`.
export type ExperienceFormat = 'individual' | 'group' | 'both'
export type BookingType = 'individual' | 'group'
export type BookingStatus = 'pending' | 'confirmed' | 'canceled' | 'refunded'

export interface Experience {
  id: string
  title: string
  description: string | null
  venueId: string | null
  venueName: string | null
  format: ExperienceFormat
  priceIndividualCents: number
  priceGroupCents: number | null
  groupMinSize: number
  capacity: number
  bookedCount: number
  startsAt: string
  endsAt: string | null
  active: boolean
  createdAt: string
  updatedAt: string | null
}

export interface ExperienceBooking {
  id: string
  experienceId: string
  experienceTitle: string | null
  bookingType: BookingType
  userId: string
  userName: string | null
  partySize: number
  amountCents: number
  status: BookingStatus
  paymentMethod: string
  notes: string | null
  createdAt: string
}

export interface IExperienceRepository {
  findAll(): Promise<Experience[]>
  findById(id: string): Promise<Experience | null>
  create(input: {
    title: string
    description?: string | null
    venueId?: string | null
    format: ExperienceFormat
    priceIndividualCents: number
    priceGroupCents?: number | null
    groupMinSize?: number
    capacity: number
    startsAt: string
    endsAt?: string | null
    active?: boolean
  }): Promise<void>
  update(id: string, updates: Partial<{
    title: string
    description: string | null
    venueId: string | null
    format: ExperienceFormat
    priceIndividualCents: number
    priceGroupCents: number | null
    groupMinSize: number
    capacity: number
    startsAt: string
    endsAt: string | null
    active: boolean
  }>): Promise<void>
  delete(id: string): Promise<void>
}

export interface IExperienceBookingRepository {
  findAll(): Promise<ExperienceBooking[]>
  findByExperience(experienceId: string): Promise<ExperienceBooking[]>
  create(input: {
    experienceId: string
    bookingType: BookingType
    userId: string
    partySize?: number
    amountCents: number
    status?: BookingStatus
    paymentMethod?: string
    notes?: string | null
  }): Promise<void>
  updateStatus(id: string, status: BookingStatus): Promise<void>
}

// ─── Grupos recurrentes (se reúnen repetidamente, membresía periódica) ─
// A diferencia de Experience (evento puntual), un grupo cobra una
// membresía recurrente. No se modela con `plans`/`subscriptions` porque
// esa tabla asume una sola suscripción activa por usuario a la vez; acá
// un mismo usuario puede pertenecer a varios grupos en simultáneo.
export type GroupCadence = 'weekly' | 'biweekly' | 'monthly'
export type MembershipStatus = 'active' | 'canceled'

export interface ExperienceGroup {
  id: string
  title: string
  description: string | null
  venueId: string | null
  venueName: string | null
  cadence: GroupCadence
  weekday: number | null
  meetingTime: string | null
  capacity: number
  priceCents: number
  currency: string
  memberCount: number
  active: boolean
  createdAt: string
  updatedAt: string | null
}

export interface GroupMembership {
  id: string
  groupId: string
  groupTitle: string | null
  userId: string
  userName: string | null
  status: MembershipStatus
  joinedAt: string
  canceledAt: string | null
  notes: string | null
  createdAt: string
}

export interface IExperienceGroupRepository {
  findAll(): Promise<ExperienceGroup[]>
  findById(id: string): Promise<ExperienceGroup | null>
  create(input: {
    title: string
    description?: string | null
    venueId?: string | null
    cadence: GroupCadence
    weekday?: number | null
    meetingTime?: string | null
    capacity: number
    priceCents: number
    currency?: string
    active?: boolean
  }): Promise<void>
  update(id: string, updates: Partial<{
    title: string
    description: string | null
    venueId: string | null
    cadence: GroupCadence
    weekday: number | null
    meetingTime: string | null
    capacity: number
    priceCents: number
    currency: string
    active: boolean
  }>): Promise<void>
  delete(id: string): Promise<void>
}

export interface IGroupMembershipRepository {
  findAll(): Promise<GroupMembership[]>
  findByGroup(groupId: string): Promise<GroupMembership[]>
  create(input: {
    groupId: string
    userId: string
    notes?: string | null
    createdBy?: string | null
  }): Promise<void>
  cancel(id: string): Promise<void>
}

export interface AdminUser {
  userId: string
  displayName: string
  username: string | null
  avatarUrl: string | null
  grantedBy: string | null
  grantedByName: string | null
  createdAt: string
}

export interface IAdminRepository {
  /** Lista completa de administradores actuales (solo visible para otro admin). */
  listAdmins(): Promise<AdminUser[]>
  /** Busca usuarios candidatos por username/nombre para otorgarles el rol. */
  searchUsers(query: string): Promise<Array<{ id: string; displayName: string; username: string | null; avatarUrl: string | null }>>
  /** Otorga el rol de admin a un usuario. Falla si quien llama no es admin (RLS). */
  grantAdmin(userId: string, grantedBy: string): Promise<void>
  /** Revoca el rol. Falla si es el último admin (trigger de base de datos). */
  revokeAdmin(userId: string): Promise<void>
}

// ─── Categorías dinámicas ───────────────────────────────────────────
// Antes `pins.category` y `venues.category` eran un check constraint
// fijo en SQL (requería migración + deploy para agregar una). Ahora
// viven en `categories`, editables desde el panel admin. Nunca se
// borran (delete) — solo se desactivan (`active = false`), para no
// romper filas históricas de pins/venues que ya las usan.
export type CategoryScope = 'pin' | 'venue'

export interface Category {
  key: string
  scope: CategoryScope
  label: string
  emoji: string
  color: string
  sortOrder: number
  active: boolean
  createdAt: string
  updatedAt: string | null
}

export interface ICategoryRepository {
  findAll(scope?: CategoryScope): Promise<Category[]>
  create(input: {
    key: string
    scope: CategoryScope
    label: string
    emoji: string
    color: string
    sortOrder?: number
  }): Promise<void>
  update(key: string, scope: CategoryScope, updates: Partial<{
    label: string
    emoji: string
    color: string
    sortOrder: number
    active: boolean
  }>): Promise<void>
  /** Nunca hace DELETE — desactiva (`active = false`). */
  deactivate(key: string, scope: CategoryScope): Promise<void>
  activate(key: string, scope: CategoryScope): Promise<void>
}

// ─── Comunidades de interés ─────────────────────────────────────────
// A diferencia de `experience_groups` (clubes que el negocio crea y
// cobra), una `community` la propone cualquier usuario (ej. "Club de
// lectura", "Tarde de tejido") para descubrir gente con el mismo
// hobby. Nace en estado `pending` y un admin la aprueba o rechaza.
// Todo el ciclo de vida (aceptar/rechazar, agregar/quitar miembros,
// eliminar) se gestiona desde el panel admin. La feature completa se
// puede prender/apagar como módulo (tabla `modules`, key='communities').
export type CommunityStatus = 'pending' | 'approved' | 'rejected'
export type CommunityMemberRole = 'owner' | 'member'

export interface Community {
  id: string
  name: string
  description: string | null
  categoryKey: string | null
  emoji: string
  status: CommunityStatus
  rejectionReason: string | null
  capacity: number | null
  city: string | null
  creatorId: string
  creatorName: string | null
  memberCount: number
  approvedBy: string | null
  approvedAt: string | null
  createdAt: string
  updatedAt: string | null
}

export interface CommunityMember {
  communityId: string
  userId: string
  userName: string | null
  userAvatarUrl: string | null
  role: CommunityMemberRole
  joinedAt: string
}

export interface ICommunityRepository {
  findAll(filters?: { status?: CommunityStatus }): Promise<Community[]>
  findById(id: string): Promise<Community | null>
  create(input: {
    name: string
    description?: string | null
    categoryKey?: string | null
    emoji?: string
    capacity?: number | null
    city?: string | null
    creatorId: string
  }): Promise<void>
  update(id: string, updates: Partial<{
    name: string
    description: string | null
    categoryKey: string | null
    emoji: string
    capacity: number | null
  }>): Promise<void>
  approve(id: string, approvedBy: string): Promise<void>
  reject(id: string, approvedBy: string, reason?: string | null): Promise<void>
  /** Eliminación total del grupo — a diferencia de categorías, aquí sí
   * se permite borrar (lo pidió el negocio explícitamente). */
  delete(id: string): Promise<void>
}

// ─── Publicidad (banners patrocinados en el feed) ──────────────────
// Cada campaña pertenece siempre a un `venueId` (columna NOT NULL en
// la base) y opcionalmente puede además enlazar a un pin o una
// experience puntual — `linkType` decide cuál, y el check
// `ad_campaigns_link_matches_type` en la base obliga a que solo el
// campo correspondiente a ese tipo esté seteado (por eso
// `CreateAdCampaign`/`UpdateAdCampaign` limpian los otros dos al
// cambiar `linkType`, para no depender solo del constraint de la
// base y poder mostrar el error antes del roundtrip). `city` filtra
// qué campañas se muestran en cada feed regional. La vigencia real
// (¿se muestra ahora mismo?) la decide `useAdCampaigns` del lado de
// la app cruzando `active` con la ventana `startsAt`/`endsAt` — acá
// solo se administran esos datos.
export type AdCampaignLinkType = 'venue' | 'pin' | 'experience'

export interface AdCampaign {
  id: string
  venueId: string
  subscriptionId: string | null
  headline: string
  subheadline: string | null
  imageUrl: string | null
  city: string
  linkType: AdCampaignLinkType
  linkPinId: string | null
  linkExperienceId: string | null
  startsAt: string
  endsAt: string
  active: boolean
  impressions: number
  createdAt: string
  updatedAt: string | null
  /** Denormalizado solo para mostrar en el listado admin — no se persiste desde acá. */
  venueName?: string | null
}

export interface IAdCampaignRepository {
  findAll(): Promise<AdCampaign[]>
  create(input: {
    venueId: string
    headline: string
    subheadline?: string | null
    imageUrl?: string | null
    city: string
    linkType: AdCampaignLinkType
    linkPinId?: string | null
    linkExperienceId?: string | null
    startsAt: string
    endsAt: string
  }): Promise<void>
  update(id: string, updates: Partial<{
    venueId: string
    headline: string
    subheadline: string | null
    imageUrl: string | null
    city: string
    linkType: AdCampaignLinkType
    linkPinId: string | null
    linkExperienceId: string | null
    startsAt: string
    endsAt: string
    active: boolean
  }>): Promise<void>
  delete(id: string): Promise<void>
  /** Sube la imagen de la tarjeta al bucket `ad-campaigns` y devuelve la URL pública. */
  uploadImage(file: File | Blob, filename: string): Promise<string>
}

export interface ICommunityMemberRepository {
  findByCommunity(communityId: string): Promise<CommunityMember[]>
  add(communityId: string, userId: string, role?: CommunityMemberRole): Promise<void>
  remove(communityId: string, userId: string): Promise<void>
}

// ─── Ícono dinámico del launcher (Android) ─────────────────────────
// Android no permite reemplazar el ícono del launcher con una imagen
// arbitraria bajada de un servidor: solo se puede alternar entre
// variantes ya empaquetadas en el APK (una por cada `activity-alias`
// en AndroidManifest.xml). `bundled` distingue una variante que ya
// está en el build publicado (se puede activar YA) de una recién
// subida por el admin que todavía espera empaquetarse en el próximo
// release (`status: 'pending'`). `autoStartAt`/`autoEndAt` permiten
// programar una variante bundled para que se active sola en una
// ventana de fechas (ej. una campaña de temporada), sin intervención
// manual — si ninguna regla automática está vigente, se usa la que
// tenga `active: true`.
export type AppIconVariantStatus = 'bundled' | 'pending'

export interface AppIconVariant {
  key: string
  name: string
  description: string | null
  foregroundUrl: string | null
  backgroundColor: string
  bundled: boolean
  status: AppIconVariantStatus
  active: boolean
  autoStartAt: string | null
  autoEndAt: string | null
  sortOrder: number
  createdAt: string
  updatedAt: string | null
}

export interface IAppIconVariantRepository {
  findAll(): Promise<AppIconVariant[]>
  /** Sube arte nuevo y crea la fila en `status: 'pending'` (no puede activarse hasta empaquetarse). */
  create(input: {
    key: string
    name: string
    description?: string | null
    foregroundUrl?: string | null
    backgroundColor?: string
    sortOrder?: number
  }): Promise<void>
  update(key: string, updates: Partial<{
    name: string
    description: string | null
    foregroundUrl: string | null
    backgroundColor: string
    autoStartAt: string | null
    autoEndAt: string | null
    sortOrder: number
  }>): Promise<void>
  /** Activa esta variante (desactiva las demás). Solo permitido si `bundled === true`. */
  setActive(key: string): Promise<void>
  /** Marca una variante `pending` como `bundled` — se corre tras empaquetarla en un build nuevo. */
  markBundled(key: string): Promise<void>
  delete(key: string): Promise<void>
  uploadArt(file: File | Blob, filename: string): Promise<string>
}

// ─── Notificaciones ─────────────────────────────────────────────────
// Solo in-app (Realtime) — el proyecto no usa Firebase, así que no hay
// push nativo real posible en Android sin FCM. Una notificación puede
// ir a todos los usuarios (`targetType: 'all'`) o a uno solo
// (`targetType: 'user'` + `targetUserId`). El estado de lectura NO
// vive en la fila de la notificación (sería imposible de llevar para
// un broadcast a todos) — vive aparte, en `notification_reads`, una
// fila por (notificación, usuario) que la marcó leída.
export type NotificationTargetType = 'all' | 'user'

export interface Notification {
  id: string
  title: string
  body: string
  data: Record<string, unknown> | null
  imageUrl: string | null
  targetType: NotificationTargetType
  targetUserId: string | null
  createdBy: string | null
  createdAt: string
}

/** Notificación tal como la ve un usuario puntual, con su propio estado de lectura mezclado. */
export interface UserNotification extends Notification {
  read: boolean
  readAt: string | null
}

/** Lado admin: crear/listar/borrar. Vive en outloop-admin. */
export interface INotificationRepository {
  findAll(): Promise<Notification[]>
  create(input: {
    title: string
    body: string
    data?: Record<string, unknown> | null
    imageUrl?: string | null
    targetType: NotificationTargetType
    targetUserId?: string | null
  }): Promise<Notification>
  delete(id: string): Promise<void>
}

/** Lado app: lo que ve y puede hacer el usuario logueado. Vive en outloop-app. */
export interface IUserNotificationRepository {
  findForUser(userId: string): Promise<UserNotification[]>
  unreadCount(userId: string): Promise<number>
  markRead(notificationId: string, userId: string): Promise<void>
  markAllRead(userId: string): Promise<void>
  // Marca como leídas todas las notificaciones del usuario cuyo campo
  // `data` (jsonb) tenga `data[matchKey] === matchValue` — pensado para
  // sincronizar la campana con la acción real que la resuelve (abrir
  // el chat, aceptar/rechazar una solicitud, responder una invitación),
  // sin que el usuario tenga que ir a la campana a marcarla a mano.
  markReadByData(userId: string, matchKey: string, matchValue: string): Promise<void>
}
