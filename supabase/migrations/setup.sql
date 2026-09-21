-- ══════════════════════════════════════════════════════════════════
-- OUTLOOP — Setup completo unificado v2
-- Base de datos limpia (fresh). Ejecutar UNA sola vez.
-- ══════════════════════════════════════════════════════════════════

-- ─── 1. Extensions ────────────────────────────────────────────────
create extension if not exists "uuid-ossp";
create extension if not exists pg_cron;

-- ══════════════════════════════════════════════════════════════════
-- 2. TABLAS (orden: sin dependencias primero)
-- ══════════════════════════════════════════════════════════════════

-- profiles
create table if not exists public.profiles (
  id                   uuid references auth.users(id) on delete cascade primary key,
  username             text unique,
  display_name         text not null default '',
  avatar_url           text,
  bio                  text,
  languages            text[]      default '{}',
  interests            text[]      default '{}',
  mood_tags            text[]      default '{}',
  goals                text[]      default '{}',
  is_local             boolean     default false,
  home_country         text,
  verified             boolean     default false,
  pro_until            timestamptz,
  onboarding_completed boolean     default false,
  banned               boolean     default false,
  ban_reason           text,
  banned_at            timestamptz,
  -- Desactivación: distinta de `banned` (sanción). No borra datos, solo
  -- oculta la cuenta y la bloquea hasta reactivarla. Ver `user_status_history`.
  deactivated          boolean     not null default false,
  deactivated_at       timestamptz,
  deactivation_reason  text,
  created_at           timestamptz default now()
);

-- venues
create table if not exists public.venues (
  id            uuid primary key default uuid_generate_v4(),
  name          text not null unique check (length(name) between 1 and 100),
  category      text not null default 'cafe'
                  check (category in ('cafe','bar','restaurant','coworking','arte','deporte')),
  lat           double precision not null,
  lng           double precision not null,
  address       text check (address is null or length(address) <= 200),
  neighborhood  text,
  email         text,
  phone         text,
  discount_pct  integer     default 10,
  partner_tier  text        default 'basic' check (partner_tier in ('basic','premium')),
  active        boolean     default false,
  photo_urls    text[]      default '{}',
  hours         text check (hours is null or length(hours) <= 100),
  description   text check (description is null or length(description) <= 800),
  created_at    timestamptz default now()
);

-- Por si `venues` ya existía de una corrida anterior sin estas columnas.
alter table public.venues add column if not exists email text;
alter table public.venues add column if not exists phone text;

-- Retrofit para bases ya existentes: el `create table if not exists` de
-- arriba no altera una tabla que ya existe, así que estos checks se
-- agregan explícitamente. Sin límite de longitud, `venues.*` era uno de
-- los vectores del XSS almacenado corregido en MapView.tsx (además de
-- higiene de input general).
alter table public.venues drop constraint if exists venues_name_check;
alter table public.venues add constraint venues_name_check
  check (length(name) between 1 and 100);
alter table public.venues drop constraint if exists venues_address_check;
alter table public.venues add constraint venues_address_check
  check (address is null or length(address) <= 200);
alter table public.venues drop constraint if exists venues_hours_check;
alter table public.venues add constraint venues_hours_check
  check (hours is null or length(hours) <= 100);
alter table public.venues drop constraint if exists venues_description_check;
alter table public.venues add constraint venues_description_check
  check (description is null or length(description) <= 800);

-- ══════════════════════════════════════════════════════════════════
-- DASHBOARD DE NEGOCIOS (outloop-venues)
-- ══════════════════════════════════════════════════════════════════
-- Quién puede administrar cada venue desde /dashboard. Dos formas de
-- llegar acá: (1) el dueño se registra solo desde el landing público
-- (crea su cuenta + su venue en el mismo flujo, se auto-asigna como
-- 'owner' — ver policy más abajo), o (2) un admin lo invita por email
-- desde outloop-admin (crea la fila con user_id null + accepted_at
-- null hasta que la persona complete la invitación de Supabase Auth y
-- quede vinculada).
create table if not exists public.venue_members (
  id           uuid primary key default uuid_generate_v4(),
  venue_id     uuid references public.venues(id) on delete cascade not null,
  user_id      uuid references auth.users(id) on delete cascade,
  email        text not null,
  role         text not null default 'owner' check (role in ('owner','staff')),
  invited_by   uuid references auth.users(id) on delete set null,
  invited_at   timestamptz default now(),
  accepted_at  timestamptz,
  created_at   timestamptz default now(),
  unique (venue_id, email)
);
create index if not exists venue_members_user  on public.venue_members (user_id);
create index if not exists venue_members_venue on public.venue_members (venue_id);

-- security definer para evitar recursión de RLS al chequear membresía
-- desde las policies de venues/venue_promotions/venue_events.
create or replace function public.is_venue_member(check_venue_id uuid, check_user_id uuid)
returns boolean as $$
  select exists (
    select 1 from public.venue_members
    where venue_id = check_venue_id and user_id = check_user_id and accepted_at is not null
  );
$$ language sql security definer;

create or replace function public.is_venue_owner(check_venue_id uuid, check_user_id uuid)
returns boolean as $$
  select exists (
    select 1 from public.venue_members
    where venue_id = check_venue_id and user_id = check_user_id
      and role = 'owner' and accepted_at is not null
  );
$$ language sql security definer;

-- Beneficios/promos con vigencia propia — separado del discount_pct
-- fijo de `venues` para poder tener varias promos rotando en el
-- tiempo (ej. "2x1 martes" en junio, "20% en julio") sin perder el
-- descuento base que ya se muestra en el mapa.
create table if not exists public.venue_promotions (
  id            uuid primary key default uuid_generate_v4(),
  venue_id      uuid references public.venues(id) on delete cascade not null,
  title         text not null check (length(title) between 1 and 80),
  description   text check (description is null or length(description) <= 400),
  discount_pct  integer check (discount_pct is null or discount_pct between 0 and 100),
  active        boolean not null default true,
  starts_at     timestamptz not null default now(),
  ends_at       timestamptz,
  created_by    uuid references auth.users(id) on delete set null,
  created_at    timestamptz default now(),
  constraint venue_promotions_window check (ends_at is null or ends_at > starts_at)
);
create index if not exists venue_promotions_venue on public.venue_promotions (venue_id);

-- Estadísticas básicas — un evento por cada vez que alguien ve el
-- venue en el mapa desde outloop-app. Deliberadamente mínimo (nombre
-- de evento + venue + fecha, nada de datos personales) para no
-- necesitar retención/anonimización especial.
create table if not exists public.venue_events (
  id          uuid primary key default uuid_generate_v4(),
  venue_id    uuid references public.venues(id) on delete cascade not null,
  event_type  text not null check (event_type in ('view','click_directions','click_call')),
  created_at  timestamptz default now()
);
create index if not exists venue_events_venue_date on public.venue_events (venue_id, created_at);

-- pins
create table if not exists public.pins (
  id             uuid primary key default uuid_generate_v4(),
  creator_id     uuid references public.profiles(id) on delete cascade not null,
  title          text not null check (length(title) between 1 and 80),
  description    text check (description is null or length(description) <= 500),
  category       text not null check (category in ('tech','arte','naturaleza','social','food','nuevos_comienzos')),
  lat            double precision not null,
  lng            double precision not null,
  venue_id       uuid references public.venues(id),
  venue_name     text,
  max_members    integer     not null default 6 check (max_members between 2 and 12),
  expires_at     timestamptz not null,
  status         text        not null default 'active' check (status in ('active','full','expired','cancelled')),
  meeting_point  text check (meeting_point is null or length(meeting_point) <= 200),
  created_at     timestamptz default now()
);

-- Retrofit para bases ya existentes (ver comentario en venues arriba).
-- pins.title es el campo del hallazgo de XSS almacenado en MapView.tsx.
alter table public.pins drop constraint if exists pins_title_check;
alter table public.pins add constraint pins_title_check
  check (length(title) between 1 and 80);
alter table public.pins drop constraint if exists pins_description_check;
alter table public.pins add constraint pins_description_check
  check (description is null or length(description) <= 500);
alter table public.pins drop constraint if exists pins_meeting_point_check;
alter table public.pins add constraint pins_meeting_point_check
  check (meeting_point is null or length(meeting_point) <= 200);

create index if not exists pins_status_expires on public.pins(status, expires_at);
create index if not exists pins_category       on public.pins(category);
create index if not exists pins_creator        on public.pins(creator_id);
create index if not exists pins_location       on public.pins(lat, lng);

-- pin_members
create table if not exists public.pin_members (
  pin_id               uuid references public.pins(id) on delete cascade,
  user_id              uuid references public.profiles(id) on delete cascade,
  joined_at            timestamptz default now(),
  status               text        default 'active' check (status in ('active','left')),
  confirmed_attendance boolean     default false,
  rating_venue         integer     check (rating_venue between 1 and 5),
  rating_group         integer     check (rating_group between 1 and 5),
  primary key (pin_id, user_id)
);
create index if not exists pin_members_user on public.pin_members(user_id);
create index if not exists pin_members_pin  on public.pin_members(pin_id);

-- pin_messages
create table if not exists public.pin_messages (
  id          uuid primary key default uuid_generate_v4(),
  pin_id      uuid references public.pins(id) on delete cascade not null,
  sender_id   uuid references public.profiles(id) on delete cascade not null,
  content     text not null,
  type        text default 'text' check (type in ('text','system','icebreaker')),
  created_at  timestamptz default now()
);
create index if not exists messages_pin on public.pin_messages(pin_id, created_at);

-- icebreakers
create table if not exists public.icebreakers (
  pin_id        uuid references public.pins(id) on delete cascade primary key,
  content       text not null,
  generated_at  timestamptz default now(),
  model_used    text default 'gemini-1.5-flash'
);

-- friendships
create table if not exists public.friendships (
  id            uuid primary key default uuid_generate_v4(),
  requester_id  uuid references public.profiles(id) on delete cascade not null,
  addressee_id  uuid references public.profiles(id) on delete cascade not null,
  status        text not null default 'pending' check (status in ('pending','accepted','blocked')),
  created_at    timestamptz default now(),
  updated_at    timestamptz default now(),
  constraint no_self_friendship check (requester_id != addressee_id),
  constraint unique_friendship  unique (requester_id, addressee_id)
);
create index if not exists friendships_requester on public.friendships(requester_id);
create index if not exists friendships_addressee on public.friendships(addressee_id);
create index if not exists friendships_status    on public.friendships(status);

-- pin_invites
create table if not exists public.pin_invites (
  id          uuid primary key default uuid_generate_v4(),
  pin_id      uuid references public.pins(id) on delete cascade not null,
  inviter_id  uuid references public.profiles(id) on delete cascade not null,
  invitee_id  uuid references public.profiles(id) on delete cascade not null,
  status      text not null default 'pending' check (status in ('pending','accepted','declined')),
  created_at  timestamptz default now(),
  constraint no_self_invite    check (inviter_id != invitee_id),
  constraint unique_pin_invite unique (pin_id, invitee_id)
);
create index if not exists pin_invites_invitee on public.pin_invites(invitee_id, status);
create index if not exists pin_invites_pin     on public.pin_invites(pin_id);

-- direct_messages
create table if not exists public.direct_messages (
  id           uuid primary key default uuid_generate_v4(),
  sender_id    uuid references public.profiles(id) on delete cascade not null,
  receiver_id  uuid references public.profiles(id) on delete cascade not null,
  content      text,
  media_url    text,
  media_type   text check (media_type in ('image','video','audio')),
  expires_at   timestamptz,
  delivered_at timestamptz,
  seen_at      timestamptz,
  created_at   timestamptz default now(),
  constraint dm_has_content check (content is not null or media_url is not null),
  constraint no_self_dm     check (sender_id != receiver_id)
);
create index if not exists dm_receiver on public.direct_messages(receiver_id, created_at desc);
create index if not exists dm_sender   on public.direct_messages(sender_id,   created_at desc);
create index if not exists dm_expires  on public.direct_messages(expires_at) where expires_at is not null;

-- friend_locations
create table if not exists public.friend_locations (
  user_id       uuid references public.profiles(id) on delete cascade primary key,
  lat           double precision not null,
  lng           double precision not null,
  sharing_with  uuid[]      default '{}',
  updated_at    timestamptz default now()
);

-- stories
create table if not exists public.stories (
  id          uuid primary key default uuid_generate_v4(),
  author_id   uuid references public.profiles(id) on delete cascade not null,
  media_url   text not null,
  media_type  text not null check (media_type in ('image','video')),
  caption     text,
  expires_at  timestamptz not null default (now() + interval '24 hours'),
  view_count  integer     default 0,
  created_at  timestamptz default now()
);
create index if not exists stories_author  on public.stories(author_id);
create index if not exists stories_expires on public.stories(expires_at);

-- story_views
create table if not exists public.story_views (
  story_id   uuid references public.stories(id) on delete cascade,
  viewer_id  uuid references public.profiles(id) on delete cascade,
  viewed_at  timestamptz default now(),
  primary key (story_id, viewer_id)
);

-- admin_users
create table if not exists public.admin_users (
  user_id    uuid references auth.users(id) on delete cascade primary key,
  granted_by uuid references auth.users(id) on delete set null,
  created_at timestamptz default now()
);

-- reports
-- `reason` con taxonomía fija (antes texto libre): necesario para poder
-- priorizar y sacar métricas del piloto de moderación (cuántos reportes
-- por categoría, cuáles requieren respuesta más urgente). `reviewed_by`
-- + `resolution_note` quedan como rastro de auditoría de qué admin
-- resolvió cada reporte y por qué — antes solo se sabía el estado
-- final, sin quién ni por qué.
create table if not exists public.reports (
  id              uuid primary key default uuid_generate_v4(),
  reporter_id     uuid references public.profiles(id) on delete cascade not null,
  target_id       uuid references public.profiles(id) on delete cascade not null,
  pin_id          uuid references public.pins(id) on delete set null,
  reason          text not null check (reason in (
                     'harassment', 'inappropriate_content', 'fake_profile',
                     'scam', 'spam', 'safety_concern', 'other'
                   )),
  details         text check (details is null or length(details) <= 1000),
  status          text not null default 'pending' check (status in ('pending','reviewed','dismissed')),
  reviewed_by     uuid references auth.users(id) on delete set null,
  reviewed_at     timestamptz,
  resolution_note text check (resolution_note is null or length(resolution_note) <= 1000),
  created_at      timestamptz default now(),
  constraint no_self_report check (reporter_id != target_id)
);
create index if not exists reports_status on public.reports(status, created_at desc);
create index if not exists reports_target on public.reports(target_id);

-- Evita spam de reportes: el mismo reportante no puede abrir dos
-- reportes PENDIENTES sobre el mismo target por el mismo motivo (y el
-- mismo pin, si aplica). Puede volver a reportar si el anterior ya se
-- resolvió (reviewed/dismissed) — por ejemplo, si la conducta se repite.
create unique index if not exists reports_no_duplicate_pending
  on public.reports (reporter_id, target_id, reason, coalesce(pin_id, '00000000-0000-0000-0000-000000000000'))
  where (status = 'pending');

-- module_health_events — lo que capturan FeatureBoundary/error.tsx
-- (ver apps/outloop-app/src/shared/components/FeatureBoundary.tsx)
-- cuando un widget o pantalla se rompe en el cliente. `module_key`
-- guarda el nombre del boundary que lo atrapó (no necesariamente un
-- key de `modules` — ej. "bottom-nav" no es un módulo togglable, es
-- solo el nombre del widget). No hay FK a `modules(key)` a propósito:
-- un boundary puede envolver cosas que no son módulos, y no queremos
-- que un typo en el nombre del boundary rompa el propio logueo de
-- errores.
create table if not exists public.module_health_events (
  id           uuid primary key default uuid_generate_v4(),
  module_key   text not null check (length(module_key) between 1 and 100),
  message      text not null check (length(message) <= 2000),
  stack        text check (stack is null or length(stack) <= 4000),
  route        text check (route is null or length(route) <= 300),
  user_id      uuid references auth.users(id) on delete set null,
  created_at   timestamptz default now()
);
create index if not exists module_health_events_module on public.module_health_events(module_key, created_at desc);
create index if not exists module_health_events_recent on public.module_health_events(created_at desc);

-- Historial de acciones de moderación/estado de cuenta hechas desde el
-- admin (ban, verificación, Pro otorgado/quitado, desactivación,
-- reactivación). Nunca se borran datos de un usuario: si una cuenta se
-- da de baja, queda registrada acá en vez de desaparecer.
create table if not exists public.user_status_history (
  id         uuid primary key default uuid_generate_v4(),
  user_id    uuid references public.profiles(id) on delete cascade not null,
  action     text not null check (action in (
               'banned', 'verified', 'pro_granted', 'pro_revoked',
               'deactivated', 'reactivated',
               'real_estate_agent_granted', 'real_estate_agent_revoked'
             )),
  reason     text,
  actor_id   uuid references auth.users(id) on delete set null,
  created_at timestamptz default now()
);
create index if not exists user_status_history_user on public.user_status_history(user_id, created_at desc);

-- Sistema de módulos activables/configurables. El equipo de Outloop
-- controla `enabled` (interruptor global) y `config` (ajustes globales:
-- límites, features internas, etc.) desde el panel admin. Si un módulo
-- tiene `user_configurable = true`, cada usuario puede además prender/
-- apagar su propia preferencia y guardar su config en
-- user_module_settings — pero solo tiene efecto si el módulo sigue
-- habilitado globalmente (ver función public.is_module_enabled_for más abajo).
create table if not exists public.modules (
  key                text primary key,
  name               text not null,
  description        text,
  enabled            boolean not null default true,
  user_configurable  boolean not null default false,
  -- Motivo visible para el usuario cuando enabled = false (ej. "en
  -- mantenimiento, volvemos pronto"). Genérico para cualquier módulo,
  -- no solo mapa/chat. Si es null y el módulo está apagado, la UI
  -- simplemente oculta la función sin mostrar aviso (comportamiento
  -- de siempre) — esto es opt-in, no rompe módulos existentes.
  disabled_reason    text,
  config             jsonb not null default '{}'::jsonb,
  updated_at         timestamptz default now(),
  updated_by         uuid references auth.users(id) on delete set null
);

create table if not exists public.user_module_settings (
  user_id     uuid references auth.users(id) on delete cascade not null,
  module_key  text references public.modules(key) on delete cascade not null,
  enabled     boolean not null default true,
  settings    jsonb not null default '{}'::jsonb,
  updated_at  timestamptz default now(),
  primary key (user_id, module_key)
);

-- ══════════════════════════════════════════════════════════════════
-- 3. FUNCIONES
-- ══════════════════════════════════════════════════════════════════

-- Auto-crear perfil al registrarse (incluye onboarding_completed = false)
create or replace function public.handle_new_user()
returns trigger as $$
begin
  insert into public.profiles (id, display_name, avatar_url, onboarding_completed)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'full_name',
             new.raw_user_meta_data->>'name',
             split_part(new.email, '@', 1),
             'Usuario'),
    new.raw_user_meta_data->>'avatar_url',
    false
  )
  on conflict (id) do nothing;
  return new;
end;
$$ language plpgsql security definer;

-- Rechaza el insert si el pin ya está lleno, y marca 'full' apenas se
-- alcanza el máximo. ANTES esto era un trigger AFTER INSERT: dejaba
-- pasar el insert que rompe el límite y recién marcaba 'full' después
-- — un TOCTOU clásico (time-of-check-time-of-use). Si dos o más
-- personas se unían casi al mismo tiempo, las dos leían
-- `status: 'active'` en el cliente, las dos insertaban, y el trigger
-- marcaba 'full' recién cuando ya era tarde: el grupo terminaba con
-- más miembros que max_members. Como todo el modelo de seguridad
-- física de Outloop depende de que el "grupo pequeño" sea
-- efectivamente pequeño, esto no era cosmético — ver checklist de
-- lanzamiento, sección 10.
--
-- Fix: BEFORE INSERT + `select ... for update` sobre la fila del pin.
-- El `for update` serializa los joins concurrentes al MISMO pin: si
-- dos inserts llegan casi juntos, el segundo queda bloqueado en el
-- `select` hasta que la transacción del primero termine (commit o
-- rollback) — recién ahí lee el conteo ya actualizado, así que nunca
-- ve un número desactualizado. El costo es serializar los joins de un
-- mismo pin entre sí (no afecta joins a pines distintos, esos no
-- comparten el lock).
create or replace function public.check_pin_capacity()
returns trigger as $$
declare
  v_max   integer;
  v_count integer;
begin
  select max_members into v_max
  from public.pins
  where id = new.pin_id
  for update;

  if v_max is null then
    raise exception 'Este outloop ya no existe';
  end if;

  select count(*) into v_count
  from public.pin_members
  where pin_id = new.pin_id and status = 'active';

  if v_count >= v_max then
    raise exception 'Este outloop ya está lleno';
  end if;

  if v_count + 1 >= v_max then
    update public.pins set status = 'full' where id = new.pin_id;
  end if;

  return new;
end;
$$ language plpgsql security definer;

-- Incrementar contador de vistas en historia
create or replace function public.handle_story_view()
returns trigger as $$
begin
  update public.stories set view_count = view_count + 1 where id = new.story_id;
  return new;
end;
$$ language plpgsql security definer;

-- Verificar si un usuario es admin
create or replace function public.is_admin(check_user_id uuid)
returns boolean as $$
  select exists (select 1 from public.admin_users where user_id = check_user_id);
$$ language sql security definer;

-- Bloqueo global entre dos perfiles. `friendships.status = 'blocked'`
-- existía como valor de enum desde siempre, pero hasta este cambio no
-- había ninguna acción de UI que lo usara ni ningún lugar del backend
-- que lo verificara más allá de esa misma fila de amistad puntual —
-- alguien bloqueado igual podía ver y unirse a tus outloops. Esta
-- función es la fuente de verdad única para "¿hay un bloqueo entre
-- estas dos personas, en cualquier dirección?" — se usa en las
-- policies de `pins` y `pin_members` de más abajo. Los DMs ya
-- quedaban cubiertos solos (su policy de insert exige
-- status = 'accepted', que un bloqueo pisa). Ver checklist de
-- lanzamiento, sección 5.
create or replace function public.is_blocked_between(a uuid, b uuid)
returns boolean as $$
  select exists (
    select 1 from public.friendships
    where status = 'blocked'
      and ((requester_id = a and addressee_id = b)
        or (requester_id = b and addressee_id = a))
  );
$$ language sql security definer set search_path = public stable;

-- Sin esto, la policy de insert de pin_members de más abajo tendría un
-- punto ciego: si mira el creator_id con una subquery normal a
-- `pins`, esa subquery queda sujeta a la MISMA policy de RLS de
-- `pins` que ya oculta el pin a quien está bloqueado — entonces la
-- subquery devuelve NULL, is_blocked_between(auth.uid(), null) da
-- false (nunca hay fila que matchee un addressee/requester null), y
-- el chequeo de bloqueo queda desactivado justo para el caso que
-- importa. security definer bypasea esa RLS para esta única lectura
-- puntual (nada más se expone).
create or replace function public.get_pin_creator(p_pin_id uuid)
returns uuid as $$
  select creator_id from public.pins where id = p_pin_id;
$$ language sql security definer set search_path = public stable;

-- `profiles.banned`/`profiles.deactivated` existían desde antes (con su
-- historial en user_status_history y protegidos contra auto-edición en
-- protect_profile_admin_columns), pero hasta ahora NINGUNA policy de
-- escritura los verificaba — banear a alguien no le impedía seguir
-- creando pines, uniéndose, o mandando mensajes. Esta función es la
-- fuente de verdad única para "¿esta cuenta puede seguir operando?",
-- usada en las policies de insert de más abajo (pins, pin_members,
-- direct_messages, friendships, pin_messages, properties). No se
-- aplica a SELECT a propósito — alguien baneado/desactivado sigue
-- pudiendo ver lo que ya existía, solo no puede generar contenido
-- nuevo. Ver auditoría de seguridad, ronda 2.
create or replace function public.is_active_user(check_user_id uuid)
returns boolean as $$
  select coalesce(
    (select not (banned or deactivated) from public.profiles where id = check_user_id),
    false
  );
$$ language sql security definer set search_path = public stable;

-- Hasta ahora, el 2FA (MFA) enrolado por un usuario en /security era
-- puramente cosmético a nivel de datos: signInWithPassword() ya deja
-- una sesión válida (AAL1) apenas la contraseña es correcta, ANTES de
-- que la persona vea la pantalla del código — y ninguna policy de RLS
-- en todo el schema condicionaba el acceso al nivel de assurance de
-- la sesión. La pantalla de "ingresa tu código" en login/page.tsx era
-- un `if` de React, no una barrera real: cualquiera con la contraseña
-- podía usar ese token AAL1 para leer/escribir todo vía la API REST
-- de Supabase directo, saltándose el 2FA por completo. Ver auditoría
-- de seguridad, ronda 2, y la documentación oficial de Supabase sobre
-- MFA (que es explícita en que esto hay que resolverlo acá, en RLS,
-- no en el cliente).
--
-- Esta función es el patrón que la propia documentación de Supabase
-- recomienda: si la cuenta tiene un factor de MFA verificado
-- enrolado, exige aal2; si no tiene 2FA activado, aal1 alcanza (no
-- se le puede exigir 2FA a quien nunca lo activó).
create or replace function public.session_meets_aal_requirement()
returns boolean
language sql
security definer
set search_path = public, auth, extensions
stable
as $$
  select case
    when auth.uid() is null then true
    -- Bug encontrado en producción: esta policy se aplica SIN excepción
    -- a cada tabla del schema (ver el loop más abajo), incluidas las de
    -- administración (modules, admin_users, etc). Si un admin activaba
    -- 2FA en su propia cuenta — algo esperable, no un caso raro — su
    -- sesión quedaba en aal1 en cualquier momento en que no hubiera
    -- completado el challenge recién, y CUALQUIER operación suya en
    -- TODA la base quedaba bloqueada en silencio (RLS restrictive no
    -- tira error, simplemente el update afecta 0 filas). Así se veía
    -- como "el módulo no se deja apagar" sin ningún mensaje de error.
    -- Un admin ya pasó su propio control de acceso (estar en
    -- admin_users) — este requisito de aal2 fue pensado para proteger
    -- los datos de UN usuario común contra su propia sesión
    -- comprometida, no para el panel de administración.
    when public.is_admin(auth.uid()) then true
    when exists (
      select 1 from auth.mfa_factors
      where user_id = auth.uid() and status = 'verified'
    ) then coalesce(auth.jwt()->>'aal', 'aal1') = 'aal2'
    else true
  end;
$$;

-- Se aplica como policy RESTRICTIVE (no permissive) a cada tabla del
-- schema public — a diferencia de las policies normales (que se
-- combinan con OR), las restrictive se combinan con AND: esta tiene
-- que cumplirse SIEMPRE, sin importar qué otra policy permissive ya
-- haya dado luz verde. service_role e inserts hechos desde dentro de
-- funciones security definer (create_pin_with_consent, block_user,
-- etc.) no pasan por acá — corren con los privilegios del dueño de
-- la función, no del rol de la sesión — así que a esas funciones
-- puntuales se les agregó el mismo chequeo a mano adentro.
--
-- Este bloque se aplica al FINAL del archivo (ver el final de
-- setup.sql) — tiene que correr después de que TODAS las tablas ya
-- existan, si no se queda afuera cualquiera creada más adelante.

-- Bloquea a otro usuario de forma atómica: pisa cualquier
-- pending/accepted previo en cualquier dirección, y corta también el
-- compartir ubicación en vivo en las dos direcciones — sacar a alguien
-- de tu `friend_locations.sharing_with` es una operación sobre TU
-- propia fila (RLS te lo permite directo desde el cliente), pero
-- sacarte de LA DE ELLOS no (esa fila es de ellos) — de ahí que esto
-- tenga que ser security definer en vez de resolverse con dos updates
-- sueltos desde el cliente.
create or replace function public.block_user(p_target_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
begin
  if v_user_id is null then
    raise exception 'Debes iniciar sesión';
  end if;
  if v_user_id = p_target_id then
    raise exception 'No puedes bloquearte a ti mismo';
  end if;

  delete from public.friendships
  where (requester_id = v_user_id and addressee_id = p_target_id)
     or (requester_id = p_target_id and addressee_id = v_user_id);

  insert into public.friendships (requester_id, addressee_id, status)
  values (v_user_id, p_target_id, 'blocked');

  update public.friend_locations
  set sharing_with = array_remove(sharing_with, p_target_id)
  where user_id = v_user_id;

  update public.friend_locations
  set sharing_with = array_remove(sharing_with, v_user_id)
  where user_id = p_target_id;
end;
$$;

grant execute on function public.block_user(uuid) to authenticated;

create or replace function public.unblock_user(p_target_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
begin
  if v_user_id is null then
    raise exception 'Debes iniciar sesión';
  end if;

  delete from public.friendships
  where status = 'blocked'
    and ((requester_id = v_user_id and addressee_id = p_target_id)
      or (requester_id = p_target_id and addressee_id = v_user_id));
end;
$$;

grant execute on function public.unblock_user(uuid) to authenticated;

-- Combina el flag global (modules.enabled) con la preferencia del
-- usuario (user_module_settings.enabled), cuando el módulo la permite.
-- Si el módulo está apagado globalmente, nadie lo ve, sin excepción.
-- Si está prendido globalmente pero no es user_configurable, todos lo
-- ven igual. Si es user_configurable, el usuario decide (por defecto
-- prendido si nunca ha guardado una preferencia).
create or replace function public.is_module_enabled_for(p_user_id uuid, p_key text)
returns boolean as $$
declare
  v_enabled boolean;
  v_user_configurable boolean;
  v_user_pref boolean;
begin
  select enabled, user_configurable into v_enabled, v_user_configurable
  from public.modules where key = p_key;

  if v_enabled is null or v_enabled = false then
    return false;
  end if;

  if v_user_configurable = false then
    return true;
  end if;

  select enabled into v_user_pref
  from public.user_module_settings
  where user_id = p_user_id and module_key = p_key;

  return coalesce(v_user_pref, true);
end;
$$ language plpgsql security definer set search_path = public;

-- Evita que se borre el último admin de la plataforma — un panel admin
-- sin ningún admin quedaría inaccesible para siempre (nadie podría
-- volver a otorgar el rol, ya que otorgarlo requiere ya ser admin).
create or replace function public.protect_last_admin()
returns trigger as $$
begin
  if (select count(*) from public.admin_users) <= 1 then
    raise exception 'No puedes eliminar al último administrador de la plataforma';
  end if;
  return old;
end;
$$ language plpgsql security definer set search_path = public;

-- ══════════════════════════════════════════════════════════════════
-- 4. TRIGGERS
-- ══════════════════════════════════════════════════════════════════

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- BACKFILL: el trigger de arriba solo crea el perfil para usuarios que
-- se registran DESPUÉS de que el trigger existe. Si este script corre
-- sobre una base que ya tenía usuarios en auth.users (por ejemplo,
-- gente que se registró antes de tener este setup, o después de un
-- reset.sql que borró profiles sin tocar auth.users), esos usuarios
-- quedan sin fila en profiles. Eso rompe el onboarding con el error de
-- Supabase "Cannot coerce the result to a single JSON object", porque
-- el UPDATE final del onboarding no encuentra ninguna fila que tocar.
-- Este insert es idempotente (on conflict do nothing) y seguro de
-- correr siempre, incluso si no hay usuarios huérfanos.
insert into public.profiles (id, display_name, avatar_url, onboarding_completed)
select
  u.id,
  coalesce(u.raw_user_meta_data->>'full_name',
           u.raw_user_meta_data->>'name',
           split_part(u.email, '@', 1),
           'Usuario'),
  u.raw_user_meta_data->>'avatar_url',
  false
from auth.users u
left join public.profiles p on p.id = u.id
where p.id is null
on conflict (id) do nothing;

drop trigger if exists after_member_join on public.pin_members;
drop trigger if exists before_member_join_capacity_check on public.pin_members;
create trigger before_member_join_capacity_check
  before insert on public.pin_members
  for each row execute procedure public.check_pin_capacity();

drop trigger if exists on_story_view on public.story_views;
create trigger on_story_view
  after insert on public.story_views
  for each row execute procedure public.handle_story_view();

-- SEGURIDAD: evita que un usuario se auto-verifique, se auto-otorgue Pro
-- o se auto-desbanee editando su propio perfil (la policy de "update own
-- profile" en la sección 5 no restringe columnas por sí sola). Solo
-- service_role (backend) o un usuario presente en admin_users puede
-- modificar estas columnas; cualquier otro intento se revierte en silencio.
create or replace function public.protect_profile_admin_columns()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.role() = 'service_role' then
    return new;
  end if;

  if public.is_admin(auth.uid()) then
    return new;
  end if;

  new.verified            := old.verified;
  new.pro_until           := old.pro_until;
  new.banned              := old.banned;
  new.ban_reason          := old.ban_reason;
  new.banned_at           := old.banned_at;
  new.is_real_estate_agent := old.is_real_estate_agent;

  -- Excepción puntual: el dueño de la cuenta SÍ puede desactivarla o
  -- reactivarla él mismo (ver AUD blueprint de usuarios — antes solo
  -- un admin podía hacerlo, así que nadie tenía forma de irse de la
  -- app por su cuenta). No es lo mismo que un ban: acá sigue siendo
  -- SU cuenta, solo cambia si is_active_user() la deja seguir
  -- generando contenido nuevo — ver esa función más arriba.
  --
  -- PERO: si la cuenta está bajo legal_hold (proceso legal en curso),
  -- ni siquiera el dueño puede desactivarla — borrar/ocultar datos que
  -- son evidencia de una investigación abierta tiene consecuencias
  -- legales serias. Solo un admin puede levantar el hold primero.
  if auth.uid() = old.id and new.deactivated is distinct from old.deactivated then
    if old.legal_hold and new.deactivated then
      raise exception 'Esta cuenta no se puede desactivar en este momento. Contacta a soporte.';
    end if;
    new.deactivated_at := case when new.deactivated then now() else null end;
    new.deactivation_reason := case when new.deactivated then coalesce(new.deactivation_reason, 'Desactivada por el usuario') else null end;
  else
    new.deactivated         := old.deactivated;
    new.deactivated_at      := old.deactivated_at;
    new.deactivation_reason := old.deactivation_reason;
  end if;

  -- legal_hold es exclusivamente de admins, igual que banned.
  new.legal_hold        := old.legal_hold;
  new.legal_hold_reason := old.legal_hold_reason;

  return new;
end;
$$;

drop trigger if exists protect_profile_admin_columns_trigger on public.profiles;
create trigger protect_profile_admin_columns_trigger
  before update on public.profiles
  for each row execute procedure public.protect_profile_admin_columns();

drop trigger if exists protect_last_admin_trigger on public.admin_users;
create trigger protect_last_admin_trigger
  before delete on public.admin_users
  for each row execute procedure public.protect_last_admin();

-- ══════════════════════════════════════════════════════════════════
-- 5. ROW LEVEL SECURITY
-- ══════════════════════════════════════════════════════════════════

alter table public.profiles        enable row level security;
alter table public.venues          enable row level security;
alter table public.pins            enable row level security;
alter table public.pin_members     enable row level security;
alter table public.pin_messages    enable row level security;
alter table public.icebreakers     enable row level security;
alter table public.friendships     enable row level security;
alter table public.pin_invites     enable row level security;
alter table public.direct_messages  enable row level security;
alter table public.friend_locations enable row level security;
alter table public.stories          enable row level security;
alter table public.story_views      enable row level security;
alter table public.admin_users      enable row level security;
alter table public.reports          enable row level security;
alter table public.user_status_history enable row level security;
alter table public.modules              enable row level security;
alter table public.user_module_settings enable row level security;
alter table public.module_health_events enable row level security;

-- profiles
create policy "Profiles are public"
  on public.profiles for select using (true);
create policy "Users can insert own profile"
  on public.profiles for insert with check (auth.uid() = id);
create policy "Users can update own profile"
  on public.profiles for update using (auth.uid() = id);
create policy "Admins can update any profile"
  on public.profiles for update using (public.is_admin(auth.uid()));

-- venues (públicos solo los activos; admin ve y gestiona todos —
-- antes esta tabla no tenía NINGUNA policy de escritura, ni para
-- admin: el panel de gestión de venues fallaba en silencio con RLS
-- en cualquier insert/update/delete. Ver auditoría, ronda 2.)
create policy "Active venues are public"
  on public.venues for select using (
    active = true or public.is_admin(auth.uid()) or public.is_venue_member(id, auth.uid())
  );
create policy "Admins can insert venues"
  on public.venues for insert with check (public.is_admin(auth.uid()));
-- Bug encontrado en la auditoría del dashboard de negocios: el
-- formulario público de registro (outloop-venues) nunca tuvo permiso
-- de insertar — llevaba roto desde el principio. Cualquiera puede
-- crear una solicitud, pero SOLO en estado pendiente (active=false);
-- activarla sigue siendo exclusivo de un admin vía la policy de update.
create policy "Anyone can submit a pending venue application"
  on public.venues for insert with check (active = false);
create policy "Admins can update venues"
  on public.venues for update using (public.is_admin(auth.uid()));
create policy "Venue owners can update their own venue"
  on public.venues for update using (public.is_venue_owner(id, auth.uid()));
create policy "Admins can delete venues"
  on public.venues for delete using (public.is_admin(auth.uid()));

-- venue_members
alter table public.venue_members enable row level security;
create policy "Members see their own venue's team"
  on public.venue_members for select using (
    public.is_admin(auth.uid()) or public.is_venue_member(venue_id, auth.uid())
  );
create policy "Admins can invite venue members"
  on public.venue_members for insert with check (public.is_admin(auth.uid()));
create policy "Owners can invite staff to their own venue"
  on public.venue_members for insert with check (public.is_venue_owner(venue_id, auth.uid()));
-- Auto-registro público: la primera persona en aparecer para un venue
-- recién creado (sin ningún miembro todavía) se vuelve su 'owner'. Ver
-- RegisterVenue — crea la cuenta y esta fila en el mismo flujo.
create policy "First registrant becomes the venue's owner"
  on public.venue_members for insert with check (
    auth.uid() = user_id and role = 'owner'
    and not exists (select 1 from public.venue_members vm2 where vm2.venue_id = venue_members.venue_id)
  );
-- Aceptar una invitación: la fila ya existe (creada por admin/owner
-- con user_id null) y la persona invitada, ya autenticada con el
-- mismo correo, la reclama.
create policy "Invited users can accept their own invite"
  on public.venue_members for update
  using (user_id is null and email = (auth.jwt() ->> 'email'))
  with check (user_id = auth.uid());
create policy "Admins can remove venue members"
  on public.venue_members for delete using (public.is_admin(auth.uid()));
create policy "Owners can remove staff from their own venue"
  on public.venue_members for delete using (public.is_venue_owner(venue_id, auth.uid()));

-- venue_promotions
alter table public.venue_promotions enable row level security;
create policy "Anyone can read active promotions of public venues"
  on public.venue_promotions for select using (
    (active = true and exists (select 1 from public.venues v where v.id = venue_id and v.active = true))
    or public.is_admin(auth.uid())
    or public.is_venue_member(venue_id, auth.uid())
  );
create policy "Venue members can manage their own promotions"
  on public.venue_promotions for insert with check (public.is_venue_member(venue_id, auth.uid()) or public.is_admin(auth.uid()));
create policy "Venue members can update their own promotions"
  on public.venue_promotions for update using (public.is_venue_member(venue_id, auth.uid()) or public.is_admin(auth.uid()));
create policy "Venue members can delete their own promotions"
  on public.venue_promotions for delete using (public.is_venue_member(venue_id, auth.uid()) or public.is_admin(auth.uid()));

-- venue_events — cualquiera (incluido anon) puede insertar un evento
-- de vista/clic desde outloop-app; nadie puede leer eventos de otros.
alter table public.venue_events enable row level security;
create policy "Anyone can log a venue event"
  on public.venue_events for insert with check (true);
create policy "Venue members read their own stats"
  on public.venue_events for select using (
    public.is_admin(auth.uid()) or public.is_venue_member(venue_id, auth.uid())
  );

-- pins (antes solo el creador podía update/delete — un admin no tenía
-- forma de bajar un pin reportado. Insert ahora también exige
-- is_active_user: alguien baneado/desactivado no puede seguir
-- creando outloops. Ver auditoría, ronda 2.)
create policy "Active pins are public"
  on public.pins for select using (
    (status in ('active','full') and not public.is_blocked_between(auth.uid(), creator_id))
    or public.is_admin(auth.uid())
  );
create policy "Authenticated users can create pins"
  on public.pins for insert with check (
    auth.uid() = creator_id and public.is_active_user(auth.uid())
  );
create policy "Creators can update own pins"
  on public.pins for update using (auth.uid() = creator_id);
create policy "Admins can update any pin"
  on public.pins for update using (public.is_admin(auth.uid()));
create policy "Creators can delete own pins"
  on public.pins for delete using (auth.uid() = creator_id);
create policy "Admins can delete any pin"
  on public.pins for delete using (public.is_admin(auth.uid()));

-- pin_members (insert exige is_active_user; se agrega un update para
-- admin — puede forzar a alguien a 'left' si hace falta sacarlo de un
-- grupo por un reporte, sin depender de que la persona se vaya sola).
create policy "Anyone can see pin members"
  on public.pin_members for select using (true);
create policy "Authenticated can join pins"
  on public.pin_members for insert with check (
    auth.uid() = user_id
    and public.is_active_user(auth.uid())
    and not public.is_blocked_between(auth.uid(), public.get_pin_creator(pin_id))
  );
create policy "Members can update own membership"
  on public.pin_members for update using (auth.uid() = user_id);
create policy "Admins can update any membership"
  on public.pin_members for update using (public.is_admin(auth.uid()));

-- pin_messages (insert exige is_active_user)
create policy "Members can read messages"
  on public.pin_messages for select using (
    exists (select 1 from public.pin_members
            where pin_id = pin_messages.pin_id
              and user_id = auth.uid() and status = 'active')
  );
create policy "Members can send messages"
  on public.pin_messages for insert with check (
    auth.uid() = sender_id and
    public.is_active_user(auth.uid()) and
    exists (select 1 from public.pin_members
            where pin_id = pin_messages.pin_id
              and user_id = auth.uid() and status = 'active')
  );

-- icebreakers
create policy "Members can read icebreakers"
  on public.icebreakers for select using (
    exists (select 1 from public.pin_members
            where pin_id = icebreakers.pin_id
              and user_id = auth.uid() and status = 'active')
  );

-- friendships (insert exige is_active_user: alguien baneado no puede
-- seguir mandando solicitudes de amistad nuevas)
create policy "Users can see own friendships"
  on public.friendships for select using (
    auth.uid() = requester_id or auth.uid() = addressee_id
  );
create policy "Users can send friend requests"
  on public.friendships for insert with check (
    auth.uid() = requester_id and public.is_active_user(auth.uid())
  );
create policy "Addressee can update friendship"
  on public.friendships for update using (auth.uid() = addressee_id);
create policy "Either party can delete friendship"
  on public.friendships for delete using (
    auth.uid() = requester_id or auth.uid() = addressee_id
  );

-- pin_invites
create policy "Users can see own pin invites"
  on public.pin_invites for select using (
    auth.uid() = inviter_id or auth.uid() = invitee_id
  );
create policy "Members can send pin invites"
  on public.pin_invites for insert with check (
    auth.uid() = inviter_id and
    public.is_active_user(auth.uid()) and
    exists (select 1 from public.pin_members
            where pin_id = pin_invites.pin_id
              and user_id = auth.uid() and status = 'active')
  );
create policy "Invitee can update invite"
  on public.pin_invites for update using (auth.uid() = invitee_id);

-- direct_messages (insert exige is_active_user)
create policy "DM participants can read"
  on public.direct_messages for select using (
    auth.uid() = sender_id or auth.uid() = receiver_id
  );
create policy "Send DMs to friends only"
  on public.direct_messages for insert with check (
    auth.uid() = sender_id and
    public.is_active_user(auth.uid()) and
    exists (
      select 1 from public.friendships where status = 'accepted'
        and ((requester_id = auth.uid() and addressee_id = receiver_id)
          or (addressee_id = auth.uid() and requester_id = receiver_id))
    )
  );
create policy "Sender can delete own DMs"
  on public.direct_messages for delete using (auth.uid() = sender_id);
create policy "Receiver can mark seen"
  on public.direct_messages for update using (auth.uid() = receiver_id);

-- friend_locations
create policy "Users manage own location"
  on public.friend_locations for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
create policy "Friends can see shared locations"
  on public.friend_locations for select using (
    auth.uid() = user_id or auth.uid() = any(sharing_with)
  );

-- stories
create policy "Author manages own stories"
  on public.stories for all using (auth.uid() = author_id);
create policy "Friends can see stories"
  on public.stories for select using (
    auth.uid() = author_id or
    exists (
      select 1 from public.friendships where status = 'accepted'
        and ((requester_id = auth.uid() and addressee_id = author_id)
          or (addressee_id = auth.uid() and requester_id = author_id))
    )
  );

-- story_views
create policy "Record own story view"
  on public.story_views for insert with check (auth.uid() = viewer_id);
create policy "Author and viewer can see views"
  on public.story_views for select using (
    auth.uid() = viewer_id or
    exists (select 1 from public.stories where id = story_id and author_id = auth.uid())
  );

-- admin_users: cualquier admin puede ver la lista completa (para el
-- panel de gestión), pero solo un admin puede otorgar o revocar el
-- rol a otra persona — nadie puede auto-otorgárselo.
create policy "Admins can see all admins"
  on public.admin_users for select using (public.is_admin(auth.uid()));
create policy "Admins can grant admin role"
  on public.admin_users for insert with check (public.is_admin(auth.uid()));
create policy "Admins can revoke admin role"
  on public.admin_users for delete using (public.is_admin(auth.uid()));

-- reports (antes solo existían policies para que el propio reportante
-- inserte/lea su reporte — NINGÚN admin podía leerlos ni actuar sobre
-- ellos. El panel /reports de outloop-admin usa la anon key, así que
-- sin estas policies la página no podía mostrar nunca ningún
-- reporte. Ver auditoría de seguridad, ronda 2 — el hallazgo más
-- serio de toda la revisión.)
create policy "Users can submit reports"
  on public.reports for insert with check (auth.uid() = reporter_id);
create policy "Users can see own reports"
  on public.reports for select using (auth.uid() = reporter_id);
create policy "Admins can see all reports"
  on public.reports for select using (public.is_admin(auth.uid()));
create policy "Admins can update reports"
  on public.reports for update using (public.is_admin(auth.uid()));

-- module_health_events: cualquier usuario logueado puede reportar SU
-- PROPIO error (nunca a nombre de otro — `user_id` tiene que ser el
-- suyo o null si el boundary no llegó a resolver el usuario todavía),
-- pero solo los admins pueden leer la tabla — es telemetría interna,
-- no algo que un usuario deba poder ver de otro.
create policy "Users can report their own client errors"
  on public.module_health_events for insert
  with check (user_id is null or auth.uid() = user_id);
create policy "Admins can read health events"
  on public.module_health_events for select using (public.is_admin(auth.uid()));

-- user_status_history: solo lectura/escritura de admins (o service_role
-- desde el backend); ningún usuario ve su propio historial de moderación.
create policy "Admins can view user status history"
  on public.user_status_history for select using (public.is_admin(auth.uid()));
create policy "Admins can insert user status history"
  on public.user_status_history for insert with check (public.is_admin(auth.uid()) or auth.role() = 'service_role');

-- modules: cualquier usuario puede LEER, incluso sin sesión — antes
-- exigía estar autenticado, lo que rompía por completo el gating de
-- 'login'/'register' (esas pantallas se ven ANTES de loguearse; con
-- la policy vieja, isEnabled() siempre daba false ahí porque RLS le
-- devolvía cero filas). No es información sensible (son flags de
-- features), así que abrir la lectura a anon es seguro. Solo un admin
-- puede escribir.
create policy "Anyone can read modules"
  on public.modules for select using (true);
create policy "Admins can update modules"
  on public.modules for update using (public.is_admin(auth.uid()));
create policy "Admins can insert modules"
  on public.modules for insert with check (public.is_admin(auth.uid()));

-- user_module_settings: cada quien lee/edita solo su propia fila.
create policy "Users manage own module settings"
  on public.user_module_settings for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
create policy "Admins can read all module settings"
  on public.user_module_settings for select using (public.is_admin(auth.uid()));

-- ══════════════════════════════════════════════════════════════════
-- 6. REALTIME
-- ══════════════════════════════════════════════════════════════════

alter publication supabase_realtime add table public.pin_messages;
alter publication supabase_realtime add table public.pins;
alter publication supabase_realtime add table public.pin_members;
alter publication supabase_realtime add table public.friendships;
alter publication supabase_realtime add table public.pin_invites;
alter publication supabase_realtime add table public.direct_messages;
alter publication supabase_realtime add table public.friend_locations;
alter publication supabase_realtime add table public.stories;
-- Sin esto, un cambio del admin en /modules (activar/desactivar,
-- cambiar config) o la propia preferencia del usuario nunca le llegan
-- al cliente ya conectado — se quedaba con el estado de cuando cargó
-- la página hasta que la recargara a mano. Ver useModules() en la app.
alter publication supabase_realtime add table public.modules;
alter publication supabase_realtime add table public.user_module_settings;
-- Igual para el badge de reportes pendientes del sidebar admin
-- (usePendingReportsCount) — sin esto tampoco se actualiza solo.
alter publication supabase_realtime add table public.reports;
-- Para el panel de monitoreo de módulos (/monitoring) — sin esto, un
-- error que acaba de pasar no aparece ahí hasta recargar la página.
alter publication supabase_realtime add table public.module_health_events;

-- ══════════════════════════════════════════════════════════════════
-- 7. CRON JOBS
-- ══════════════════════════════════════════════════════════════════

select cron.schedule(
  'expire-pins',
  '* * * * *',
  $cron$
    update public.pins
    set status = 'expired'
    where status in ('active','full')
      and expires_at < now();
  $cron$
);

select cron.schedule(
  'expire-ephemeral-content',
  '0 * * * *',
  $cron$
    delete from public.direct_messages
      where expires_at is not null and expires_at < now();
    delete from public.stories
      where expires_at < now();
  $cron$
);

-- ══════════════════════════════════════════════════════════════════
-- 8. SEED — Venues Medellín (activos por defecto)
-- ══════════════════════════════════════════════════════════════════

-- `on conflict (name)` explícito: antes era `on conflict do nothing` a
-- secas, pero `venues` no tenía ningún índice único más allá de `id`
-- (que siempre es un uuid nuevo) — así que la cláusula nunca detectaba
-- nada y cada re-corrida de este seed (reset de dev, CI, docker-compose)
-- insertaba un venue duplicado nuevo. Como `experiences` y
-- `experience_groups` buscan su venue por nombre (`where v.name = ...`),
-- cada venue duplicado multiplicaba también esos seeds. Ahora que
-- `name` tiene `unique` en la definición de la tabla, el conflicto se
-- detecta de verdad.
insert into public.venues (name, category, lat, lng, address, neighborhood, discount_pct, partner_tier, active, hours, description)
values
  ('Pergamino Café',  'cafe',       6.2088, -75.5676, 'Av. El Poblado #40B-18', 'El Poblado', 10, 'premium', true, 'Lun–Dom 7am–9pm',  'El mejor café de especialidad en Medellín'),
  ('Café Velvet',     'cafe',       6.2476, -75.5803, 'Cra. 73 #44-55',         'Laureles',   15, 'premium', true, 'Lun–Dom 8am–8pm',  'Ambiente acogedor y excelente espresso'),
  ('Urbania Café',    'cafe',       6.2502, -75.5827, 'Cra. 76 #48-50',         'Laureles',   10, 'basic',   true, 'Lun–Sáb 8am–7pm',  'Coworking y café en el corazón de Laureles'),
  ('Huasi',           'restaurant', 6.2455, -75.5780, 'Cra. 70 #44B-22',        'Laureles',   12, 'basic',   true, 'Mar–Dom 12pm–10pm', 'Cocina latinoamericana contemporánea'),
  ('Bonuar',          'restaurant', 6.2091, -75.5673, 'Calle 10 #41-27',        'El Poblado', 10, 'basic',   true, 'Lun–Dom 12pm–11pm', 'Brunch y coctelería artesanal')
on conflict (name) do nothing;

-- ══════════════════════════════════════════════════════════════════
-- 9. SEED — Módulos (activables/configurables desde el panel admin)
-- ══════════════════════════════════════════════════════════════════
-- Los que ya existen y funcionan hoy en la app quedan `enabled = true`.
-- Los inspirados en el nuevo diseño (Live, Rooms, Feed, Gamificación)
-- quedan `enabled = false` hasta que se construyan de verdad — el
-- registro ya existe para que el admin los vea listados y los prenda
-- cuando estén listos, sin necesitar otra migración.

insert into public.modules (key, name, description, enabled, user_configurable, config) values
  ('map',            'Mapa',                'Mapa principal con pines/eventos geolocalizados',        true,  false, '{}'),
  ('login',          'Inicio de sesión',     'Permite iniciar sesión a usuarios ya registrados',       true,  false, '{}'),
  ('register',       'Registro',             'Permite crear cuentas nuevas',                           true,  false, '{}'),
  ('users',          'Usuarios',             'Perfil y cuenta: ver/editar tu perfil y el de otros',    true,  false, '{}'),
  ('identity_verification', 'Verificación de identidad', 'Solicitar y revisar verificación de identidad (selfie o cédula)', true, false, '{}'),
  ('friends',        'Amigos',               'Agregar amigos, solicitudes y lista de contactos',       true,  false, '{}'),
  ('chats',          'Chats',                'Mensajería directa y grupal (chat de pines)',            true,  false, '{}'),
  ('stories',        'Stories',              'Historias efímeras de 24h en el perfil',                 true,  true,  '{"expire_hours": 24}'),
  ('location_share',  'Compartir ubicación', 'Compartir ubicación en vivo con amigos',                 true,  true,  '{}'),
  ('icebreaker_ai',   'Icebreaker con IA',   'Genera un mensaje de icebreaker con Gemini en el chat grupal de un pin', true, false, '{"cooldown_seconds": 300}'),
  ('live',            'Live Streaming',      'Transmisión en vivo con reacciones y espectadores',      false, false, '{}'),
  ('rooms',           'Rooms (voz/video)',   'Llamadas grupales de voz/video estilo Clubhouse',        false, false, '{"max_participants": 20}'),
  ('feed',            'Feed / Reels',        'Feed de posts estilo Instagram (Friends / Discovery)',   false, false, '{}'),
  ('gamification',    'Gamificación / Puntos', 'Sistema de puntos, "Voices" y ranking ("Your cred")',  false, true,  '{}'),
  ('random_matching', 'Emparejamiento aleatorio', 'Arma grupos pequeños automáticamente por horario/afinidad. SIEMPRE gratis — es motor de tracción, no se monetiza (ver MODELO_DE_NEGOCIO.md §2.2).', false, false, '{}'),
  ('interactions',    'Interacciones (Rutas y Mini Battles)',
    'Rutas de varias paradas y mini battles entre grupos. Arranca gratis por ciudad y se activa el cobro por zona cuando ya hay uso real (ver MODELO_DE_NEGOCIO.md §2.3). El control es 100% por config, sin migraciones nuevas: agrega/edita la zona en JSON o por campos desde /modules.',
    false, false,
    '{"free_trial_days": 30, "zones": {"medellin": {"billing_enabled": false}}}')
on conflict (key) do nothing;

-- ══════════════════════════════════════════════════════════════════
-- 10. STORAGE — buckets, límites por archivo y RLS de storage.objects
-- ══════════════════════════════════════════════════════════════════
-- Cada quien solo puede escribir dentro de su propia carpeta (path
-- prefijado con su auth.uid()). Lectura: `avatars` y `stories-media`
-- son públicos a propósito (contenido que el usuario elige mostrar).
-- `dm-media` es privado — un DM es 1-a-1, no contenido para mostrar a
-- cualquiera; se lee vía signed URL de corta duración, no URL fija.
-- Detalle completo de por qué en SECURITY_AUDIT.md y en el checklist
-- de lanzamiento, sección 0.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('avatars', 'avatars', true, 5242880, array['image/jpeg','image/png','image/webp']),
  ('stories-media', 'stories-media', true, 31457280, array['image/jpeg','image/png','image/webp','video/mp4','video/quicktime']),
  -- public=false a propósito — antes era true. Un mensaje directo es
  -- contenido privado 1-a-1 (a diferencia de una story, que el usuario
  -- elige mostrar a sus amigos); con el bucket público, CUALQUIERA con
  -- la URL podía leer una foto/video/audio de un DM ajeno sin ninguna
  -- autenticación, sin importar qué dijera la policy de RLS de abajo
  -- — un bucket público en Supabase se sirve directo, sin pasar por
  -- RLS. Ver checklist de lanzamiento, sección 0. El frontend ahora
  -- pide signed URLs de corta duración (createSignedUrl) en vez de
  -- una URL pública fija — ver useSignedDmMediaUrl() en
  -- apps/outloop-app/src/lib/hooks/useDirectMessages.ts.
  ('dm-media', 'dm-media', false, 15728640, array['image/jpeg','image/png','image/webp','video/mp4','video/quicktime','audio/webm','audio/mp4','audio/mpeg'])
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

create policy "Avatars are publicly readable"
  on storage.objects for select using (bucket_id = 'avatars');
create policy "Story media is publicly readable"
  on storage.objects for select using (bucket_id = 'stories-media');

-- Reemplaza "DM media is publicly readable" (bucket público, cualquiera
-- podía leer). Ahora bucket privado + esta policy: solo el remitente
-- (dueño de la carpeta `dm/{su uid}/...`, mismo prefijo que exige el
-- insert de abajo) o el destinatario del mensaje que referencia este
-- archivo pueden generar una signed URL para leerlo. `media_url` en
-- `direct_messages` guarda el path dentro del bucket (no una URL
-- completa) desde este cambio en adelante.
create policy "Solo remitente o destinatario pueden leer dm-media"
  on storage.objects for select
  using (
    bucket_id = 'dm-media'
    and (
      name like 'dm/' || auth.uid()::text || '/%'
      or exists (
        select 1 from public.direct_messages dm
        where dm.receiver_id = auth.uid()
          and dm.media_url = name
      )
    )
  );

create policy "Users can upload own avatar"
  on storage.objects for insert
  with check (bucket_id = 'avatars' and name like 'avatars/' || auth.uid()::text || '.%');
create policy "Users can update own avatar"
  on storage.objects for update
  using (bucket_id = 'avatars' and name like 'avatars/' || auth.uid()::text || '.%');
create policy "Users can upload own story media"
  on storage.objects for insert
  with check (bucket_id = 'stories-media' and name like 'stories/' || auth.uid()::text || '/%');
create policy "Users can upload own dm media"
  on storage.objects for insert
  with check (bucket_id = 'dm-media' and name like 'dm/' || auth.uid()::text || '/%');

-- Selfies de verificación de identidad — privado. Solo el dueño puede
-- subir a su propia carpeta, y solo el dueño o un admin (para revisar
-- la solicitud) pueden leer. Nadie puede sobreescribir ni borrar una
-- selfie ya subida — es evidencia de la solicitud, no un archivo editable.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('identity-verifications', 'identity-verifications', false, 8388608, array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

create policy "Users can upload own verification selfie"
  on storage.objects for insert
  with check (bucket_id = 'identity-verifications' and name like 'verify/' || auth.uid()::text || '/%');
create policy "Users and admins can read verification selfies"
  on storage.objects for select
  using (
    bucket_id = 'identity-verifications'
    and (name like 'verify/' || auth.uid()::text || '/%' or public.is_admin(auth.uid()))
  );

-- Nota: el bucket `apk` (distribución del instalador Android) no se
-- toca acá a propósito — solo lo escribe el job de CI con la
-- service_role key, que bypasea RLS.

-- ══════════════════════════════════════════════════════════════════
-- CHECK-IN DE SEGURIDAD — mismo patrón que "Date Check-In" de
-- Tinder/Match: al unirte a un pin (que ya es una quedada real, no
-- solo un chat), avisarle a un amigo cuándo/dónde/con quién es el
-- plan. `notifications` es solo de-admin-a-usuario (ver su policy de
-- insert), así que esto necesita su propio mecanismo — una función
-- security definer que valida todo (sos miembro del pin, el
-- destinatario es tu amigo aceptado) antes de insertar en las dos
-- tablas, igual que create_pin_with_consent más arriba.
-- ══════════════════════════════════════════════════════════════════

-- ══════════════════════════════════════════════════════════════════
-- PROCESOS LEGALES — retención por orden judicial y registro de
-- solicitudes de autoridades. Patrón basado en cómo lo manejan Match
-- Group/Meta (tres tipos: preservación, solicitud formal, emergencia).
--
-- `legal_hold` en profiles: mientras esté en true, esa cuenta NO se
-- puede desactivar ni borrar aunque el usuario lo pida — borrar datos
-- que son evidencia de un proceso en curso tiene consecuencias
-- legales serias. Lo hace cumplir el trigger de profiles más arriba.
-- ══════════════════════════════════════════════════════════════════

alter table public.profiles add column if not exists legal_hold boolean not null default false;
alter table public.profiles add column if not exists legal_hold_reason text;

create table if not exists public.legal_requests (
  id              uuid primary key default uuid_generate_v4(),
  -- A quién se refiere la solicitud (puede ser null si la autoridad
  -- todavía no identificó una cuenta concreta).
  target_user_id  uuid references public.profiles(id) on delete set null,
  request_type    text not null check (request_type in ('preservation', 'disclosure', 'emergency')),
  authority       text not null,
  reference_code  text,
  -- Si se entregó información, qué y cuándo — auditoría de que se
  -- siguió el proceso, no solo de que llegó el pedido.
  received_at     timestamptz not null default now(),
  responded_at    timestamptz,
  response_note   text,
  user_notified   boolean not null default false,
  handled_by      uuid references auth.users(id) on delete set null,
  created_at      timestamptz default now()
);
create index if not exists legal_requests_target on public.legal_requests (target_user_id);

alter table public.legal_requests enable row level security;

-- Solo admins, sin excepción — ni siquiera el usuario afectado puede
-- leer esto (una solicitud de policía suele venir con orden de no
-- divulgación; la notificación al usuario, cuando corresponde, se
-- maneja aparte y queda registrada en user_notified).
create policy "Only admins can read legal requests"
  on public.legal_requests for select using (public.is_admin(auth.uid()));
create policy "Only admins can insert legal requests"
  on public.legal_requests for insert with check (public.is_admin(auth.uid()));
create policy "Only admins can update legal requests"
  on public.legal_requests for update using (public.is_admin(auth.uid()));

create table if not exists public.safety_checkins (
  id         uuid primary key default uuid_generate_v4(),
  user_id    uuid references public.profiles(id) on delete cascade not null,
  pin_id     uuid references public.pins(id) on delete cascade not null,
  contact_id uuid references public.profiles(id) on delete cascade not null,
  message    text,
  created_at timestamptz default now()
);
create index if not exists safety_checkins_user on public.safety_checkins (user_id);
create index if not exists safety_checkins_contact on public.safety_checkins (contact_id);

alter table public.safety_checkins enable row level security;

create policy "Sender and contact can see a checkin"
  on public.safety_checkins for select
  using (auth.uid() = user_id or auth.uid() = contact_id or public.is_admin(auth.uid()));
-- Sin policy de insert directo a propósito: todo pasa por
-- create_safety_checkin(), que valida membresía del pin y amistad
-- antes de escribir acá Y en notifications en un solo paso atómico.

create or replace function public.create_safety_checkin(
  p_pin_id uuid,
  p_contact_id uuid,
  p_message text default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_checkin_id uuid;
  v_pin_title text;
  v_sender_name text;
begin
  if auth.uid() is null then
    raise exception 'No autenticado';
  end if;

  if not exists (
    select 1 from public.pin_members
    where pin_id = p_pin_id and user_id = auth.uid() and status = 'active'
  ) then
    raise exception 'Solo podés avisar sobre un plan del que sos miembro activo';
  end if;

  if not exists (
    select 1 from public.friendships
    where status = 'accepted'
      and ((requester_id = auth.uid() and addressee_id = p_contact_id)
        or (addressee_id = auth.uid() and requester_id = p_contact_id))
  ) then
    raise exception 'Solo podés avisarle a un amigo aceptado';
  end if;

  select title into v_pin_title from public.pins where id = p_pin_id;
  select display_name into v_sender_name from public.profiles where id = auth.uid();

  insert into public.safety_checkins (user_id, pin_id, contact_id, message)
  values (auth.uid(), p_pin_id, p_contact_id, p_message)
  returning id into v_checkin_id;

  insert into public.notifications (target_type, target_user_id, title, body, data, created_by)
  values (
    'user', p_contact_id,
    'Aviso de seguridad',
    coalesce(v_sender_name, 'Alguien') || ' te avisó que va a "' || coalesce(v_pin_title, 'un plan') || '"',
    jsonb_build_object('kind', 'safety_checkin', 'pin_id', p_pin_id, 'sender_id', auth.uid(), 'checkin_id', v_checkin_id),
    auth.uid()
  );

  return v_checkin_id;
end;
$$;

-- ══════════════════════════════════════════════════════════════════
-- CÓDIGOS DE RESPALDO DE 2FA — si alguien pierde el celular con su
-- app autenticadora, antes quedaba bloqueado de su cuenta para
-- siempre (ver session_meets_aal_requirement() más arriba: el aal2
-- es un requisito real de RLS, no cosmético, así que no hay atajo de
-- "solo marcar una fila como verificada" para recuperar acceso). Un
-- código de respaldo válido NO finge una sesión aal2 — en vez de eso,
-- desactiva el factor de 2FA perdido (vía /api/mfa/recover, con
-- service_role) para que la sesión aal1 que la persona ya tiene
-- vuelva a alcanzar. Mismo patrón que usan GitHub/Google.
-- ══════════════════════════════════════════════════════════════════

-- Intentos de recuperación con código de respaldo. En BD, NO en
-- memoria del proceso: en serverless cada invocación puede caer en
-- una instancia distinta, así que un contador en memoria sería
-- inefectivo (misma lección que el cooldown del icebreaker). Sin
-- esto, /api/mfa/recover — el endpoint que apaga el 2FA — aceptaba
-- intentos ilimitados.
create table if not exists public.mfa_recovery_attempts (
  id         uuid primary key default uuid_generate_v4(),
  user_id    uuid references public.profiles(id) on delete cascade not null,
  succeeded  boolean not null default false,
  created_at timestamptz default now()
);
create index if not exists mfa_recovery_attempts_user_date
  on public.mfa_recovery_attempts (user_id, created_at desc);

alter table public.mfa_recovery_attempts enable row level security;
-- Sin policies para usuarios: solo se escribe/lee desde
-- /api/mfa/recover con service_role. Un usuario no debería poder
-- borrar su propio historial de intentos fallidos justamente para
-- esquivar el límite.

create table if not exists public.mfa_backup_codes (
  id         uuid primary key default uuid_generate_v4(),
  user_id    uuid references public.profiles(id) on delete cascade not null,
  code_hash  text not null,
  used_at    timestamptz,
  created_at timestamptz default now()
);
create index if not exists mfa_backup_codes_user on public.mfa_backup_codes (user_id);

alter table public.mfa_backup_codes enable row level security;

-- Nota: no hay policy de select para el dueño — los códigos se
-- muestran UNA vez en el momento de generarlos (la respuesta del
-- insert ya trae el código en texto plano, del lado del cliente, antes
-- de que exista cualquier necesidad de leerlos de vuelta) y después
-- solo se guarda el hash. Ver /api/mfa/recover para el único flujo que
-- los lee, y corre con service_role, no con la sesión del usuario.
create policy "Users can generate their own backup codes"
  on public.mfa_backup_codes for insert with check (auth.uid() = user_id);
create policy "Users can delete their own backup codes"
  on public.mfa_backup_codes for delete using (auth.uid() = user_id);

-- ══════════════════════════════════════════════════════════════════
-- VERIFICACIÓN DE IDENTIDAD — dos métodos posibles ('manual': selfie
-- revisada por un humano; 'third_party': validador externo tipo
-- Truora, por cédula). Ver ADR en apps/outloop-admin — solo un admin
-- puede resolver method='manual'; method='third_party' lo resuelve el
-- webhook del proveedor con la service_role key.
-- ══════════════════════════════════════════════════════════════════

create table if not exists public.identity_verifications (
  id                    uuid primary key default uuid_generate_v4(),
  user_id               uuid references public.profiles(id) on delete cascade not null,
  method                text not null default 'manual' check (method in ('manual', 'third_party')),
  status                text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  -- method='manual':
  selfie_path           text,
  reviewed_by           uuid references auth.users(id) on delete set null,
  reviewed_at           timestamptz,
  rejection_reason      text,
  -- method='third_party':
  provider              text,
  provider_reference_id text,
  provider_result       jsonb,
  submitted_at          timestamptz default now(),
  created_at            timestamptz default now()
);
create index if not exists identity_verifications_user on public.identity_verifications (user_id);
create index if not exists identity_verifications_status on public.identity_verifications (status);
-- Solo una solicitud pendiente por usuario a la vez — evita que
-- alguien spamee la cola de revisión reenviando la misma selfie.
create unique index if not exists identity_verifications_one_pending_per_user
  on public.identity_verifications (user_id) where (status = 'pending');

alter table public.identity_verifications enable row level security;

create policy "Users see their own verification requests"
  on public.identity_verifications for select
  using (auth.uid() = user_id or public.is_admin(auth.uid()));
-- El usuario solo puede crear una solicitud manual y pendiente sobre
-- sí mismo — no puede autoaprobarse ni crear una de tipo third_party
-- a mano (esas las crea el backend cuando arranca el flujo con el
-- proveedor, usando la service_role key).
create policy "Users can submit their own manual verification"
  on public.identity_verifications for insert
  with check (auth.uid() = user_id and method = 'manual' and status = 'pending');
create policy "Admins can review verification requests"
  on public.identity_verifications for update using (public.is_admin(auth.uid()));
create policy "Admins can insert any verification request"
  on public.identity_verifications for insert with check (public.is_admin(auth.uid()));

-- ══════════════════════════════════════════════════════════════════
-- 11. SOPORTE — tickets de soporte y sugerencias de los usuarios
-- ══════════════════════════════════════════════════════════════════

create table if not exists public.support_tickets (
  id             uuid primary key default uuid_generate_v4(),
  user_id        uuid references public.profiles(id) on delete cascade not null,
  type           text not null default 'other'
                   check (type in ('bug', 'suggestion', 'complaint', 'account', 'other')),
  subject        text not null,
  message        text not null,
  status         text not null default 'open'
                   check (status in ('open', 'in_progress', 'resolved', 'closed')),
  admin_response text,
  resolved_at    timestamptz,
  created_at     timestamptz default now()
);

create index if not exists support_tickets_status on public.support_tickets(status, created_at desc);
create index if not exists support_tickets_user on public.support_tickets(user_id, created_at desc);

alter table public.support_tickets enable row level security;

-- Los usuarios crean y ven solo sus propios tickets
create policy "Users can submit support tickets"
  on public.support_tickets for insert with check (auth.uid() = user_id);
create policy "Users can see own support tickets"
  on public.support_tickets for select using (auth.uid() = user_id);

-- Los admins ven y actualizan todos los tickets
create policy "Admins can see all support tickets"
  on public.support_tickets for select using (public.is_admin(auth.uid()));
create policy "Admins can update support tickets"
  on public.support_tickets for update using (public.is_admin(auth.uid()));

-- Registrado en el sistema de módulos activables (para poder prender/
-- apagar Soporte desde el panel admin sin tocar código)
insert into public.modules (key, name, description, enabled, user_configurable)
values ('support', 'Soporte', 'Contacto con soporte y buzón de sugerencias', true, false)
on conflict (key) do nothing;


-- ══════════════════════════════════════════════════════════════════
-- 12. BILLING — Planes y suscripciones (usuarios + venues)
-- ══════════════════════════════════════════════════════════════════
-- Modelo agnóstico de pasarela de pago. Hoy la activación es manual
-- desde el panel admin (transferencia, efectivo, etc); `payment_method`
-- y `external_reference` quedan listos para cuando se conecte una
-- pasarela real (Stripe/Wompi/ePayco) sin migrar el esquema de nuevo.
--
-- `plans.tier` es el efecto que produce el plan al activarse:
--   - audience 'user'  → 'free' | 'pro'      (sincroniza profiles.pro_until)
--   - audience 'venue' → 'basic' | 'premium' (sincroniza venues.partner_tier)
-- Esa sincronización la hace el trigger `sync_subscription_effect` de
-- abajo, así que sea cual sea el punto de entrada (admin manual hoy,
-- webhook de una pasarela mañana) el estado real del usuario/venue
-- nunca queda desincronizado de su suscripción.

create table if not exists public.plans (
  key            text primary key,
  audience       text not null check (audience in ('user','venue')),
  name           text not null,
  description    text,
  price_cents    integer not null default 0 check (price_cents >= 0),
  currency       text not null default 'COP',
  billing_period text not null default 'monthly' check (billing_period in ('monthly','yearly','one_time')),
  tier           text,
  features       jsonb not null default '[]'::jsonb,
  commission_pct  numeric(5,2),
  active         boolean not null default true,
  sort_order     integer not null default 0,
  created_at     timestamptz default now(),
  updated_at     timestamptz default now()
);

create table if not exists public.subscriptions (
  id                   uuid primary key default uuid_generate_v4(),
  subscriber_type      text not null check (subscriber_type in ('user','venue')),
  user_id              uuid references public.profiles(id) on delete cascade,
  venue_id             uuid references public.venues(id) on delete cascade,
  plan_key             text references public.plans(key) on delete restrict not null,
  status               text not null default 'active'
                         check (status in ('active','trialing','past_due','canceled','expired')),
  starts_at            timestamptz not null default now(),
  current_period_end   timestamptz,
  canceled_at          timestamptz,
  payment_method       text not null default 'manual',
  external_reference   text,
  notes                text,
  created_by           uuid references auth.users(id) on delete set null,
  created_at           timestamptz default now(),
  updated_at           timestamptz default now(),
  constraint subscription_subscriber_matches_type check (
    (subscriber_type = 'user'  and user_id is not null and venue_id is null) or
    (subscriber_type = 'venue' and venue_id is not null and user_id is null)
  )
);

create unique index if not exists subscriptions_active_user_unique
  on public.subscriptions (user_id)
  where subscriber_type = 'user' and status in ('active','trialing','past_due');
create unique index if not exists subscriptions_active_venue_unique
  on public.subscriptions (venue_id)
  where subscriber_type = 'venue' and status in ('active','trialing','past_due');
create index if not exists subscriptions_status on public.subscriptions(status, current_period_end);

-- Sincroniza el efecto del plan (Pro de usuario / tier de venue) cada
-- vez que se crea o actualiza una suscripción. Al cancelar/expirar,
-- revierte al estado base (sin Pro / tier básico).
create or replace function public.sync_subscription_effect()
returns trigger as $$
declare
  v_tier text;
begin
  select tier into v_tier from public.plans where key = new.plan_key;

  -- Si el plan no tiene un efecto automático configurado (tier is null —
  -- el caso normal para interactions_*, venue_ruta_destino, venue_experience_host,
  -- venue_comision_reservas), no tocamos profiles/venues: esas suscripciones
  -- se consultan directo en `subscriptions` desde donde haga falta, sin
  -- pisar el estado de Pro o el partner_tier manual de otro flujo.
  if v_tier is null then
    return new;
  end if;

  if new.status in ('active', 'trialing', 'past_due') then
    if new.subscriber_type = 'user' then
      update public.profiles
        set pro_until = case when v_tier = 'pro' then coalesce(new.current_period_end, now() + interval '100 years') else pro_until end
        where id = new.user_id;
    elsif new.subscriber_type = 'venue' then
      update public.venues
        set partner_tier = v_tier
        where id = new.venue_id;
    end if;
  else
    -- canceled / expired: revierte al estado base
    if new.subscriber_type = 'user' and v_tier = 'pro' then
      update public.profiles set pro_until = null where id = new.user_id;
    elsif new.subscriber_type = 'venue' then
      update public.venues set partner_tier = 'basic' where id = new.venue_id;
    end if;
  end if;

  return new;
end;
$$ language plpgsql security definer set search_path = public;

drop trigger if exists on_subscription_change on public.subscriptions;
create trigger on_subscription_change
  after insert or update of status, plan_key, current_period_end on public.subscriptions
  for each row execute function public.sync_subscription_effect();

alter table public.plans         enable row level security;
alter table public.subscriptions enable row level security;

-- plans: lectura pública de planes activos (para mostrar precios en
-- la app / portal de venues); los admins ven y editan todo.
create policy "Anyone authenticated can read active plans"
  on public.plans for select using (active = true or public.is_admin(auth.uid()));
create policy "Admins can insert plans"
  on public.plans for insert with check (public.is_admin(auth.uid()));
create policy "Admins can update plans"
  on public.plans for update using (public.is_admin(auth.uid()));
create policy "Admins can delete plans"
  on public.plans for delete using (public.is_admin(auth.uid()));

-- subscriptions: cada quien ve solo la suya (usuario dueño, o admin);
-- solo los admins crean/editan (activación manual desde el panel).
create policy "Users can read own subscription"
  on public.subscriptions for select using (auth.uid() = user_id or public.is_admin(auth.uid()));
create policy "Admins can insert subscriptions"
  on public.subscriptions for insert with check (public.is_admin(auth.uid()));
create policy "Admins can update subscriptions"
  on public.subscriptions for update using (public.is_admin(auth.uid()));
create policy "Admins can delete subscriptions"
  on public.subscriptions for delete using (public.is_admin(auth.uid()));

-- Seed de planes base — se pueden editar/agregar más desde el panel
-- admin (/billing) sin volver a tocar SQL.
-- Capas del modelo de negocio (ver MODELO_DE_NEGOCIO.md):
--  · Planes P2P + Emparejamiento aleatorio → SIEMPRE gratis, no tienen fila
--    acá a propósito (no se monetizan ni se planea hacerlo).
--  · Interacciones (Rutas y Mini Battles) → prueba gratis por ciudad, luego
--    suscripción — la venta es el servicio de organización, NO el consumo
--    en el punto seguro (eso lo paga cada quien directo, Outloop no lo
--    intermedia).
--  · Experiences curadas → cupo individual o grupal, ver `experiences` /
--    `experience_bookings` (sección 14) — no es una suscripción, es venta
--    por evento.
--  · Puntos seguros / aliados (B2B) → nunca se le cobra al usuario final;
--    el venue paga por ser destino de ruta, por ser sede de una Experience,
--    o por comisión sobre reservas (`commission_pct`).
insert into public.plans (key, audience, name, description, price_cents, currency, billing_period, tier, features, commission_pct, active, sort_order) values
  ('interactions_trial', 'user',  'Interacciones — prueba gratis',
    'Prueba gratuita del módulo de Rutas y Mini Battles, por ciudad. El gasto del plan en el punto seguro lo paga cada usuario aparte.',
    0, 'COP', 'one_time', null,
    '["Rutas de varias paradas en puntos seguros","Mini battles entre grupos/mesas","Duración limitada — ver config del módulo \"interactions\""]'::jsonb,
    null, true, 0),
  ('interactions_pro', 'user', 'Interacciones — suscripción',
    'Suscripción al servicio de organización de Rutas y Mini Battles una vez la ciudad ya tiene uso real (fase 2). El gasto del plan en el punto seguro se paga aparte.',
    14900, 'COP', 'monthly', null,
    '["Rutas de varias paradas en puntos seguros","Mini battles entre grupos/mesas","Prioridad de cupos"]'::jsonb,
    null, true, 1),
  ('venue_ruta_destino', 'venue', 'Aliado — destino de ruta',
    'El venue paga por aparecer como parada/destino en las Rutas del módulo de Interacciones.',
    49900, 'COP', 'monthly', null, '["Aparece como destino en rutas activas","Mayor tráfico dirigido desde la app"]'::jsonb,
    null, true, 2),
  ('venue_experience_host', 'venue', 'Aliado — sede de Experience',
    'El venue paga por ser sede de una Experience curada diseñada por Outloop.',
    0, 'COP', 'one_time', null, '["Sede de una Experience curada","Visibilidad en la Experience durante la venta de cupos"]'::jsonb,
    null, true, 3),
  ('venue_comision_reservas', 'venue', 'Aliado — comisión por reservas',
    'Sin costo fijo: Outloop cobra una comisión sobre cada reserva que le lleva al venue (rutas o Experiences).',
    0, 'COP', 'monthly', null, '["Sin costo fijo","Comisión solo sobre reservas efectivas"]'::jsonb,
    10.00, true, 4),
  -- Planes sobre el pin ("outloop"), NO sobre crearlo/unirse a él ni el
  -- emparejamiento — eso sigue y debe seguir siendo gratis (ver principio
  -- rector arriba). Cobran por visibilidad/curación adicional, no por acceso
  -- a otras personas.
  ('pin_destacado', 'user', 'Pin destacado',
    'Tu pin aparece primero en el feed y el mapa de pins cercanos mientras esté activo, con una insignia de destacado. No cambia quién puede unirse ni el emparejamiento — solo la visibilidad del pin.',
    8900, 'COP', 'one_time', null,
    '["Primer lugar en el feed y el mapa mientras el pin está activo","Insignia \"Destacado\" visible para todos"]'::jsonb,
    null, true, 5),
  ('pin_icebreaker_pro', 'user', 'Icebreaker IA sin límite',
    'El módulo gratis "icebreaker_ai" tiene un cooldown de 5 minutos por pin. Este plan lo quita y da prompts más elaborados para el chat grupal del pin.',
    4900, 'COP', 'monthly', null,
    '["Sin cooldown entre icebreakers","Prompts más elaborados para el chat grupal"]'::jsonb,
    null, true, 6)
on conflict (key) do nothing;

-- ══════════════════════════════════════════════════════════════════
-- 13. RELEASES — Versionado y auto-actualización de la app
-- ══════════════════════════════════════════════════════════════════
-- Fuente de verdad única para "¿hay una versión nueva?" en cualquier
-- shell de la app (web de escritorio, web móvil/PWA, APK Android vía
-- Capacitor). El panel admin (/releases) publica una fila nueva; el
-- cliente decide qué hacer según `mandatory`, `size_bytes` y la
-- ventana de horas de bajo uso (`offpeak_start_hour/end_hour`):
--   - mandatory = true  → se aplica de inmediato (crítica para el
--     funcionamiento: cambios de esquema, seguridad, etc.)
--   - liviana (< light_update_max_mb) → se aplica casi de inmediato
--   - pesada y no obligatoria → se descarga en segundo plano y se
--     instala en la próxima ventana de horas de bajo uso
create table if not exists public.app_releases (
  id                  uuid primary key default uuid_generate_v4(),
  platform            text not null check (platform in ('web','android','ios')),
  version             text not null,
  build_number        integer not null default 1,
  min_supported_version text,
  mandatory           boolean not null default false,
  download_url        text,
  size_bytes           bigint not null default 0,
  release_notes       text,
  offpeak_start_hour  smallint not null default 2  check (offpeak_start_hour between 0 and 23),
  offpeak_end_hour    smallint not null default 5  check (offpeak_end_hour between 0 and 23),
  active              boolean not null default true,
  published_at        timestamptz default now(),
  created_at          timestamptz default now(),
  updated_at          timestamptz default now(),
  unique (platform, version)
);

create index if not exists app_releases_platform_active
  on public.app_releases (platform, active, published_at desc);

alter table public.app_releases enable row level security;

-- Cualquiera (incluso anónimo, para la pantalla de carga antes de
-- login) puede leer releases activos; solo admins publican/editan.
create policy "Anyone can read active releases"
  on public.app_releases for select using (active = true or public.is_admin(auth.uid()));
create policy "Admins can insert releases"
  on public.app_releases for insert with check (public.is_admin(auth.uid()));
create policy "Admins can update releases"
  on public.app_releases for update using (public.is_admin(auth.uid()));
create policy "Admins can delete releases"
  on public.app_releases for delete using (public.is_admin(auth.uid()));

-- Registrado en el sistema de módulos activables, mismo patrón que el
-- resto de la plataforma, por si se quiere apagar la verificación de
-- actualizaciones sin tocar código.
insert into public.modules (key, name, description, enabled, user_configurable, config)
values ('app_updates', 'Actualizaciones automáticas', 'Chequeo y aplicación automática de nuevas versiones de la app', true, false,
  '{"light_update_max_mb": 15}'::jsonb)
on conflict (key) do nothing;

-- Seed: versión actual publicada para cada plataforma (ajusta el
-- download_url real de tu APK / store listing antes de producción).
insert into public.app_releases (platform, version, build_number, mandatory, download_url, size_bytes, release_notes, active) values
  ('web',     '1.0.0', 1, false, null, 0, 'Versión inicial', true),
  ('android', '1.0.0', 1, false, 'https://play.google.com/store/apps/details?id=com.outloop.app', 25000000, 'Versión inicial', true)
on conflict (platform, version) do nothing;


-- ══════════════════════════════════════════════════════════════════
-- 14. EXPERIENCES — eventos curados de pago (cupo individual/grupal)
-- ══════════════════════════════════════════════════════════════════
-- Ver MODELO_DE_NEGOCIO.md §2.4. Es venta por evento, no suscripción:
-- Outloop diseña un formato fijo (trivia, cena temática, actividad
-- grupal) en un punto seguro, y se vende por cupo individual (te unes
-- a un grupo ya formado) o cupo grupal (tu grupo reserva la Experience
-- completa). El cobro hoy es manual, igual que en `subscriptions`.
create table if not exists public.experiences (
  id                     uuid primary key default uuid_generate_v4(),
  title                  text not null,
  description            text,
  venue_id               uuid references public.venues(id) on delete set null,
  format                 text not null default 'both' check (format in ('individual','group','both')),
  price_individual_cents integer not null default 0 check (price_individual_cents >= 0),
  price_group_cents      integer check (price_group_cents >= 0),
  group_min_size         integer not null default 2 check (group_min_size >= 1),
  capacity               integer not null check (capacity > 0),
  starts_at              timestamptz not null,
  ends_at                timestamptz,
  active                 boolean not null default true,
  created_at             timestamptz default now(),
  updated_at             timestamptz default now()
);

create table if not exists public.experience_bookings (
  id             uuid primary key default uuid_generate_v4(),
  experience_id  uuid references public.experiences(id) on delete cascade not null,
  booking_type   text not null check (booking_type in ('individual','group')),
  user_id        uuid references public.profiles(id) on delete cascade not null,
  party_size     integer not null default 1 check (party_size >= 1),
  amount_cents   integer not null default 0 check (amount_cents >= 0),
  status         text not null default 'confirmed' check (status in ('pending','confirmed','canceled','refunded')),
  payment_method text not null default 'manual',
  notes          text,
  created_at     timestamptz default now()
);

create index if not exists experiences_active_starts on public.experiences (active, starts_at);
create index if not exists experience_bookings_experience on public.experience_bookings (experience_id);
create index if not exists experience_bookings_user on public.experience_bookings (user_id);

alter table public.experiences        enable row level security;
alter table public.experience_bookings enable row level security;

-- experiences: lectura pública de las activas (vitrina en la app);
-- solo admins crean/editan (el venue "vende" a través del admin por ahora).
create policy "Anyone can read active experiences"
  on public.experiences for select using (active = true or public.is_admin(auth.uid()));
create policy "Admins can manage experiences"
  on public.experiences for insert with check (public.is_admin(auth.uid()));
create policy "Admins can update experiences"
  on public.experiences for update using (public.is_admin(auth.uid()));
create policy "Admins can delete experiences"
  on public.experiences for delete using (public.is_admin(auth.uid()));

-- bookings: cada quien ve las suyas; admins ven y gestionan todas.
create policy "Users can read own bookings"
  on public.experience_bookings for select using (auth.uid() = user_id or public.is_admin(auth.uid()));
create policy "Users can create own bookings"
  on public.experience_bookings for insert with check (auth.uid() = user_id or public.is_admin(auth.uid()));
create policy "Admins can update bookings"
  on public.experience_bookings for update using (public.is_admin(auth.uid()));

-- Seed: un par de Experiences piloto para tener algo visible en la
-- vitrina/app y en el admin sin tener que crearlas a mano. Ajusta
-- fechas/precios reales antes de producción.
--
-- Idempotente vía `where not exists (...)` en vez de `on conflict do
-- nothing` — igual que en experience_groups más abajo, `experiences`
-- tampoco tiene ningún índice único sobre (title, venue_id), solo
-- `id` (siempre un uuid nuevo). `on conflict do nothing` sin ninguna
-- constraint con la que chocar era un no-op silencioso: cada
-- re-corrida de este seed (reset de dev, CI, docker-compose) insertaba
-- una fila duplicada nueva con el mismo título/venue.
insert into public.experiences
  (title, description, venue_id, format, price_individual_cents, price_group_cents, group_min_size, capacity, starts_at, ends_at, active)
select
  'Trivia de viernes: Medellín para foráneos',
  'Trivia temática sobre cultura paisa, con equipos mixtos de locales y visitantes. Incluye una bebida de cortesía.',
  v.id, 'both', 35000, 120000, 4, 24,
  (now() + interval '7 days' + time '19:00')::timestamptz,
  (now() + interval '7 days' + time '21:00')::timestamptz,
  true
from public.venues v where v.name = 'Bonuar'
and not exists (
  select 1 from public.experiences e
  where e.title = 'Trivia de viernes: Medellín para foráneos' and e.venue_id = v.id
);

insert into public.experiences
  (title, description, venue_id, format, price_individual_cents, price_group_cents, group_min_size, capacity, starts_at, ends_at, active)
select
  'Cena temática: sabores latinoamericanos',
  'Cena de varios tiempos con maridaje, pensada para grupos de viajeros y locales que quieren conocerse. Cupo grupal disponible para reservar la mesa completa.',
  v.id, 'both', 89000, 320000, 3, 16,
  (now() + interval '14 days' + time '20:00')::timestamptz,
  (now() + interval '14 days' + time '22:30')::timestamptz,
  true
from public.venues v where v.name = 'Huasi'
and not exists (
  select 1 from public.experiences e
  where e.title = 'Cena temática: sabores latinoamericanos' and e.venue_id = v.id
);

-- 14b. GRUPOS RECURRENTES — a diferencia de una Experience (evento
-- puntual con cupo suelto), un grupo se reúne repetidamente (ej. club de
-- running todos los sábados) y se cobra una membresía periódica. No
-- reutilizamos `subscriptions` porque esa tabla asume que cada usuario
-- tiene UNA sola suscripción activa a la vez (índice único en user_id) —
-- alguien puede tener Pro Y ser parte de dos grupos distintos a la vez,
-- así que la membresía de grupo vive en su propia tabla.
create table if not exists public.experience_groups (
  id           uuid primary key default uuid_generate_v4(),
  title        text not null,
  description  text,
  venue_id     uuid references public.venues(id) on delete set null,
  cadence      text not null check (cadence in ('weekly','biweekly','monthly')),
  weekday      smallint check (weekday between 0 and 6), -- 0 = domingo
  meeting_time time,
  capacity     integer not null default 0 check (capacity >= 0),
  price_cents  integer not null default 0 check (price_cents >= 0), -- membresía mensual
  currency     text not null default 'COP',
  active       boolean not null default true,
  created_at   timestamptz default now(),
  updated_at   timestamptz default now()
);

create table if not exists public.group_memberships (
  id           uuid primary key default uuid_generate_v4(),
  group_id     uuid references public.experience_groups(id) on delete cascade not null,
  user_id      uuid references public.profiles(id) on delete cascade not null,
  status       text not null default 'active' check (status in ('active','canceled')),
  joined_at    timestamptz default now(),
  canceled_at  timestamptz,
  notes        text,
  created_by   uuid references auth.users(id) on delete set null,
  created_at   timestamptz default now()
);

-- Un usuario no puede tener dos membresías activas al mismo grupo (sí
-- puede volver a unirse después de cancelar — por eso es parcial, no
-- un unique(group_id, user_id) plano).
create unique index if not exists group_memberships_active_unique
  on public.group_memberships (group_id, user_id) where status = 'active';

create index if not exists experience_groups_active on public.experience_groups (active);
create index if not exists group_memberships_group on public.group_memberships (group_id);
create index if not exists group_memberships_user  on public.group_memberships (user_id);

alter table public.experience_groups  enable row level security;
alter table public.group_memberships  enable row level security;

create policy "Anyone can read active groups"
  on public.experience_groups for select using (active = true or public.is_admin(auth.uid()));
create policy "Admins can manage groups"
  on public.experience_groups for insert with check (public.is_admin(auth.uid()));
create policy "Admins can update groups"
  on public.experience_groups for update using (public.is_admin(auth.uid()));
create policy "Admins can delete groups"
  on public.experience_groups for delete using (public.is_admin(auth.uid()));

create policy "Users can read own memberships"
  on public.group_memberships for select using (auth.uid() = user_id or public.is_admin(auth.uid()));
create policy "Users can create own memberships"
  on public.group_memberships for insert with check (auth.uid() = user_id or public.is_admin(auth.uid()));
create policy "Admins can update memberships"
  on public.group_memberships for update using (public.is_admin(auth.uid()));

-- Seed: un par de grupos piloto.
-- Idempotente vía `where not exists (...)` en vez de `on conflict do
-- nothing`: la tabla no tiene ningún índice único sobre (title, venue_id)
-- — solo `id`, que siempre es un uuid nuevo — así que `on conflict`
-- nunca detectaba nada y cada re-corrida de este seed insertaba una fila
-- duplicada nueva. No agregamos una unique constraint acá a propósito:
-- eso restringiría para siempre que un admin cree dos grupos con el
-- mismo título en el mismo venue desde el panel, que sí es válido.
insert into public.experience_groups
  (title, description, venue_id, cadence, weekday, meeting_time, capacity, price_cents, currency, active)
select
  'Running Club El Poblado', 'Trote suave de 5-8km todos los sábados, terminando con café. Para locales y viajeros que quieran mantener la rutina mientras están en la ciudad.',
  v.id, 'weekly', 6, '07:00', 30, 25000, 'COP', true
from public.venues v where v.name = 'Bonuar'
and not exists (
  select 1 from public.experience_groups eg
  where eg.title = 'Running Club El Poblado' and eg.venue_id = v.id
);

insert into public.experience_groups
  (title, description, venue_id, cadence, weekday, meeting_time, capacity, price_cents, currency, active)
select
  'Club de conversación en inglés', 'Encuentro quincenal para practicar inglés en un ambiente relajado, con temas guiados por un facilitador.',
  v.id, 'biweekly', 3, '18:30', 20, 15000, 'COP', true
from public.venues v where v.name = 'Huasi'
and not exists (
  select 1 from public.experience_groups eg
  where eg.title = 'Club de conversación en inglés' and eg.venue_id = v.id
);


-- ══════════════════════════════════════════════════════════════════
-- 15. CIUDADES — carga del mapa segmentada por ciudad
-- ══════════════════════════════════════════════════════════════════
-- Tabla de referencia liviana para poder detectar "¿en qué ciudad está
-- el usuario?" a partir de su GPS (distancia al centro de cada ciudad
-- activa, sin depender de un servicio de geocoding pago) y para poder
-- agregar ciudades nuevas solo con una fila — sin migraciones ni
-- deploy — el mismo principio de "arquitectura para pivotar rápido"
-- que ya usan `modules`, `plans` y `experiences`.
create table if not exists public.cities (
  key         text primary key,
  name        text not null,
  center_lat  double precision not null,
  center_lng  double precision not null,
  radius_km   numeric not null default 15 check (radius_km > 0),
  active      boolean not null default true,
  created_at  timestamptz default now()
);

alter table public.cities enable row level security;

create policy "Anyone can read active cities"
  on public.cities for select using (active = true or public.is_admin(auth.uid()));
create policy "Admins can manage cities"
  on public.cities for insert with check (public.is_admin(auth.uid()));
create policy "Admins can update cities"
  on public.cities for update using (public.is_admin(auth.uid()));
create policy "Admins can delete cities"
  on public.cities for delete using (public.is_admin(auth.uid()));

insert into public.cities (key, name, center_lat, center_lng, radius_km) values
  ('medellin', 'Medellín', 6.2442, -75.5636, 20)
on conflict (key) do nothing;

-- `venues` y `pins` quedan etiquetados por ciudad para que el mapa
-- solo pida (y el cliente solo cachee) la data de la ciudad activa.
-- Default 'medellin' para no romper filas ya existentes.
alter table public.venues add column if not exists city text not null default 'medellin' references public.cities(key);
alter table public.pins   add column if not exists city text not null default 'medellin' references public.cities(key);

create index if not exists venues_city on public.venues (city, active);
create index if not exists pins_city   on public.pins   (city, status, expires_at);

-- ══════════════════════════════════════════════════════════════════
-- 16. POLÍTICAS LEGALES — editables desde el panel admin (/policies)
-- ══════════════════════════════════════════════════════════════════
-- Antes, textos como la política de privacidad vivían hardcodeados en
-- el código de la app (apps/outloop-app), así que cualquier cambio
-- necesitaba un deploy. Ahora viven en esta tabla: el panel admin las
-- edita en caliente y la app solo las renderiza, mismo principio de
-- "arquitectura para pivotar rápido" que `modules`, `plans` y `cities`.
create table if not exists public.legal_policies (
  slug        text primary key,
  title       text not null,
  disclaimer  text,
  sections    jsonb not null default '[]'::jsonb,
  updated_at  timestamptz default now(),
  updated_by  uuid references auth.users(id) on delete set null
);

alter table public.legal_policies enable row level security;

-- Cualquier persona (incluso sin sesión) puede leer las políticas
-- publicadas — son textos legales que deben poder verse sin login.
-- Solo los admins pueden crear o editar.
create policy "Anyone can read legal policies"
  on public.legal_policies for select using (true);
create policy "Admins can insert legal policies"
  on public.legal_policies for insert with check (public.is_admin(auth.uid()));
create policy "Admins can update legal policies"
  on public.legal_policies for update using (public.is_admin(auth.uid()));

-- Semilla: contenido actual de la política de privacidad (el mismo
-- texto que antes estaba hardcodeado en /privacy), para que el panel
-- admin ya tenga algo real que editar desde el primer momento.
insert into public.legal_policies (slug, title, disclaimer, sections) values (
  'privacy',
  'Privacidad y datos',
  'Este texto es una plantilla informativa generada para Outloop y describe, en términos generales, los datos que la app recolecta según su funcionamiento actual. No sustituye asesoría legal — antes de publicarlo, pídele a un abogado que lo revise y lo ajuste a la normativa aplicable (Ley 1581 de 2012 y demás regulación vigente en Colombia).',
  '[{"title": "1. ¿Qué datos recolectamos?", "body": ["Datos de cuenta: correo electrónico, nombre para mostrar, nombre de usuario y contraseña (cifrada).", "Datos de perfil: foto de perfil, biografía, idiomas, intereses, objetivos en la app (networking, amigos, experiencias, conexión) y si eres local o visitante.", "Ubicación: tu ubicación aproximada en tiempo real mientras usas el mapa, para mostrarte outloops y negocios aliados cercanos. No almacenamos tu historial de ubicaciones.", "Contenido que generas: los outloops que creas, mensajes de chat con amigos, mensajes dentro de un outloop, reportes que envíes y tickets de soporte.", "Datos técnicos: tipo de dispositivo, sistema operativo y datos de uso básicos para diagnosticar errores."]}, {"title": "2. ¿Para qué usamos tus datos?", "body": ["Mostrarte outloops y negocios aliados relevantes cerca de tu ubicación.", "Permitirte conectar, chatear y coordinar encuentros con otras personas de la comunidad.", "Verificar tu identidad y proteger la comunidad (moderación de reportes, prevención de abuso).", "Responder tus solicitudes de soporte y sugerencias.", "Mejorar la app a partir de patrones de uso agregados y anónimos."]}, {"title": "3. ¿Con quién compartimos tus datos?", "body": ["Con otros usuarios: tu nombre, foto y perfil son visibles para otras personas de la comunidad, según la privacidad configurada.", "Con negocios aliados: si visitas un negocio aliado para reclamar un descuento, podemos confirmarle que eres usuario verificado de Outloop — no compartimos tu ubicación en tiempo real con negocios.", "No vendemos tus datos personales a terceros ni los usamos con fines publicitarios externos.", "Podemos divulgar información si la ley lo exige o para proteger la seguridad de la comunidad."]}, {"title": "4. Tus derechos", "body": ["De acuerdo con la Ley 1581 de 2012 (Habeas Data) de Colombia, tienes derecho a conocer, actualizar, rectificar y solicitar la eliminación de tus datos personales.", "Puedes editar tu perfil directamente desde la app en cualquier momento.", "Puedes solicitar la eliminación completa de tu cuenta y datos asociados escribiendo a soporte desde la app.", "Puedes revocar tu autorización para el tratamiento de tus datos, lo que puede implicar la desactivación de tu cuenta."]}, {"title": "5. Seguridad", "body": ["Tus datos se almacenan cifrados en reposo y en tránsito.", "El acceso administrativo a datos de usuarios está restringido a personal autorizado de Outloop.", "Puedes activar la verificación en dos pasos (2FA) desde tu perfil para reforzar la seguridad de tu cuenta."]}, {"title": "6. Contacto", "body": ["Para cualquier solicitud sobre tus datos personales, escríbenos desde la sección de Soporte dentro de la app."]}]'::jsonb
)
on conflict (slug) do nothing;

insert into public.legal_policies (slug, title, disclaimer, sections) values (
  'terms_venues',
  'Términos y condiciones — Outloop para negocios',
  'Este texto es una plantilla informativa generada para Outloop y describe, en términos generales, las condiciones para negocios aliados que se registran en la plataforma. No sustituye asesoría legal — antes de publicarlo, pídele a un abogado que lo revise y lo ajuste a la normativa aplicable en tu país.',
  '[{"title": "1. Registro y aprobación", "body": ["El registro de tu negocio queda sujeto a revisión y aprobación por parte del equipo de Outloop.", "La información que envíes (nombre del negocio, categoría, ubicación, datos de contacto) debe ser veraz y estar actualizada."]}, {"title": "2. Beneficios y promociones", "body": ["Los negocios aliados pueden ofrecer descuentos o beneficios exclusivos a usuarios verificados de Outloop.", "El negocio es responsable de honrar los beneficios publicados mientras estén activos en la plataforma."]}, {"title": "3. Publicidad y visibilidad", "body": ["Outloop puede ofrecer espacios de publicidad pagada dentro del mapa y otras secciones de la app, sujetos a disponibilidad y a las tarifas vigentes.", "La aprobación de una campaña de publicidad no garantiza resultados específicos de visitas o conversiones."]}, {"title": "4. Cancelación", "body": ["El negocio puede solicitar la baja de su perfil en cualquier momento contactando al equipo de Outloop.", "Outloop se reserva el derecho de suspender o dar de baja un perfil que incumpla estos términos o que reciba reportes reiterados de la comunidad."]}, {"title": "5. Contacto", "body": ["Para cualquier consulta sobre estos términos, escríbenos a través de los datos de contacto publicados en outloop.app."]}]'::jsonb
)
on conflict (slug) do nothing;

-- ══════════════════════════════════════════════════════════════════
-- 16.5 CONFIGURACIÓN DEL SITIO — fila única editable desde /settings
-- en el panel admin (nombre, tagline, logo, favicon, color de marca,
-- contacto). La app la lee de solo lectura, con fallback a los
-- defaults que antes estaban hardcodeados (ver DEFAULTS en
-- SupabaseSiteSettingsRepository.ts en ambas apps). Esta tabla y el
-- bucket `branding` de más abajo faltaban por completo en esta
-- migración — el código ya los usaba (`from('site_settings')` /
-- `storage.from('branding')`) pero nunca se habían creado acá.
-- ══════════════════════════════════════════════════════════════════
create table if not exists public.site_settings (
  id            integer primary key default 1,
  site_name     text not null default 'Outloop',
  tagline       text,
  logo_url      text,
  favicon_url   text,
  primary_color text,
  support_email text,
  contact_phone text,
  updated_at    timestamptz default now(),
  updated_by    uuid references auth.users(id) on delete set null,
  constraint site_settings_singleton check (id = 1)
);

alter table public.site_settings enable row level security;

-- Cualquiera puede leer (el nombre/logo/colores se muestran en la app
-- sin necesidad de sesión). Solo admins pueden crear o editar la fila
-- — el `update()` del repo admin hace `upsert(..., {onConflict:'id'})`,
-- por eso necesita también el `insert` además del `update`.
create policy "Anyone can read site settings"
  on public.site_settings for select using (true);
create policy "Admins can insert site settings"
  on public.site_settings for insert with check (public.is_admin(auth.uid()));
create policy "Admins can update site settings"
  on public.site_settings for update using (public.is_admin(auth.uid()));

-- Semilla: fila única con los mismos valores por defecto que antes
-- estaban hardcodeados en el código, para que el panel admin ya tenga
-- algo real que editar desde el primer momento.
insert into public.site_settings (id, site_name, tagline)
values (1, 'Outloop', 'Conecta con personas que vibran igual')
on conflict (id) do nothing;

-- Bucket para el logo/favicon del sitio (mismo patrón que `app-icons`
-- más abajo, pero acá el nombre de archivo es fijo por tipo —
-- `logo.<ext>` / `favicon.<ext>`, ver `uploadAsset()` en el repo admin
-- — porque solo hay UNA marca para todo el sitio; cada subida nueva
-- reemplaza la anterior). Límite y tipos MIME calcados de
-- `MAX_BYTES`/`ALLOWED_FAVICON_TYPES` en
-- apps/outloop-admin/src/app/settings/page.tsx.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('branding', 'branding', true, 2097152, array['image/jpeg','image/png','image/webp','image/svg+xml','image/x-icon'])
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

create policy "Branding assets are publicly readable"
  on storage.objects for select using (bucket_id = 'branding');
create policy "Admins can upload branding assets"
  on storage.objects for insert
  with check (bucket_id = 'branding' and public.is_admin(auth.uid()));
create policy "Admins can replace branding assets"
  on storage.objects for update
  using (bucket_id = 'branding' and public.is_admin(auth.uid()));
create policy "Admins can delete branding assets"
  on storage.objects for delete
  using (bucket_id = 'branding' and public.is_admin(auth.uid()));

-- ══════════════════════════════════════════════════════════════════
-- 17. CATEGORÍAS DINÁMICAS — editables desde /categories en el admin
-- ══════════════════════════════════════════════════════════════════
-- Antes `pins.category` y `venues.category` eran un check constraint
-- fijo (agregar una categoría nueva requería migración + deploy).
-- Ahora viven acá, mismo principio de "arquitectura para pivotar
-- rápido" que `modules`/`cities`/`legal_policies`: nunca se borran
-- filas (delete) — solo se desactivan (`active=false`), para no dejar
-- pins o venues históricos apuntando a una categoría inexistente.
create table if not exists public.categories (
  key         text not null,
  scope       text not null check (scope in ('pin','venue')),
  label       text not null,
  emoji       text not null default '🏷️',
  color       text not null default '#3C3489',
  sort_order  integer not null default 0,
  active      boolean not null default true,
  created_at  timestamptz default now(),
  updated_at  timestamptz default now(),
  primary key (key, scope)
);

create index if not exists categories_scope_active on public.categories (scope, active, sort_order);

alter table public.categories enable row level security;

create policy "Anyone can read active categories"
  on public.categories for select using (active = true or public.is_admin(auth.uid()));
create policy "Admins can insert categories"
  on public.categories for insert with check (public.is_admin(auth.uid()));
create policy "Admins can update categories"
  on public.categories for update using (public.is_admin(auth.uid()));
-- Sin policy de delete a propósito: el modelo de negocio es
-- desactivar, nunca borrar filas de categorías.

insert into public.categories (key, scope, label, emoji, color, sort_order) values
  ('tech',             'pin', 'Tech & Networking', '💻', '#5AC8FA', 1),
  ('arte',             'pin', 'Arte & Cultura',    '🎨', '#F472B6', 2),
  ('naturaleza',       'pin', 'Naturaleza',        '🌿', '#4ADE80', 3),
  ('social',           'pin', 'Social',            '🎉', '#FB923C', 4),
  ('food',             'pin', 'Food & Coffee',     '☕', '#F2794F', 5),
  ('nuevos_comienzos', 'pin', 'Nuevos Comienzos',  '🌱', '#2DD4BF', 6),
  ('cafe',             'venue', 'Café',            '☕', '#E8A33D', 1),
  ('bar',              'venue', 'Bar',             '🍸', '#E86A9B', 2),
  ('restaurant',       'venue', 'Restaurante',     '🍽️', '#F2794F', 3),
  ('coworking',        'venue', 'Coworking',       '💼', '#5B9BEF', 4),
  ('arte',             'venue', 'Arte & Cultura',  '🎨', '#F472B6', 5),
  ('deporte',          'venue', 'Deporte',         '⚽', '#3FD9A0', 6)
on conflict (key, scope) do nothing;

-- Reemplazamos los check constraints fijos de `pins`/`venues` por una
-- FK compuesta contra `categories`, para que la base de datos siga
-- garantizando integridad (no se puede usar una categoría que no
-- exista) sin necesitar una migración para agregar una nueva. Postgres
-- no permite un literal ('pin'/'venue') directo dentro de una FK
-- compuesta, así que usamos una columna generada que siempre vale ese
-- literal — fija el "scope" del lado de pins/venues sin duplicar
-- lógica en cada INSERT.
alter table public.pins   drop constraint if exists pins_category_check;
alter table public.venues drop constraint if exists venues_category_check;

alter table public.pins   add column if not exists category_scope text generated always as ('pin')   stored;
alter table public.venues add column if not exists category_scope text generated always as ('venue') stored;

alter table public.pins   drop constraint if exists pins_category_fkey;
alter table public.pins
  add constraint pins_category_fkey
  foreign key (category, category_scope) references public.categories (key, scope);

alter table public.venues drop constraint if exists venues_category_fkey;
alter table public.venues
  add constraint venues_category_fkey
  foreign key (category, category_scope) references public.categories (key, scope);

-- ══════════════════════════════════════════════════════════════════
-- 18. COMUNIDADES DE INTERÉS — gestión total desde /communities
-- ══════════════════════════════════════════════════════════════════
-- A diferencia de `experience_groups` (clubes que Outloop crea y
-- cobra), una `community` la PROPONE cualquier usuario desde la app
-- (ej. "Club de lectura", "Tarde de tejido") para descubrir gente con
-- el mismo hobby. Nace en `pending` y un admin la aprueba o rechaza
-- desde el panel. Gestión total desde ahí: aceptar/rechazar,
-- agregar/quitar miembros, eliminar el grupo. Toda la feature se
-- puede prender/apagar de golpe como módulo (ver seed al final de
-- esta sección), mismo mecanismo que ya apaga/prende Stories o
-- Friends.
create table if not exists public.communities (
  id                uuid primary key default uuid_generate_v4(),
  name              text not null,
  description       text,
  category_key      text,
  emoji             text not null default '✨',
  status            text not null default 'pending' check (status in ('pending','approved','rejected')),
  rejection_reason  text,
  capacity          integer check (capacity is null or capacity > 0),
  city              text references public.cities(key),
  creator_id        uuid references public.profiles(id) on delete cascade not null,
  approved_by       uuid references auth.users(id) on delete set null,
  approved_at       timestamptz,
  created_at        timestamptz default now(),
  updated_at        timestamptz default now()
);

create table if not exists public.community_members (
  community_id  uuid references public.communities(id) on delete cascade not null,
  user_id       uuid references public.profiles(id) on delete cascade not null,
  role          text not null default 'member' check (role in ('owner','member')),
  joined_at     timestamptz default now(),
  primary key (community_id, user_id)
);

create index if not exists communities_status     on public.communities (status);
create index if not exists communities_city       on public.communities (city);
create index if not exists communities_creator    on public.communities (creator_id);
create index if not exists community_members_user on public.community_members (user_id);

alter table public.communities       enable row level security;
alter table public.community_members enable row level security;

-- Cualquiera puede ver comunidades ya aprobadas (para descubrir
-- hobbies). El creador puede ver su propia propuesta mientras está
-- pendiente/rechazada. Los admins ven todo (para poder gestionarlas).
create policy "Anyone can read approved communities"
  on public.communities for select
  using (status = 'approved' or creator_id = auth.uid() or public.is_admin(auth.uid()));

-- Cualquier usuario autenticado puede proponer una comunidad — nace
-- en pending, no la publica directamente.
create policy "Users can propose communities"
  on public.communities for insert
  with check (creator_id = auth.uid() and status = 'pending');

-- El creador puede editar el texto de su propuesta mientras sigue
-- pendiente; los admins pueden editar cualquier cosa en cualquier
-- estado (incluido aprobar/rechazar).
create policy "Creator can edit own pending community"
  on public.communities for update
  using (
    public.is_admin(auth.uid())
    or (creator_id = auth.uid() and status = 'pending')
  );

create policy "Admins can delete communities"
  on public.communities for delete using (public.is_admin(auth.uid()));

-- Miembros: cualquiera puede ver la lista de miembros de una
-- comunidad visible. Un usuario puede unirse solo (si ya está
-- aprobada) o salirse; un admin puede agregar/quitar a quien sea.
create policy "Anyone can read members of visible communities"
  on public.community_members for select
  using (
    public.is_admin(auth.uid())
    or exists (
      select 1 from public.communities c
      where c.id = community_id
        and (c.status = 'approved' or c.creator_id = auth.uid())
    )
  );

create policy "Users can join approved communities"
  on public.community_members for insert
  with check (
    public.is_admin(auth.uid())
    or (
      user_id = auth.uid()
      and exists (select 1 from public.communities c where c.id = community_id and c.status = 'approved')
    )
  );

create policy "Users can leave, admins can remove anyone"
  on public.community_members for delete
  using (
    public.is_admin(auth.uid())
    or user_id = auth.uid()
  );

-- Al aprobar una comunidad, el creador queda automáticamente como
-- primer miembro (owner) — no tiene sentido un grupo aprobado sin
-- nadie adentro.
create or replace function public.handle_community_approved()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  if new.status = 'approved' and old.status is distinct from 'approved' then
    insert into public.community_members (community_id, user_id, role)
    values (new.id, new.creator_id, 'owner')
    on conflict (community_id, user_id) do nothing;
    new.approved_at := coalesce(new.approved_at, now());
  end if;
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists on_community_approved on public.communities;
create trigger on_community_approved
  before update on public.communities
  for each row execute function public.handle_community_approved();

-- Módulo para poder apagar/prender la feature completa sin deploy.
insert into public.modules (key, name, description, enabled, user_configurable)
values (
  'communities',
  'Comunidades de interés',
  'Grupos de hobbies creados por la comunidad (club de lectura, tarde de tejido, etc.), sujetos a aprobación del admin.',
  true,
  false
)
on conflict (key) do nothing;

-- ══════════════════════════════════════════════════════════════════
-- ⚠️  IMPORTANTE — Primer administrador
-- ══════════════════════════════════════════════════════════════════
-- Nadie puede otorgarse el rol de admin a sí mismo (requiere ya ser
-- admin para poder insertar en admin_users). Regístrate normal en la
-- app primero, y luego corre esto UNA VEZ, reemplazando el email:
--
-- insert into public.admin_users (user_id)
-- select id from auth.users where email = 'tu-email@ejemplo.com'
-- on conflict do nothing;
--
-- Después de eso, ya puedes otorgar/revocar admins desde el propio
-- panel admin (/admin-users), sin volver a tocar el SQL Editor.

-- ══════════════════════════════════════════════════════════════════
-- 19. APP ICON VARIANTS — ícono dinámico del launcher (Android)
-- ══════════════════════════════════════════════════════════════════
-- Android NO permite bajar un PNG arbitrario de un servidor y usarlo
-- como ícono del launcher: solo se puede alternar entre variantes que
-- YA vienen empaquetadas en el APK (una por cada `activity-alias` en
-- AndroidManifest.xml). Por eso cada fila tiene `bundled`:
--   - bundled = true  → ya existe su activity-alias + mipmap en el
--     último build publicado. El admin puede activarla YA, sin
--     republicar (la app la aplica sola al abrir, vía el plugin nativo
--     AppIconPlugin).
--   - bundled = false → el admin subió arte nuevo (`foreground_url`)
--     pero todavía no fue empaquetado en un build. Queda en `status =
--     'pending'` hasta que un dev corra `scripts/package-app-icon.mjs`
--     (agrega el mipmap + el activity-alias) y publique una nueva
--     versión en /releases — recién ahí pasa a bundled = true.
-- Solo puede haber una fila con `active = true` a la vez (índice único
-- parcial); es la que se aplica cuando no hay ninguna regla automática
-- vigente en `auto_start_at`/`auto_end_at`.
create table if not exists public.app_icon_variants (
  key                text primary key check (key ~ '^[a-z0-9_]+$'),
  name               text not null,
  description        text,
  foreground_url     text,
  background_color   text not null default '#FFFFFF' check (background_color ~ '^#[0-9A-Fa-f]{6}$'),
  bundled            boolean not null default false,
  status             text not null default 'pending' check (status in ('bundled', 'pending')),
  active             boolean not null default false,
  auto_start_at      timestamptz,
  auto_end_at        timestamptz,
  sort_order         integer not null default 0,
  created_by         uuid references auth.users(id) on delete set null,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz
);

-- Solo una variante activa a la vez.
create unique index if not exists app_icon_variants_one_active
  on public.app_icon_variants ((active)) where (active);

create index if not exists app_icon_variants_auto_window
  on public.app_icon_variants (auto_start_at, auto_end_at) where (bundled);

alter table public.app_icon_variants enable row level security;

-- Cualquiera (incluso anónimo) puede leer — la app la consulta antes
-- de login para decidir qué ícono aplicar. Solo admins escriben.
create policy "Anyone can read icon variants"
  on public.app_icon_variants for select using (true);
create policy "Admins can insert icon variants"
  on public.app_icon_variants for insert with check (public.is_admin(auth.uid()));
create policy "Admins can update icon variants"
  on public.app_icon_variants for update using (public.is_admin(auth.uid()));
create policy "Admins can delete icon variants"
  on public.app_icon_variants for delete using (public.is_admin(auth.uid()));

-- Registrado en el sistema de módulos activables, mismo patrón que
-- `app_updates` — se puede apagar el chequeo/aplicación del ícono
-- dinámico desde /modules sin tocar código.
insert into public.modules (key, name, description, enabled, user_configurable)
values ('app_icon', 'Ícono dinámico de la app', 'Permite cambiar el ícono del launcher (Android) desde el panel admin, manual o programado por fecha', true, false)
on conflict (key) do nothing;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('app-icons', 'app-icons', true, 5242880, array['image/png'])
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

create policy "App icon art is publicly readable"
  on storage.objects for select using (bucket_id = 'app-icons');
create policy "Admins can upload app icon art"
  on storage.objects for insert
  with check (bucket_id = 'app-icons' and public.is_admin(auth.uid()));
create policy "Admins can replace app icon art"
  on storage.objects for update
  using (bucket_id = 'app-icons' and public.is_admin(auth.uid()));
create policy "Admins can delete app icon art"
  on storage.objects for delete
  using (bucket_id = 'app-icons' and public.is_admin(auth.uid()));

-- Bucket para las imágenes de `ad_campaigns` (tabla más abajo, sección
-- de publicidad/VIP). Antes `image_url` solo se podía llenar pegando
-- una URL ya alojada en otro lado — este bucket permite subir el
-- archivo directamente desde el panel admin (mismo patrón que
-- `app-icons`).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('ad-campaigns', 'ad-campaigns', true, 5242880, array['image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

create policy "Ad campaign images are publicly readable"
  on storage.objects for select using (bucket_id = 'ad-campaigns');
create policy "Admins can upload ad campaign images"
  on storage.objects for insert
  with check (bucket_id = 'ad-campaigns' and public.is_admin(auth.uid()));
create policy "Admins can replace ad campaign images"
  on storage.objects for update
  using (bucket_id = 'ad-campaigns' and public.is_admin(auth.uid()));
create policy "Admins can delete ad campaign images"
  on storage.objects for delete
  using (bucket_id = 'ad-campaigns' and public.is_admin(auth.uid()));

-- Seed: las dos variantes que ya vienen empaquetadas en el APK actual
-- (ver android/app/src/main/AndroidManifest.xml). "evento" es una
-- demo de la infraestructura (mismo logo, fondo amarillo de acento) —
-- reemplázala subiendo arte real desde /app-icon cuando quieras.
insert into public.app_icon_variants (key, name, description, background_color, bundled, status, active, sort_order)
values
  ('default', 'Outloop clásico', 'Ícono de marca por defecto', '#070C12', true, 'bundled', true, 0),
  ('evento',  'Edición evento (demo)', 'Mismo logo con fondo de acento — ejemplo de variante ya empaquetada', '#6D28D9', true, 'bundled', false, 1)
on conflict (key) do nothing;

-- Corrige el color en bases ya existentes (el insert de arriba no
-- pisa filas que ya existían con el color viejo por el 'do nothing').
-- El anillo del logo es amarillo — el fondo de 'evento' NO puede ser
-- amarillo o el ícono queda invisible.
update public.app_icon_variants set background_color = '#070C12' where key = 'default' and background_color <> '#070C12';
update public.app_icon_variants set background_color = '#6D28D9' where key = 'evento'  and background_color = '#FFD23F';

-- ─── Notificaciones ─────────────────────────────────────────────────
-- `notifications`: una fila por notificación creada desde el admin.
-- `target_type='all'` va a todo el mundo; `target_type='user'` solo a
-- `target_user_id`. El estado de lectura NO vive acá (no se puede,
-- para un broadcast implicaría escribir una fila por usuario al
-- crearla) — vive en `notification_reads`, una fila por usuario que
-- efectivamente la marcó leída. "No leída" = no existe fila en
-- `notification_reads` para (notification_id, mi user_id).
create table if not exists public.notifications (
  id             uuid primary key default gen_random_uuid(),
  title          text not null check (char_length(title) between 1 and 120),
  body           text not null check (char_length(body) between 1 and 500),
  data           jsonb,
  image_url      text,
  target_type    text not null check (target_type in ('all', 'user')),
  target_user_id uuid references auth.users(id) on delete cascade,
  created_by     uuid references auth.users(id) on delete set null,
  created_at     timestamptz not null default now(),
  constraint notifications_target_user_required
    check ((target_type = 'user' and target_user_id is not null) or (target_type = 'all' and target_user_id is null))
);

create index if not exists notifications_target_user on public.notifications (target_user_id) where (target_type = 'user');
create index if not exists notifications_created_at on public.notifications (created_at desc);

create table if not exists public.notification_reads (
  notification_id uuid not null references public.notifications(id) on delete cascade,
  user_id         uuid not null references auth.users(id) on delete cascade,
  read_at         timestamptz not null default now(),
  primary key (notification_id, user_id)
);

-- Un token FCM por dispositivo (no por usuario — la misma persona
-- puede tener la app instalada en dos teléfonos). `platform` guarda
-- 'android'/'ios'/'web' por si más adelante hace falta diferenciar
-- el payload que se manda a cada uno. `on delete cascade` en user_id:
-- si se borra la cuenta, no queda un token huérfano al que alguien
-- más podría, en teoría, terminar mandándole notificaciones de otra
-- persona si el mismo device_id se reusara.
create table if not exists public.push_tokens (
  id          uuid primary key default uuid_generate_v4(),
  user_id     uuid references public.profiles(id) on delete cascade not null,
  token       text not null,
  platform    text not null default 'android' check (platform in ('android', 'ios', 'web')),
  device_id   text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (token)
);

create index if not exists push_tokens_user on public.push_tokens (user_id);

alter table public.push_tokens enable row level security;

create policy "Users manage own push tokens"
  on public.push_tokens for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

alter table public.notifications enable row level security;
alter table public.notification_reads enable row level security;

-- Un usuario ve las notificaciones globales + las que le llegaron a él directamente.
create policy "Users can read their own notifications"
  on public.notifications for select
  using (target_type = 'all' or target_user_id = auth.uid());
create policy "Admins can insert notifications"
  on public.notifications for insert with check (public.is_admin(auth.uid()));
create policy "Admins can delete notifications"
  on public.notifications for delete using (public.is_admin(auth.uid()));

-- El estado de lectura es propio de cada usuario: solo lee/escribe el suyo.
create policy "Users manage their own read state"
  on public.notification_reads for select using (user_id = auth.uid());
create policy "Users can mark their own notifications read"
  on public.notification_reads for insert with check (user_id = auth.uid());
create policy "Users can unmark their own read state"
  on public.notification_reads for delete using (user_id = auth.uid());

do $$ begin
  alter publication supabase_realtime add table public.notifications;
exception when others then null; end $$;
do $$ begin
  alter publication supabase_realtime add table public.notification_reads;
exception when others then null; end $$;

insert into public.modules (key, name, description, enabled, user_configurable)
values ('notifications', 'Notificaciones', 'Notificaciones push e in-app enviadas desde el panel admin, manuales o dirigidas a un usuario', true, true)
on conflict (key) do nothing;

-- ══════════════════════════════════════════════════════════════════
-- Notificaciones automáticas: DM nuevo, invitación a un outloop nueva
-- ══════════════════════════════════════════════════════════════════
-- La tabla `notifications` (de arriba) y todo el sistema de Realtime
-- que la acompaña (NotificationBell.tsx, useNotifications.ts) ya
-- funcionaban — pero nada los disparaba nunca. La única forma de que
-- apareciera una notificación era que un admin la mandara a mano
-- desde el panel. Un mensaje directo nuevo, o una invitación a un
-- outloop, no generaban ninguna — la persona solo se enteraba si
-- entraba directo a esa conversación o a /friends. Deben ser
-- `security definer`: la policy de insert de `notifications` exige
-- ser admin, y quien manda el DM/invitación normalmente no lo es.
create or replace function public.notify_new_direct_message()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_sender_name text;
begin
  select display_name into v_sender_name from public.profiles where id = new.sender_id;

  insert into public.notifications (title, body, data, target_type, target_user_id, created_by)
  values (
    coalesce(v_sender_name, 'Alguien') || ' te escribió',
    case
      when new.content is not null and length(trim(new.content)) > 0 then left(new.content, 200)
      when new.media_type = 'image' then '📷 Te envió una foto'
      when new.media_type = 'video' then '🎥 Te envió un video'
      when new.media_type = 'audio' then '🎤 Te envió un audio'
      else 'Nuevo mensaje'
    end,
    jsonb_build_object('type', 'direct_message', 'sender_id', new.sender_id),
    'user',
    new.receiver_id,
    new.sender_id
  );
  return new;
end;
$$;

drop trigger if exists on_direct_message_notify on public.direct_messages;
create trigger on_direct_message_notify
  after insert on public.direct_messages
  for each row execute procedure public.notify_new_direct_message();

create or replace function public.notify_new_pin_invite()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_inviter_name text;
  v_pin_title    text;
begin
  select display_name into v_inviter_name from public.profiles where id = new.inviter_id;
  select title into v_pin_title from public.pins where id = new.pin_id;

  insert into public.notifications (title, body, data, target_type, target_user_id, created_by)
  values (
    coalesce(v_inviter_name, 'Alguien') || ' te invitó a un outloop',
    coalesce(v_pin_title, 'Toca para ver los detalles'),
    jsonb_build_object('type', 'pin_invite', 'pin_id', new.pin_id, 'invite_id', new.id),
    'user',
    new.invitee_id,
    new.inviter_id
  );
  return new;
end;
$$;

drop trigger if exists on_pin_invite_notify on public.pin_invites;
create trigger on_pin_invite_notify
  after insert on public.pin_invites
  for each row execute procedure public.notify_new_pin_invite();

-- Una solicitud de amistad nueva tenía el mismo hueco.
create or replace function public.notify_new_friend_request()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_requester_name text;
begin
  if new.status = 'pending' then
    select display_name into v_requester_name from public.profiles where id = new.requester_id;
    insert into public.notifications (title, body, data, target_type, target_user_id, created_by)
    values (
      coalesce(v_requester_name, 'Alguien') || ' quiere ser tu amigo',
      'Toca para aceptar o rechazar',
      jsonb_build_object('type', 'friend_request', 'requester_id', new.requester_id),
      'user',
      new.addressee_id,
      new.requester_id
    );
  end if;
  return new;
end;
$$;

drop trigger if exists on_friend_request_notify on public.friendships;
create trigger on_friend_request_notify
  after insert on public.friendships
  for each row execute procedure public.notify_new_friend_request();

-- Un reporte nuevo tenía el mismo hueco: nada avisaba a los admins,
-- había que entrar a /reports a mirar si había algo pendiente. Manda
-- una notificación individual a cada admin (la tabla `notifications`
-- no tiene un target_type='admins', solo 'all'/'user', así que se
-- inserta una fila por admin en lugar de una sola fila compartida).
create or replace function public.notify_admins_new_report()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_reporter_name text;
  v_admin         record;
begin
  select display_name into v_reporter_name from public.profiles where id = new.reporter_id;

  for v_admin in select user_id from public.admin_users loop
    insert into public.notifications (title, body, data, target_type, target_user_id, created_by)
    values (
      '🚩 Nuevo reporte',
      coalesce(v_reporter_name, 'Alguien') || ' reportó a un usuario · ' || new.reason,
      jsonb_build_object('type', 'report', 'report_id', new.id, 'target_id', new.target_id),
      'user',
      v_admin.user_id,
      new.reporter_id
    );
  end loop;
  return new;
end;
$$;

drop trigger if exists on_report_notify_admins on public.reports;
create trigger on_report_notify_admins
  after insert on public.reports
  for each row execute procedure public.notify_admins_new_report();

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('notification-images', 'notification-images', true, 5242880, array['image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

create policy "Notification images are publicly readable"
  on storage.objects for select using (bucket_id = 'notification-images');
create policy "Admins can upload notification images"
  on storage.objects for insert
  with check (bucket_id = 'notification-images' and public.is_admin(auth.uid()));
create policy "Admins can delete notification images"
  on storage.objects for delete
  using (bucket_id = 'notification-images' and public.is_admin(auth.uid()));

-- ══════════════════════════════════════════════════════════════════
-- PUBLICIDAD (aliados verificados) + PLAN VIP
-- ══════════════════════════════════════════════════════════════════
-- Ver MODELO_DE_NEGOCIO.md. Dos negocios que comparten el mismo
-- inventario (el espacio publicitario dentro del feed):
--
--   · OFERTA  → tarjetas patrocinadas en el feed de pins, con
--     etiqueta "Patrocinado" visible y rotación limitada (nunca
--     reemplazan contenido orgánico, nunca dentro de chat/DMs).
--   · DEMANDA → EXCLUSIVA para aliados/puntos seguros ya verificados
--     en `venues`. A propósito NO se abre a marcas externas sin
--     relación previa con Outloop.
--
-- De regalo, esto resuelve el hueco que tenía el plan VIP: el tier
-- 'pro' existía en el trigger `sync_subscription_effect` pero ningún
-- plan lo usaba. Este bloque siembra el primer plan real con
-- `tier = 'pro'`.
create table if not exists public.ad_campaigns (
  id               uuid primary key default uuid_generate_v4(),
  venue_id         uuid references public.venues(id) on delete cascade not null,
  subscription_id  uuid references public.subscriptions(id) on delete set null,
  headline         text not null check (char_length(headline) between 1 and 80),
  subheadline      text check (subheadline is null or char_length(subheadline) <= 140),
  image_url        text,
  city             text not null,
  link_type        text not null default 'venue' check (link_type in ('venue', 'pin', 'experience')),
  link_pin_id        uuid references public.pins(id) on delete set null,
  link_experience_id uuid references public.experiences(id) on delete set null,
  starts_at        timestamptz not null default now(),
  ends_at          timestamptz not null,
  active           boolean not null default true,
  impressions      integer not null default 0,
  created_by       uuid references auth.users(id) on delete set null,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz,
  constraint ad_campaigns_window check (ends_at > starts_at),
  constraint ad_campaigns_link_matches_type check (
    (link_type = 'venue'      and link_pin_id is null     and link_experience_id is null) or
    (link_type = 'pin'        and link_pin_id is not null and link_experience_id is null) or
    (link_type = 'experience' and link_pin_id is null     and link_experience_id is not null)
  )
);

create index if not exists ad_campaigns_active_window
  on public.ad_campaigns (city, active, starts_at, ends_at);
create index if not exists ad_campaigns_venue on public.ad_campaigns (venue_id);

alter table public.ad_campaigns enable row level security;

create policy "Anyone can read active campaigns in window"
  on public.ad_campaigns for select
  using (
    (active = true and now() between starts_at and ends_at)
    or public.is_admin(auth.uid())
    or public.is_venue_member(venue_id, auth.uid())
  );
create policy "Admins can insert campaigns"
  on public.ad_campaigns for insert with check (public.is_admin(auth.uid()));
create policy "Admins can update campaigns"
  on public.ad_campaigns for update using (public.is_admin(auth.uid()));
create policy "Admins can delete campaigns"
  on public.ad_campaigns for delete using (public.is_admin(auth.uid()));
-- Autogestión desde el dashboard del negocio: solo si ese venue tiene
-- una suscripción vigente (la publicidad es un beneficio de pago, hoy
-- gestionada manualmente por un admin en /billing — ver AUD-09).
create policy "Venue owners can manage campaigns if subscribed"
  on public.ad_campaigns for insert with check (
    public.is_venue_owner(venue_id, auth.uid())
    and exists (
      select 1 from public.subscriptions s
      where s.venue_id = ad_campaigns.venue_id and s.subscriber_type = 'venue'
        and s.status in ('active','trialing')
    )
  );
create policy "Venue owners can update their own campaigns"
  on public.ad_campaigns for update using (public.is_venue_owner(venue_id, auth.uid()));
create policy "Venue owners can delete their own campaigns"
  on public.ad_campaigns for delete using (public.is_venue_owner(venue_id, auth.uid()));

insert into public.modules (key, name, description, enabled, user_configurable, config)
values (
  'advertising',
  'Publicidad',
  'Tarjetas patrocinadas de aliados ya verificados en el feed de pins, con etiqueta visible y rotación limitada. Nunca marcas externas sin relación con Outloop — ver MODELO_DE_NEGOCIO.md.',
  true,
  false,
  '{"rotation_every": 4}'::jsonb
)
on conflict (key) do nothing;

-- ══════════════════════════════════════════════════════════════════
-- PROMOCIÓN DE INMUEBLES
-- ══════════════════════════════════════════════════════════════════
-- Módulo nuevo: publicación de inmuebles (venta/arriendo) por agentes
-- inmobiliarios verificados o por admin. Se muestran tanto como pines
-- en el mapa (igual que un outloop, pero con su propio ícono/color en
-- el frontend) como en un listado aparte. Gratis por ahora — sin
-- suscripción ni pasarela de pago; `featured` queda listo para el día
-- que se decida monetizar "destacar" un inmueble, pero hoy solo lo
-- puede prender un admin a mano, no hay flujo de cobro conectado.

-- `is_real_estate_agent` es admin-only (protegido más abajo en
-- protect_profile_admin_columns, igual que `verified`) — nadie se
-- auto-nombra agente inmobiliario.
alter table public.profiles
  add column if not exists is_real_estate_agent boolean not null default false;

create table if not exists public.properties (
  id                uuid primary key default uuid_generate_v4(),
  owner_id          uuid references public.profiles(id) on delete cascade not null,
  title             text not null check (char_length(title) between 1 and 100),
  description       text check (description is null or char_length(description) <= 1500),
  listing_type      text not null check (listing_type in ('venta', 'arriendo')),
  property_type     text not null default 'apartamento'
                       check (property_type in ('apartamento', 'casa', 'local', 'oficina', 'lote', 'finca')),
  price             numeric(14,2) not null check (price >= 0),
  currency          text not null default 'COP',
  area_m2           numeric(8,2) check (area_m2 is null or area_m2 > 0),
  bedrooms          integer check (bedrooms is null or bedrooms >= 0),
  bathrooms         integer check (bathrooms is null or bathrooms >= 0),
  address           text check (address is null or char_length(address) <= 200),
  neighborhood      text,
  city              text not null default 'medellin' references public.cities(key),
  lat               double precision not null,
  lng               double precision not null,
  photo_urls        text[] not null default '{}',
  contact_phone     text,
  contact_whatsapp  text,
  status            text not null default 'active' check (status in ('active', 'sold', 'rented', 'inactive')),
  featured          boolean not null default false,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz
);

create index if not exists properties_city_status on public.properties (city, status);
create index if not exists properties_owner        on public.properties (owner_id);
create index if not exists properties_featured
  on public.properties (featured, created_at desc) where featured = true;

alter table public.properties enable row level security;

-- Lectura: inmuebles activos son públicos; el dueño y los admins
-- también ven los propios aunque no estén 'active' (para poder
-- editarlos/reactivarlos).
create policy "Los inmuebles activos son visibles para todos"
  on public.properties for select
  using (status = 'active' or owner_id = auth.uid() or public.is_admin(auth.uid()));

-- Publicar: solo agentes verificados (profiles.is_real_estate_agent)
-- o admin — y siempre a nombre de quien está autenticado, nunca a
-- nombre de otro usuario.
create policy "Solo agentes o admin pueden publicar inmuebles"
  on public.properties for insert
  with check (
    owner_id = auth.uid()
    and (
      public.is_admin(auth.uid())
      or exists (
        select 1 from public.profiles
        where id = auth.uid() and is_real_estate_agent = true
      )
    )
  );

create policy "El dueño o un admin puede editar el inmueble"
  on public.properties for update
  using (owner_id = auth.uid() or public.is_admin(auth.uid()));

create policy "El dueño o un admin puede borrar el inmueble"
  on public.properties for delete
  using (owner_id = auth.uid() or public.is_admin(auth.uid()));

-- `featured` es admin-only, igual que `profiles.verified` — el dueño
-- puede editar todo lo demás de su inmueble (precio, fotos, status)
-- pero no auto-destacarse. De paso, aprovecha este mismo trigger para
-- mantener `updated_at` al día en cada edición.
create or replace function public.protect_properties_admin_columns()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.role() = 'service_role' or public.is_admin(auth.uid()) then
    new.updated_at := now();
    return new;
  end if;

  new.featured := old.featured;
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists protect_properties_admin_columns_trigger on public.properties;
create trigger protect_properties_admin_columns_trigger
  before update on public.properties
  for each row execute procedure public.protect_properties_admin_columns();

-- Bucket para fotos de inmuebles. Mismo patrón de carpeta propia que
-- avatars/stories/dm-media: cada quien escribe solo dentro de
-- `properties/{su user_id}/...`, pero además tiene que ser agente o
-- admin (igual que el insert en la tabla) — si no, alguien no-agente
-- podría subir fotos aunque nunca vaya a poder crear la fila de
-- `properties` que las use.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('properties', 'properties', true, 10485760, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

create policy "Las fotos de inmuebles son públicas"
  on storage.objects for select using (bucket_id = 'properties');

create policy "Agentes o admin pueden subir fotos de inmuebles"
  on storage.objects for insert
  with check (
    bucket_id = 'properties'
    and name like 'properties/' || auth.uid()::text || '/%'
    and (
      public.is_admin(auth.uid())
      or exists (
        select 1 from public.profiles
        where id = auth.uid() and is_real_estate_agent = true
      )
    )
  );

create policy "El dueño o admin puede reemplazar sus fotos de inmuebles"
  on storage.objects for update
  using (
    bucket_id = 'properties'
    and (name like 'properties/' || auth.uid()::text || '/%' or public.is_admin(auth.uid()))
  );

create policy "El dueño o admin puede borrar sus fotos de inmuebles"
  on storage.objects for delete
  using (
    bucket_id = 'properties'
    and (name like 'properties/' || auth.uid()::text || '/%' or public.is_admin(auth.uid()))
  );

insert into public.modules (key, name, description, enabled, user_configurable, config)
values (
  'real_estate',
  'Promoción de Inmuebles',
  'Publicación de inmuebles (venta/arriendo) por agentes verificados o admin. Se muestran como pines en el mapa y en un listado aparte. Gratis por ahora, sin suscripción — ver MODELO_DE_NEGOCIO.md si se decide monetizar "destacar" a futuro.',
  true,
  false,
  '{}'::jsonb
)
on conflict (key) do nothing;

insert into public.plans (key, audience, name, description, price_cents, currency, billing_period, tier, features, commission_pct, active, sort_order) values
  ('venue_feed_patrocinado', 'venue', 'Aliado — feed patrocinado',
    'El venue paga por aparecer como tarjeta patrocinada en el feed de pins, con etiqueta visible y rotación limitada. No reemplaza contenido orgánico ni aparece dentro de chat/DMs. Exclusivo para aliados ya verificados en Outloop.',
    59900, 'COP', 'monthly', null,
    '["Tarjeta patrocinada en el feed con rotación limitada","Etiqueta \"Patrocinado\" siempre visible","Enlaza a un pin o Experience real del venue","Exclusivo para aliados ya verificados"]'::jsonb,
    null, true, 7),
  ('user_vip_monthly', 'user', 'VIP',
    'Agrupa en un solo plan los beneficios pagos de usuario que hoy se venden sueltos (icebreaker sin cooldown, pines destacados, prioridad de cupos), con descuento frente a comprarlos por separado, más feed sin publicidad y dos beneficios nuevos.',
    19900, 'COP', 'monthly', 'pro',
    '["Icebreaker IA sin cooldown","Pines destacados ilimitados","Prioridad de cupos en Interacciones","Filtros de búsqueda avanzados","Acceso anticipado a Experiences (24h)","Feed sin tarjetas patrocinadas","Insignia VIP en el perfil","Stats de tus planes"]'::jsonb,
    null, true, 8)
on conflict (key) do nothing;

-- ══════════════════════════════════════════════════════════════════
-- CONECTAR BENEFICIOS VIP — pin destacado + icebreaker sin cooldown
-- ══════════════════════════════════════════════════════════════════
-- "Destacar" es una acción sobre un PIN específico — `subscriptions`
-- es account-level, así que la propiedad vive directo en
-- `pins.featured_until` en vez de forzar esa relación ahí.
alter table public.pins add column if not exists featured_until timestamptz;

create index if not exists pins_featured_order
  on public.pins (featured_until desc nulls last, created_at desc)
  where status = 'active';

create or replace function public.enforce_pin_feature_requires_vip()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.featured_until is distinct from old.featured_until then
    if auth.uid() is distinct from old.creator_id then
      raise exception 'Solo el creador del pin puede destacarlo';
    end if;

    if new.featured_until is not null then
      if not exists (
        select 1 from public.profiles
        where id = auth.uid() and pro_until > now()
      ) then
        raise exception 'Destacar un pin requiere VIP activo';
      end if;

      if new.featured_until > new.expires_at then
        new.featured_until := new.expires_at;
      end if;
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists enforce_pin_feature_requires_vip_trigger on public.pins;
create trigger enforce_pin_feature_requires_vip_trigger
  before update of featured_until on public.pins
  for each row execute procedure public.enforce_pin_feature_requires_vip();

-- Icebreaker sin cooldown para VIP: no necesita esquema nuevo — el
-- bypass se valida en apps/outloop-app/src/app/api/icebreaker/route.ts
-- consultando profiles.pro_until directamente.

-- ══════════════════════════════════════════════════════════════════
-- CONSENTIMIENTO DE RESPONSABILIDAD
-- ══════════════════════════════════════════════════════════════════
-- Sostiene "cada plan es bajo tu responsabilidad" (MODELO_DE_NEGOCIO.md).
-- Registro explícito, versionado (guarda qué versión del texto legal
-- se aceptó) y forzado por trigger — no un checkbox que el cliente
-- pueda saltarse editando el request.
--
-- ⚠️  El texto legal real (LIABILITY_VERSION en
-- apps/outloop-app/src/lib/legal.ts) es un placeholder. Debe
-- reemplazarse por un abogado local ANTES de lanzar cualquier capa paga.
-- pin_id es DEFERRABLE INITIALLY DEFERRED: create_pin_with_consent()
-- (más abajo) inserta esta fila ANTES que el pin exista, dentro de
-- la misma transacción — la FK solo se valida al COMMIT, momento en
-- el que el pin ya fue insertado. Ver 20260723_fix_liability_consent_pin_create.sql
-- para el detalle del bug que esto resuelve.
create table if not exists public.plan_liability_acceptances (
  id             uuid primary key default uuid_generate_v4(),
  user_id        uuid references public.profiles(id) on delete cascade not null,
  pin_id         uuid references public.pins(id) on delete cascade deferrable initially deferred not null,
  action         text not null check (action in ('create_pin', 'join_pin')),
  legal_version  text not null,
  accepted_at    timestamptz not null default now(),
  unique (user_id, pin_id, action)
);

create index if not exists plan_liability_acceptances_pin on public.plan_liability_acceptances (pin_id);
create index if not exists plan_liability_acceptances_user on public.plan_liability_acceptances (user_id);

alter table public.plan_liability_acceptances enable row level security;

create policy "Users can record their own acceptance"
  on public.plan_liability_acceptances for insert
  with check (user_id = auth.uid());
create policy "Users can read their own acceptances"
  on public.plan_liability_acceptances for select
  using (user_id = auth.uid() or public.is_admin(auth.uid()));

create or replace function public.enforce_liability_consent_on_pin_create()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if not exists (
    select 1 from public.plan_liability_acceptances
    where user_id = new.creator_id
      and pin_id = new.id
      and action = 'create_pin'
  ) then
    raise exception 'Falta el consentimiento de responsabilidad para crear este outloop';
  end if;
  return new;
end;
$$;

drop trigger if exists enforce_liability_consent_on_pin_create_trigger on public.pins;
create trigger enforce_liability_consent_on_pin_create_trigger
  before insert on public.pins
  for each row execute procedure public.enforce_liability_consent_on_pin_create();

create or replace function public.enforce_liability_consent_on_pin_join()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_creator_id uuid;
begin
  select creator_id into v_creator_id from public.pins where id = new.pin_id;

  if new.user_id = v_creator_id then
    if not exists (
      select 1 from public.plan_liability_acceptances
      where user_id = new.user_id and pin_id = new.pin_id and action = 'create_pin'
    ) then
      raise exception 'Falta el consentimiento de responsabilidad del creador para este outloop';
    end if;
  else
    if not exists (
      select 1 from public.plan_liability_acceptances
      where user_id = new.user_id and pin_id = new.pin_id and action = 'join_pin'
    ) then
      raise exception 'Falta el consentimiento de responsabilidad para unirte a este outloop';
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists enforce_liability_consent_on_pin_join_trigger on public.pin_members;
create trigger enforce_liability_consent_on_pin_join_trigger
  before insert on public.pin_members
  for each row execute procedure public.enforce_liability_consent_on_pin_join();

-- Crea el pin + registra el consentimiento + agrega al creador como
-- miembro + manda el mensaje de sistema, todo en una sola
-- transacción. Reemplaza la secuencia de inserts separados que
-- hacía useCreatePin desde el cliente (cada llamada de Supabase JS
-- es su propia transacción vía PostgREST, así que esa secuencia no
-- podía satisfacer la FK diferida + el trigger a la vez).
create or replace function public.create_pin_with_consent(
  p_title         text,
  p_description   text,
  p_category      text,
  p_lat           double precision,
  p_lng           double precision,
  p_city          text,
  p_venue_name    text,
  p_max_members   integer,
  p_expires_at    timestamptz,
  p_meeting_point text,
  p_legal_version text
)
returns public.pins
language plpgsql
security definer
-- 'extensions' además de 'public': en Supabase, uuid-ossp (uuid_generate_v4)
-- vive en el schema `extensions`, no en `public`. Los defaults de columna
-- (id uuid default uuid_generate_v4()) no sufren esto porque se resuelven
-- aparte al crear la tabla, pero una función con search_path restringido sí
-- necesita el schema explícito para encontrarla en tiempo de ejecución.
set search_path = public, extensions
as $$
declare
  v_user_id uuid := auth.uid();
  v_pin_id  uuid := uuid_generate_v4();
  v_pin     public.pins;
begin
  if v_user_id is null then
    raise exception 'Debes iniciar sesión para crear un outloop';
  end if;

  -- Esta función es security definer — sus inserts no pasan por las
  -- policies normales de `pins`/`pin_members` (esas SÍ ya exigen
  -- is_active_user, ver más abajo en el archivo), así que el chequeo
  -- se repite acá a mano. Sin esto, alguien baneado podía seguir
  -- creando outloops via este RPC aunque la policy directa a `pins`
  -- se lo bloqueara. Ver auditoría de seguridad, ronda 2.
  if not public.is_active_user(v_user_id) then
    raise exception 'Tu cuenta no puede crear nuevos outloops';
  end if;

  if p_legal_version is null or length(trim(p_legal_version)) = 0 then
    raise exception 'Debes aceptar que el plan es bajo tu responsabilidad';
  end if;

  insert into public.plan_liability_acceptances (user_id, pin_id, action, legal_version)
  values (v_user_id, v_pin_id, 'create_pin', p_legal_version);

  insert into public.pins (
    id, creator_id, title, description, category, lat, lng, city,
    venue_name, max_members, expires_at, meeting_point, status
  ) values (
    v_pin_id, v_user_id, p_title, p_description, p_category, p_lat, p_lng,
    coalesce(p_city, 'medellin'), p_venue_name, p_max_members, p_expires_at,
    p_meeting_point, 'active'
  )
  returning * into v_pin;

  insert into public.pin_members (pin_id, user_id, status, confirmed_attendance)
  values (v_pin_id, v_user_id, 'active', true);

  insert into public.pin_messages (pin_id, sender_id, content, type)
  values (v_pin_id, v_user_id, '📍 Outloop creado. ¡Únete!', 'system');

  return v_pin;
end;
$$;

grant execute on function public.create_pin_with_consent(
  text, text, text, double precision, double precision, text, text,
  integer, timestamptz, text, text
) to authenticated;

-- ══════════════════════════════════════════════════════════════════
-- MFA REAL: exigir AAL2 en RLS cuando hay 2FA activo (ver la nota
-- completa junto a session_meets_aal_requirement(), más arriba en
-- este archivo). Va acá, al final, a propósito — recién ahora existen
-- TODAS las tablas de public.
-- ══════════════════════════════════════════════════════════════════
do $$
declare
  t record;
begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format(
      'drop policy if exists "MFA: exige AAL2 si hay 2FA activo" on public.%I',
      t.tablename
    );
    execute format(
      'create policy "MFA: exige AAL2 si hay 2FA activo" on public.%I as restrictive for all using (public.session_meets_aal_requirement())',
      t.tablename
    );
  end loop;
end $$;

-- ✅ Setup v5 completo (categorías dinámicas + comunidades + ícono dinámico
--    + notificaciones + publicidad/VIP + consentimiento de responsabilidad).
--    Verifica con diagnostico.sql
