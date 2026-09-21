-- ══════════════════════════════════════════════════════════════════
-- OUTLOOP — Reset / actualización para producción
-- Aplica el esquema más reciente sobre una base de datos EXISTENTE sin
-- borrar tablas ni datos: usa el mismo cuerpo que setup.sql, pero cada
-- pieza no-idempotente por naturaleza (políticas RLS, la suscripción a
-- Realtime, los cron jobs) queda envuelta para poder re-ejecutar este
-- archivo las veces que haga falta sin reinstalar desde cero.
-- Para una base de datos nueva/vacía, usa setup.sql en su lugar.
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
  deactivated          boolean     not null default false,
  deactivated_at       timestamptz,
  deactivation_reason  text,
  created_at           timestamptz default now()
);

-- `deactivated*` se agregaron después del setup inicial — en bases ya
-- existentes el `create table if not exists` de arriba no las crea.
alter table public.profiles add column if not exists deactivated boolean not null default false;
alter table public.profiles add column if not exists deactivated_at timestamptz;
alter table public.profiles add column if not exists deactivation_reason text;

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
  discount_pct  integer     default 10,
  partner_tier  text        default 'basic' check (partner_tier in ('basic','premium')),
  active        boolean     default false,
  photo_urls    text[]      default '{}',
  hours         text check (hours is null or length(hours) <= 100),
  description   text check (description is null or length(description) <= 800),
  created_at    timestamptz default now()
);

-- El check de `category` se agregó después del setup inicial — en
-- bases ya existentes el `create table if not exists` de arriba no
-- lo aplica, así que se retrofitea acá.
alter table public.venues drop constraint if exists venues_category_check;
alter table public.venues add constraint venues_category_check
  check (category in ('cafe','bar','restaurant','coworking','arte','deporte'));

-- Límites de longitud (retrofit, mismo motivo que arriba). Sin esto,
-- `venues.*` era uno de los vectores del XSS almacenado corregido en
-- MapView.tsx, además de higiene de input general.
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

-- Por si `venues` ya existía sin estas columnas.
alter table public.venues add column if not exists email text;
alter table public.venues add column if not exists phone text;

-- ══════════════════════════════════════════════════════════════════
-- DASHBOARD DE NEGOCIOS (outloop-venues) — ver setup.sql para el
-- razonamiento completo de cada tabla/policy.
-- ══════════════════════════════════════════════════════════════════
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

-- Retrofit para bases ya existentes (pins.title es el campo del hallazgo
-- de XSS almacenado en MapView.tsx).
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
  seen_at      timestamptz,
  created_at   timestamptz default now(),
  constraint dm_has_content check (content is not null or media_url is not null),
  constraint no_self_dm     check (sender_id != receiver_id)
);
create index if not exists dm_receiver on public.direct_messages(receiver_id, created_at desc);
create index if not exists dm_sender   on public.direct_messages(sender_id,   created_at desc);
create index if not exists dm_expires  on public.direct_messages(expires_at) where expires_at is not null;

-- Retrofit: distingue "entregado" de "visto" — antes solo existía
-- seen_at. Los mensajes viejos quedan con delivered_at null (no hay
-- forma retroactiva de saber si de hecho llegaron); el catch-up de
-- useDmDeliveryTracker en el cliente los va a marcar como entregados
-- la próxima vez que cada receptor abra la app.
alter table public.direct_messages add column if not exists delivered_at timestamptz;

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
create table if not exists public.reports (
  id           uuid primary key default uuid_generate_v4(),
  reporter_id  uuid references public.profiles(id) on delete cascade not null,
  target_id    uuid references public.profiles(id) on delete cascade not null,
  pin_id       uuid references public.pins(id) on delete set null,
  reason       text not null,
  details      text,
  status       text not null default 'pending' check (status in ('pending','reviewed','dismissed')),
  created_at   timestamptz default now(),
  constraint no_self_report check (reporter_id != target_id)
);
create index if not exists reports_status on public.reports(status, created_at desc);
create index if not exists reports_target on public.reports(target_id);

-- Retrofit para bases ya existentes: taxonomía fija de motivos (antes
-- texto libre) + rastro de auditoría de quién resolvió cada reporte y
-- por qué. Ver piloto de moderación.
alter table public.reports add column if not exists reviewed_by uuid references auth.users(id) on delete set null;
alter table public.reports add column if not exists reviewed_at timestamptz;
alter table public.reports add column if not exists resolution_note text;

-- Si ya había reportes con `reason` en texto libre (previo a esta
-- taxonomía), se normalizan a 'other' para no romper el constraint de
-- abajo — no se pierden, `details` conserva el texto original tal cual
-- se escribió.
update public.reports
set reason = 'other'
where reason not in (
  'harassment', 'inappropriate_content', 'fake_profile',
  'scam', 'spam', 'safety_concern', 'other'
);

alter table public.reports drop constraint if exists reports_reason_check;
alter table public.reports add constraint reports_reason_check
  check (reason in (
    'harassment', 'inappropriate_content', 'fake_profile',
    'scam', 'spam', 'safety_concern', 'other'
  ));

alter table public.reports drop constraint if exists reports_details_check;
alter table public.reports add constraint reports_details_check
  check (details is null or length(details) <= 1000);

alter table public.reports drop constraint if exists reports_resolution_note_check;
alter table public.reports add constraint reports_resolution_note_check
  check (resolution_note is null or length(resolution_note) <= 1000);

-- Evita spam de reportes: el mismo reportante no puede abrir dos
-- reportes PENDIENTES sobre el mismo target por el mismo motivo (y el
-- mismo pin, si aplica). Puede volver a reportar si el anterior ya se
-- resolvió (reviewed/dismissed) — por ejemplo, si la conducta se repite.
create unique index if not exists reports_no_duplicate_pending
  on public.reports (reporter_id, target_id, reason, coalesce(pin_id, '00000000-0000-0000-0000-000000000000'))
  where (status = 'pending');

-- module_health_events — tabla nueva, ver setup.sql para el detalle
-- de las decisiones de diseño.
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
               'deactivated', 'reactivated'
             )),
  reason     text,
  actor_id   uuid references auth.users(id) on delete set null,
  created_at timestamptz default now()
);

-- Retrofit para bases ya existentes: agrega las 2 acciones nuevas del
-- flag `is_real_estate_agent` (módulo Promoción de Inmuebles) a la
-- lista de acciones válidas de user_status_history.
alter table public.user_status_history
  drop constraint if exists user_status_history_action_check;
alter table public.user_status_history
  add constraint user_status_history_action_check
  check (action in (
    'banned', 'verified', 'pro_granted', 'pro_revoked',
    'deactivated', 'reactivated',
    'real_estate_agent_granted', 'real_estate_agent_revoked'
  ));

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
  disabled_reason    text,
  config             jsonb not null default '{}'::jsonb,
  updated_at         timestamptz default now(),
  updated_by         uuid references auth.users(id) on delete set null
);

-- Por si `modules` ya existía de una corrida anterior de reset.sql
-- (create table if not exists no la habría creado con esta columna).
alter table public.modules add column if not exists disabled_reason text;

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

-- Rechaza el insert si el pin ya está lleno (BEFORE INSERT + lock) en
-- vez de dejarlo pasar y marcar 'full' después — ver la nota completa
-- en setup.sql. Fix de la race condition (TOCTOU) del checklist de
-- lanzamiento, sección 10.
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

-- Bloqueo global entre dos perfiles — ver la nota completa en
-- setup.sql. Fuente de verdad única para las policies de `pins` y
-- `pin_members` de más abajo. Checklist de lanzamiento, sección 5.
create or replace function public.is_blocked_between(a uuid, b uuid)
returns boolean as $$
  select exists (
    select 1 from public.friendships
    where status = 'blocked'
      and ((requester_id = a and addressee_id = b)
        or (requester_id = b and addressee_id = a))
  );
$$ language sql security definer set search_path = public stable;

-- Ver la nota completa en setup.sql — evita el punto ciego de RLS
-- dentro de la policy de insert de pin_members.
create or replace function public.get_pin_creator(p_pin_id uuid)
returns uuid as $$
  select creator_id from public.pins where id = p_pin_id;
$$ language sql security definer set search_path = public stable;

-- Ver la nota completa en setup.sql (banned/deactivated ahora sí se
-- verifican en RLS — auditoría de seguridad, ronda 2).
create or replace function public.is_active_user(check_user_id uuid)
returns boolean as $$
  select coalesce(
    (select not (banned or deactivated) from public.profiles where id = check_user_id),
    false
  );
$$ language sql security definer set search_path = public stable;

-- MFA real — ver la nota completa en setup.sql. El DO block que
-- aplica esto como policy restrictive a todas las tablas va al final
-- de este archivo (tiene que correr después de que existan todas).
create or replace function public.session_meets_aal_requirement()
returns boolean
language sql
security definer
set search_path = public, auth, extensions
stable
as $$
  select case
    when auth.uid() is null then true
    -- Bug real: esta policy se aplicaba sin excepción a cada tabla,
    -- incluidas las de administración (modules, admin_users, etc).
    -- Un admin con 2FA activo en su propia cuenta y sesión en aal1
    -- quedaba bloqueado en silencio para CUALQUIER operación (RLS
    -- restrictive no tira error, solo afecta 0 filas) — se veía como
    -- "el módulo no se deja apagar". Ver la nota larga en setup.sql.
    when public.is_admin(auth.uid()) then true
    when exists (
      select 1 from auth.mfa_factors
      where user_id = auth.uid() and status = 'verified'
    ) then coalesce(auth.jwt()->>'aal', 'aal1') = 'aal2'
    else true
  end;
$$;

-- Ver la nota completa en setup.sql.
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
  -- reactivarla él mismo — ver la misma nota en setup.sql. PERO si
  -- está bajo legal_hold (proceso legal en curso), ni el dueño puede.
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
drop policy if exists "Profiles are public" on public.profiles;
create policy "Profiles are public"
  on public.profiles for select using (true);
drop policy if exists "Users can insert own profile" on public.profiles;
create policy "Users can insert own profile"
  on public.profiles for insert with check (auth.uid() = id);
drop policy if exists "Users can update own profile" on public.profiles;
create policy "Users can update own profile"
  on public.profiles for update using (auth.uid() = id);
drop policy if exists "Admins can update any profile" on public.profiles;
create policy "Admins can update any profile"
  on public.profiles for update using (public.is_admin(auth.uid()));

-- venues (públicos solo los activos; admin ve y gestiona todos —
-- antes esta tabla no tenía NINGUNA policy de escritura. Auditoría,
-- ronda 2.)
drop policy if exists "Active venues are public" on public.venues;
create policy "Active venues are public"
  on public.venues for select using (
    active = true or public.is_admin(auth.uid()) or public.is_venue_member(id, auth.uid())
  );
drop policy if exists "Admins can insert venues" on public.venues;
create policy "Admins can insert venues"
  on public.venues for insert with check (public.is_admin(auth.uid()));
-- Bug encontrado en la auditoría del dashboard de negocios: el
-- formulario público de registro nunca tuvo permiso de insertar —
-- llevaba roto desde el principio. Solo en estado pendiente.
drop policy if exists "Anyone can submit a pending venue application" on public.venues;
create policy "Anyone can submit a pending venue application"
  on public.venues for insert with check (active = false);
drop policy if exists "Admins can update venues" on public.venues;
create policy "Admins can update venues"
  on public.venues for update using (public.is_admin(auth.uid()));
drop policy if exists "Venue owners can update their own venue" on public.venues;
create policy "Venue owners can update their own venue"
  on public.venues for update using (public.is_venue_owner(id, auth.uid()));
drop policy if exists "Admins can delete venues" on public.venues;
create policy "Admins can delete venues"
  on public.venues for delete using (public.is_admin(auth.uid()));

-- venue_members
alter table public.venue_members enable row level security;
drop policy if exists "Members see their own venue's team" on public.venue_members;
create policy "Members see their own venue's team"
  on public.venue_members for select using (
    public.is_admin(auth.uid()) or public.is_venue_member(venue_id, auth.uid())
  );
drop policy if exists "Admins can invite venue members" on public.venue_members;
create policy "Admins can invite venue members"
  on public.venue_members for insert with check (public.is_admin(auth.uid()));
drop policy if exists "Owners can invite staff to their own venue" on public.venue_members;
create policy "Owners can invite staff to their own venue"
  on public.venue_members for insert with check (public.is_venue_owner(venue_id, auth.uid()));
drop policy if exists "First registrant becomes the venue's owner" on public.venue_members;
create policy "First registrant becomes the venue's owner"
  on public.venue_members for insert with check (
    auth.uid() = user_id and role = 'owner'
    and not exists (select 1 from public.venue_members vm2 where vm2.venue_id = venue_members.venue_id)
  );
drop policy if exists "Invited users can accept their own invite" on public.venue_members;
create policy "Invited users can accept their own invite"
  on public.venue_members for update
  using (user_id is null and email = (auth.jwt() ->> 'email'))
  with check (user_id = auth.uid());
drop policy if exists "Admins can remove venue members" on public.venue_members;
create policy "Admins can remove venue members"
  on public.venue_members for delete using (public.is_admin(auth.uid()));
drop policy if exists "Owners can remove staff from their own venue" on public.venue_members;
create policy "Owners can remove staff from their own venue"
  on public.venue_members for delete using (public.is_venue_owner(venue_id, auth.uid()));

-- venue_promotions
alter table public.venue_promotions enable row level security;
drop policy if exists "Anyone can read active promotions of public venues" on public.venue_promotions;
create policy "Anyone can read active promotions of public venues"
  on public.venue_promotions for select using (
    (active = true and exists (select 1 from public.venues v where v.id = venue_id and v.active = true))
    or public.is_admin(auth.uid())
    or public.is_venue_member(venue_id, auth.uid())
  );
drop policy if exists "Venue members can manage their own promotions" on public.venue_promotions;
create policy "Venue members can manage their own promotions"
  on public.venue_promotions for insert with check (public.is_venue_member(venue_id, auth.uid()) or public.is_admin(auth.uid()));
drop policy if exists "Venue members can update their own promotions" on public.venue_promotions;
create policy "Venue members can update their own promotions"
  on public.venue_promotions for update using (public.is_venue_member(venue_id, auth.uid()) or public.is_admin(auth.uid()));
drop policy if exists "Venue members can delete their own promotions" on public.venue_promotions;
create policy "Venue members can delete their own promotions"
  on public.venue_promotions for delete using (public.is_venue_member(venue_id, auth.uid()) or public.is_admin(auth.uid()));

-- venue_events
alter table public.venue_events enable row level security;
drop policy if exists "Anyone can log a venue event" on public.venue_events;
create policy "Anyone can log a venue event"
  on public.venue_events for insert with check (true);
drop policy if exists "Venue members read their own stats" on public.venue_events;
create policy "Venue members read their own stats"
  on public.venue_events for select using (
    public.is_admin(auth.uid()) or public.is_venue_member(venue_id, auth.uid())
  );

-- pins (admin ahora puede update/delete cualquier pin; insert exige
-- is_active_user. Auditoría, ronda 2.)
drop policy if exists "Active pins are public" on public.pins;
create policy "Active pins are public"
  on public.pins for select using (
    (status in ('active','full') and not public.is_blocked_between(auth.uid(), creator_id))
    or public.is_admin(auth.uid())
  );
drop policy if exists "Authenticated users can create pins" on public.pins;
create policy "Authenticated users can create pins"
  on public.pins for insert with check (
    auth.uid() = creator_id and public.is_active_user(auth.uid())
  );
drop policy if exists "Creators can update own pins" on public.pins;
create policy "Creators can update own pins"
  on public.pins for update using (auth.uid() = creator_id);
drop policy if exists "Admins can update any pin" on public.pins;
create policy "Admins can update any pin"
  on public.pins for update using (public.is_admin(auth.uid()));
drop policy if exists "Creators can delete own pins" on public.pins;
create policy "Creators can delete own pins"
  on public.pins for delete using (auth.uid() = creator_id);
drop policy if exists "Admins can delete any pin" on public.pins;
create policy "Admins can delete any pin"
  on public.pins for delete using (public.is_admin(auth.uid()));

-- pin_members (insert exige is_active_user; admin puede forzar update)
drop policy if exists "Anyone can see pin members" on public.pin_members;
create policy "Anyone can see pin members"
  on public.pin_members for select using (true);
drop policy if exists "Authenticated can join pins" on public.pin_members;
create policy "Authenticated can join pins"
  on public.pin_members for insert with check (
    auth.uid() = user_id
    and public.is_active_user(auth.uid())
    and not public.is_blocked_between(auth.uid(), public.get_pin_creator(pin_id))
  );
drop policy if exists "Members can update own membership" on public.pin_members;
create policy "Members can update own membership"
  on public.pin_members for update using (auth.uid() = user_id);
drop policy if exists "Admins can update any membership" on public.pin_members;
create policy "Admins can update any membership"
  on public.pin_members for update using (public.is_admin(auth.uid()));

-- pin_messages (insert exige is_active_user)
drop policy if exists "Members can read messages" on public.pin_messages;
create policy "Members can read messages"
  on public.pin_messages for select using (
    exists (select 1 from public.pin_members
            where pin_id = pin_messages.pin_id
              and user_id = auth.uid() and status = 'active')
  );
drop policy if exists "Members can send messages" on public.pin_messages;
create policy "Members can send messages"
  on public.pin_messages for insert with check (
    auth.uid() = sender_id and
    public.is_active_user(auth.uid()) and
    exists (select 1 from public.pin_members
            where pin_id = pin_messages.pin_id
              and user_id = auth.uid() and status = 'active')
  );

-- icebreakers
drop policy if exists "Members can read icebreakers" on public.icebreakers;
create policy "Members can read icebreakers"
  on public.icebreakers for select using (
    exists (select 1 from public.pin_members
            where pin_id = icebreakers.pin_id
              and user_id = auth.uid() and status = 'active')
  );

-- friendships (insert exige is_active_user)
drop policy if exists "Users can see own friendships" on public.friendships;
create policy "Users can see own friendships"
  on public.friendships for select using (
    auth.uid() = requester_id or auth.uid() = addressee_id
  );
drop policy if exists "Users can send friend requests" on public.friendships;
create policy "Users can send friend requests"
  on public.friendships for insert with check (
    auth.uid() = requester_id and public.is_active_user(auth.uid())
  );
drop policy if exists "Addressee can update friendship" on public.friendships;
create policy "Addressee can update friendship"
  on public.friendships for update using (auth.uid() = addressee_id);
drop policy if exists "Either party can delete friendship" on public.friendships;
create policy "Either party can delete friendship"
  on public.friendships for delete using (
    auth.uid() = requester_id or auth.uid() = addressee_id
  );

-- pin_invites
drop policy if exists "Users can see own pin invites" on public.pin_invites;
create policy "Users can see own pin invites"
  on public.pin_invites for select using (
    auth.uid() = inviter_id or auth.uid() = invitee_id
  );
drop policy if exists "Members can send pin invites" on public.pin_invites;
create policy "Members can send pin invites"
  on public.pin_invites for insert with check (
    auth.uid() = inviter_id and
    public.is_active_user(auth.uid()) and
    exists (select 1 from public.pin_members
            where pin_id = pin_invites.pin_id
              and user_id = auth.uid() and status = 'active')
  );
drop policy if exists "Invitee can update invite" on public.pin_invites;
create policy "Invitee can update invite"
  on public.pin_invites for update using (auth.uid() = invitee_id);

-- direct_messages (insert exige is_active_user)
drop policy if exists "DM participants can read" on public.direct_messages;
create policy "DM participants can read"
  on public.direct_messages for select using (
    auth.uid() = sender_id or auth.uid() = receiver_id
  );
drop policy if exists "Send DMs to friends only" on public.direct_messages;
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
drop policy if exists "Sender can delete own DMs" on public.direct_messages;
create policy "Sender can delete own DMs"
  on public.direct_messages for delete using (auth.uid() = sender_id);
drop policy if exists "Receiver can mark seen" on public.direct_messages;
create policy "Receiver can mark seen"
  on public.direct_messages for update using (auth.uid() = receiver_id);

-- friend_locations
drop policy if exists "Users manage own location" on public.friend_locations;
create policy "Users manage own location"
  on public.friend_locations for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
drop policy if exists "Friends can see shared locations" on public.friend_locations;
create policy "Friends can see shared locations"
  on public.friend_locations for select using (
    auth.uid() = user_id or auth.uid() = any(sharing_with)
  );

-- stories
drop policy if exists "Author manages own stories" on public.stories;
create policy "Author manages own stories"
  on public.stories for all using (auth.uid() = author_id);
drop policy if exists "Friends can see stories" on public.stories;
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
drop policy if exists "Record own story view" on public.story_views;
create policy "Record own story view"
  on public.story_views for insert with check (auth.uid() = viewer_id);
drop policy if exists "Author and viewer can see views" on public.story_views;
create policy "Author and viewer can see views"
  on public.story_views for select using (
    auth.uid() = viewer_id or
    exists (select 1 from public.stories where id = story_id and author_id = auth.uid())
  );

-- admin_users: cualquier admin puede ver la lista completa (para el
-- panel de gestión), pero solo un admin puede otorgar o revocar el
-- rol a otra persona — nadie puede auto-otorgárselo.
drop policy if exists "Admins can see all admins" on public.admin_users;
create policy "Admins can see all admins"
  on public.admin_users for select using (public.is_admin(auth.uid()));
drop policy if exists "Admins can grant admin role" on public.admin_users;
create policy "Admins can grant admin role"
  on public.admin_users for insert with check (public.is_admin(auth.uid()));
drop policy if exists "Admins can revoke admin role" on public.admin_users;
create policy "Admins can revoke admin role"
  on public.admin_users for delete using (public.is_admin(auth.uid()));

-- reports (antes solo el propio reportante podía insert/select — sin
-- policy de admin, el panel /reports no podía mostrar nunca nada.
-- Auditoría, ronda 2 — el hallazgo más serio de toda la revisión.)
drop policy if exists "Users can submit reports" on public.reports;
create policy "Users can submit reports"
  on public.reports for insert with check (auth.uid() = reporter_id);
drop policy if exists "Users can see own reports" on public.reports;
create policy "Users can see own reports"
  on public.reports for select using (auth.uid() = reporter_id);
drop policy if exists "Admins can see all reports" on public.reports;
create policy "Admins can see all reports"
  on public.reports for select using (public.is_admin(auth.uid()));
drop policy if exists "Admins can update reports" on public.reports;
create policy "Admins can update reports"
  on public.reports for update using (public.is_admin(auth.uid()));

drop policy if exists "Users can report their own client errors" on public.module_health_events;
create policy "Users can report their own client errors"
  on public.module_health_events for insert
  with check (user_id is null or auth.uid() = user_id);
drop policy if exists "Admins can read health events" on public.module_health_events;
create policy "Admins can read health events"
  on public.module_health_events for select using (public.is_admin(auth.uid()));

-- user_status_history: solo lectura/escritura de admins (o service_role
-- desde el backend); ningún usuario ve su propio historial de moderación.
drop policy if exists "Admins can view user status history" on public.user_status_history;
create policy "Admins can view user status history"
  on public.user_status_history for select using (public.is_admin(auth.uid()));
drop policy if exists "Admins can insert user status history" on public.user_status_history;
create policy "Admins can insert user status history"
  on public.user_status_history for insert with check (public.is_admin(auth.uid()) or auth.role() = 'service_role');

-- modules: cualquier usuario puede LEER, incluso sin sesión — antes
-- exigía estar autenticado, lo que rompía por completo el gating de
-- 'login'/'register' (esas pantallas se ven ANTES de loguearse). No
-- es información sensible, así que abrir la lectura a anon es seguro.
drop policy if exists "Anyone authenticated can read modules" on public.modules;
drop policy if exists "Anyone can read modules" on public.modules;
create policy "Anyone can read modules"
  on public.modules for select using (true);
drop policy if exists "Admins can update modules" on public.modules;
create policy "Admins can update modules"
  on public.modules for update using (public.is_admin(auth.uid()));
drop policy if exists "Admins can insert modules" on public.modules;
create policy "Admins can insert modules"
  on public.modules for insert with check (public.is_admin(auth.uid()));

-- user_module_settings: cada quien lee/edita solo su propia fila.
drop policy if exists "Users manage own module settings" on public.user_module_settings;
create policy "Users manage own module settings"
  on public.user_module_settings for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
drop policy if exists "Admins can read all module settings" on public.user_module_settings;
create policy "Admins can read all module settings"
  on public.user_module_settings for select using (public.is_admin(auth.uid()));

-- ══════════════════════════════════════════════════════════════════
-- 6. REALTIME
-- ══════════════════════════════════════════════════════════════════

do $$ begin
  alter publication supabase_realtime add table public.pin_messages;
exception when others then null; end $$;
do $$ begin
  alter publication supabase_realtime add table public.pins;
exception when others then null; end $$;
do $$ begin
  alter publication supabase_realtime add table public.pin_members;
exception when others then null; end $$;
do $$ begin
  alter publication supabase_realtime add table public.friendships;
exception when others then null; end $$;
do $$ begin
  alter publication supabase_realtime add table public.pin_invites;
exception when others then null; end $$;
do $$ begin
  alter publication supabase_realtime add table public.direct_messages;
exception when others then null; end $$;
do $$ begin
  alter publication supabase_realtime add table public.friend_locations;
exception when others then null; end $$;
do $$ begin
  alter publication supabase_realtime add table public.stories;
exception when others then null; end $$;
-- Sin esto, un cambio del admin en /modules (activar/desactivar,
-- cambiar config) o la propia preferencia del usuario nunca le llegan
-- al cliente ya conectado — se quedaba con el estado de cuando cargó
-- la página hasta que la recargara a mano. Ver useModules() en la app.
do $$ begin
  alter publication supabase_realtime add table public.modules;
exception when others then null; end $$;
do $$ begin
  alter publication supabase_realtime add table public.user_module_settings;
exception when others then null; end $$;
-- Igual para el badge de reportes pendientes del sidebar admin
-- (usePendingReportsCount) — sin esto tampoco se actualiza solo.
do $$ begin
  alter publication supabase_realtime add table public.reports;
exception when others then null; end $$;
-- Para el panel de monitoreo de módulos (/monitoring) — sin esto, un
-- error que acaba de pasar no aparece ahí hasta recargar la página.
do $$ begin
  alter publication supabase_realtime add table public.module_health_events;
exception when others then null; end $$;

-- ══════════════════════════════════════════════════════════════════
-- 7. CRON JOBS
-- ══════════════════════════════════════════════════════════════════

do $$ begin perform cron.unschedule('expire-pins'); exception when others then null; end $$;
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

do $$ begin perform cron.unschedule('expire-ephemeral-content'); exception when others then null; end $$;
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

-- El seed de acá abajo usa `where not exists (...)` en vez de `on
-- conflict (name)` a propósito — el constraint único sobre `name` (y
-- la limpieza de cualquier duplicado histórico que lo bloquearía) se
-- agregan MÁS ADELANTE en este archivo, en la sección "8.5 LIMPIEZA
-- RETROACTIVA DE VENUES DUPLICADOS", porque esa limpieza necesita
-- reasignar referencias en `experiences`, `experience_groups`,
-- `ad_campaigns` y `subscriptions` — tablas que en este archivo se
-- crean bastante más abajo que esta sección. Ponerla acá mismo
-- rompía con "relation does not exist" contra una base recién creada
-- desde cero (fusionado, corregido, desde el antiguo
-- `20260728_00_dedupe_venues.sql` — el archivo original tenía este
-- mismo problema de orden, solo no se notaba corriéndolo contra una
-- base que ya tenía todo el resto del schema de antes).
insert into public.venues (name, category, lat, lng, address, neighborhood, discount_pct, partner_tier, active, hours, description)
select * from (values
  ('Pergamino Café',  'cafe',       6.2088, -75.5676, 'Av. El Poblado #40B-18', 'El Poblado', 10, 'premium', true, 'Lun–Dom 7am–9pm',  'El mejor café de especialidad en Medellín'),
  ('Café Velvet',     'cafe',       6.2476, -75.5803, 'Cra. 73 #44-55',         'Laureles',   15, 'premium', true, 'Lun–Dom 8am–8pm',  'Ambiente acogedor y excelente espresso'),
  ('Urbania Café',    'cafe',       6.2502, -75.5827, 'Cra. 76 #48-50',         'Laureles',   10, 'basic',   true, 'Lun–Sáb 8am–7pm',  'Coworking y café en el corazón de Laureles'),
  ('Huasi',           'restaurant', 6.2455, -75.5780, 'Cra. 70 #44B-22',        'Laureles',   12, 'basic',   true, 'Mar–Dom 12pm–10pm', 'Cocina latinoamericana contemporánea'),
  ('Bonuar',          'restaurant', 6.2091, -75.5673, 'Calle 10 #41-27',        'El Poblado', 10, 'basic',   true, 'Lun–Dom 12pm–11pm', 'Brunch y coctelería artesanal')
) as seed(name, category, lat, lng, address, neighborhood, discount_pct, partner_tier, active, hours, description)
where not exists (select 1 from public.venues v where v.name = seed.name);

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

-- Split de 'friends' (antes "Amigos y Chat", un solo módulo) en
-- 'friends' (solo amigos) + 'chats' (mensajería). El insert de arriba
-- ya crea 'chats' si no existía, pero como 'friends' YA existía en
-- entornos corridos antes de este cambio, `on conflict do nothing` no
-- toca su name/description — hay que renombrarlo a mano. Solo si
-- sigue con el texto original: si un admin ya lo editó desde /modules,
-- no lo pisamos.
update public.modules
set name = 'Amigos', description = 'Agregar amigos, solicitudes y lista de contactos'
where key = 'friends' and name = 'Amigos y Chat';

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
  ('dm-media', 'dm-media', false, 15728640, array['image/jpeg','image/png','image/webp','video/mp4','video/quicktime','audio/webm','audio/mp4','audio/mpeg'])
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Avatars are publicly readable" on storage.objects;
create policy "Avatars are publicly readable"
  on storage.objects for select using (bucket_id = 'avatars');
drop policy if exists "Story media is publicly readable" on storage.objects;
create policy "Story media is publicly readable"
  on storage.objects for select using (bucket_id = 'stories-media');

-- Retrofit para bases ya existentes: reemplaza la policy vieja (bucket
-- público, cualquiera podía leer) por una que exige ser el remitente o
-- el destinatario del mensaje.
drop policy if exists "DM media is publicly readable" on storage.objects;
drop policy if exists "Solo remitente o destinatario pueden leer dm-media" on storage.objects;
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

drop policy if exists "Users can upload own avatar" on storage.objects;
create policy "Users can upload own avatar"
  on storage.objects for insert
  with check (bucket_id = 'avatars' and name like 'avatars/' || auth.uid()::text || '.%');
drop policy if exists "Users can update own avatar" on storage.objects;
create policy "Users can update own avatar"
  on storage.objects for update
  using (bucket_id = 'avatars' and name like 'avatars/' || auth.uid()::text || '.%');
drop policy if exists "Users can upload own story media" on storage.objects;
create policy "Users can upload own story media"
  on storage.objects for insert
  with check (bucket_id = 'stories-media' and name like 'stories/' || auth.uid()::text || '/%');
drop policy if exists "Users can upload own dm media" on storage.objects;
create policy "Users can upload own dm media"
  on storage.objects for insert
  with check (bucket_id = 'dm-media' and name like 'dm/' || auth.uid()::text || '/%');

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('identity-verifications', 'identity-verifications', false, 8388608, array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Users can upload own verification selfie" on storage.objects;
create policy "Users can upload own verification selfie"
  on storage.objects for insert
  with check (bucket_id = 'identity-verifications' and name like 'verify/' || auth.uid()::text || '/%');
drop policy if exists "Users and admins can read verification selfies" on storage.objects;
create policy "Users and admins can read verification selfies"
  on storage.objects for select
  using (
    bucket_id = 'identity-verifications'
    and (name like 'verify/' || auth.uid()::text || '/%' or public.is_admin(auth.uid()))
  );

create table if not exists public.identity_verifications (
  id                    uuid primary key default uuid_generate_v4(),
  user_id               uuid references public.profiles(id) on delete cascade not null,
  method                text not null default 'manual' check (method in ('manual', 'third_party')),
  status                text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  selfie_path           text,
  reviewed_by           uuid references auth.users(id) on delete set null,
  reviewed_at           timestamptz,
  rejection_reason      text,
  provider              text,
  provider_reference_id text,
  provider_result       jsonb,
  submitted_at          timestamptz default now(),
  created_at            timestamptz default now()
);
create index if not exists identity_verifications_user on public.identity_verifications (user_id);
create index if not exists identity_verifications_status on public.identity_verifications (status);
create unique index if not exists identity_verifications_one_pending_per_user
  on public.identity_verifications (user_id) where (status = 'pending');

alter table public.identity_verifications enable row level security;

drop policy if exists "Users see their own verification requests" on public.identity_verifications;
create policy "Users see their own verification requests"
  on public.identity_verifications for select
  using (auth.uid() = user_id or public.is_admin(auth.uid()));
drop policy if exists "Users can submit their own manual verification" on public.identity_verifications;
create policy "Users can submit their own manual verification"
  on public.identity_verifications for insert
  with check (auth.uid() = user_id and method = 'manual' and status = 'pending');
drop policy if exists "Admins can review verification requests" on public.identity_verifications;
create policy "Admins can review verification requests"
  on public.identity_verifications for update using (public.is_admin(auth.uid()));
drop policy if exists "Admins can insert any verification request" on public.identity_verifications;
create policy "Admins can insert any verification request"
  on public.identity_verifications for insert with check (public.is_admin(auth.uid()));

-- Nota: el bucket `apk` (distribución del instalador Android) no se
-- toca acá a propósito — solo lo escribe el job de CI con la
-- service_role key, que bypasea RLS.

alter table public.profiles add column if not exists legal_hold boolean not null default false;
alter table public.profiles add column if not exists legal_hold_reason text;

create table if not exists public.legal_requests (
  id              uuid primary key default uuid_generate_v4(),
  target_user_id  uuid references public.profiles(id) on delete set null,
  request_type    text not null check (request_type in ('preservation', 'disclosure', 'emergency')),
  authority       text not null,
  reference_code  text,
  received_at     timestamptz not null default now(),
  responded_at    timestamptz,
  response_note   text,
  user_notified   boolean not null default false,
  handled_by      uuid references auth.users(id) on delete set null,
  created_at      timestamptz default now()
);
create index if not exists legal_requests_target on public.legal_requests (target_user_id);

alter table public.legal_requests enable row level security;

drop policy if exists "Only admins can read legal requests" on public.legal_requests;
create policy "Only admins can read legal requests"
  on public.legal_requests for select using (public.is_admin(auth.uid()));
drop policy if exists "Only admins can insert legal requests" on public.legal_requests;
create policy "Only admins can insert legal requests"
  on public.legal_requests for insert with check (public.is_admin(auth.uid()));
drop policy if exists "Only admins can update legal requests" on public.legal_requests;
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

drop policy if exists "Sender and contact can see a checkin" on public.safety_checkins;
create policy "Sender and contact can see a checkin"
  on public.safety_checkins for select
  using (auth.uid() = user_id or auth.uid() = contact_id or public.is_admin(auth.uid()));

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

create table if not exists public.mfa_recovery_attempts (
  id         uuid primary key default uuid_generate_v4(),
  user_id    uuid references public.profiles(id) on delete cascade not null,
  succeeded  boolean not null default false,
  created_at timestamptz default now()
);
create index if not exists mfa_recovery_attempts_user_date
  on public.mfa_recovery_attempts (user_id, created_at desc);

alter table public.mfa_recovery_attempts enable row level security;

create table if not exists public.mfa_backup_codes (
  id         uuid primary key default uuid_generate_v4(),
  user_id    uuid references public.profiles(id) on delete cascade not null,
  code_hash  text not null,
  used_at    timestamptz,
  created_at timestamptz default now()
);
create index if not exists mfa_backup_codes_user on public.mfa_backup_codes (user_id);

alter table public.mfa_backup_codes enable row level security;

drop policy if exists "Users can generate their own backup codes" on public.mfa_backup_codes;
create policy "Users can generate their own backup codes"
  on public.mfa_backup_codes for insert with check (auth.uid() = user_id);
drop policy if exists "Users can delete their own backup codes" on public.mfa_backup_codes;
create policy "Users can delete their own backup codes"
  on public.mfa_backup_codes for delete using (auth.uid() = user_id);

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
drop policy if exists "Users can submit support tickets" on public.support_tickets;
create policy "Users can submit support tickets"
  on public.support_tickets for insert with check (auth.uid() = user_id);
drop policy if exists "Users can see own support tickets" on public.support_tickets;
create policy "Users can see own support tickets"
  on public.support_tickets for select using (auth.uid() = user_id);

-- Los admins ven y actualizan todos los tickets
drop policy if exists "Admins can see all support tickets" on public.support_tickets;
create policy "Admins can see all support tickets"
  on public.support_tickets for select using (public.is_admin(auth.uid()));
drop policy if exists "Admins can update support tickets" on public.support_tickets;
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
  active         boolean not null default true,
  sort_order     integer not null default 0,
  created_at     timestamptz default now(),
  updated_at     timestamptz default now()
);

-- `commission_pct` se agregó después del setup inicial — en bases ya
-- existentes el `create table if not exists` de arriba no la crea.
alter table public.plans add column if not exists commission_pct numeric(5,2);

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
drop policy if exists "Anyone authenticated can read active plans" on public.plans;
create policy "Anyone authenticated can read active plans"
  on public.plans for select using (active = true or public.is_admin(auth.uid()));
drop policy if exists "Admins can insert plans" on public.plans;
create policy "Admins can insert plans"
  on public.plans for insert with check (public.is_admin(auth.uid()));
drop policy if exists "Admins can update plans" on public.plans;
create policy "Admins can update plans"
  on public.plans for update using (public.is_admin(auth.uid()));
drop policy if exists "Admins can delete plans" on public.plans;
create policy "Admins can delete plans"
  on public.plans for delete using (public.is_admin(auth.uid()));

-- subscriptions: cada quien ve solo la suya (usuario dueño, o admin);
-- solo los admins crean/editan (activación manual desde el panel).
drop policy if exists "Users can read own subscription" on public.subscriptions;
create policy "Users can read own subscription"
  on public.subscriptions for select using (auth.uid() = user_id or public.is_admin(auth.uid()));
drop policy if exists "Admins can insert subscriptions" on public.subscriptions;
create policy "Admins can insert subscriptions"
  on public.subscriptions for insert with check (public.is_admin(auth.uid()));
drop policy if exists "Admins can update subscriptions" on public.subscriptions;
create policy "Admins can update subscriptions"
  on public.subscriptions for update using (public.is_admin(auth.uid()));
drop policy if exists "Admins can delete subscriptions" on public.subscriptions;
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
  -- rector de MODELO_DE_NEGOCIO.md). Cobran por visibilidad/curación
  -- adicional, no por acceso a otras personas.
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
drop policy if exists "Anyone can read active releases" on public.app_releases;
create policy "Anyone can read active releases"
  on public.app_releases for select using (active = true or public.is_admin(auth.uid()));
drop policy if exists "Admins can insert releases" on public.app_releases;
create policy "Admins can insert releases"
  on public.app_releases for insert with check (public.is_admin(auth.uid()));
drop policy if exists "Admins can update releases" on public.app_releases;
create policy "Admins can update releases"
  on public.app_releases for update using (public.is_admin(auth.uid()));
drop policy if exists "Admins can delete releases" on public.app_releases;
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
drop policy if exists "Anyone can read active experiences" on public.experiences;
create policy "Anyone can read active experiences"
  on public.experiences for select using (active = true or public.is_admin(auth.uid()));
drop policy if exists "Admins can manage experiences" on public.experiences;
create policy "Admins can manage experiences"
  on public.experiences for insert with check (public.is_admin(auth.uid()));
drop policy if exists "Admins can update experiences" on public.experiences;
create policy "Admins can update experiences"
  on public.experiences for update using (public.is_admin(auth.uid()));
drop policy if exists "Admins can delete experiences" on public.experiences;
create policy "Admins can delete experiences"
  on public.experiences for delete using (public.is_admin(auth.uid()));

-- bookings: cada quien ve las suyas; admins ven y gestionan todas.
drop policy if exists "Users can read own bookings" on public.experience_bookings;
create policy "Users can read own bookings"
  on public.experience_bookings for select using (auth.uid() = user_id or public.is_admin(auth.uid()));
drop policy if exists "Users can create own bookings" on public.experience_bookings;
create policy "Users can create own bookings"
  on public.experience_bookings for insert with check (auth.uid() = user_id or public.is_admin(auth.uid()));
drop policy if exists "Admins can update bookings" on public.experience_bookings;
create policy "Admins can update bookings"
  on public.experience_bookings for update using (public.is_admin(auth.uid()));

-- Seed: un par de Experiences piloto para tener algo visible en la
-- vitrina/app y en el admin sin tener que crearlas a mano.

-- Limpieza única de duplicados históricos (fusionado desde el antiguo
-- `20260728_02_dedupe_experiences.sql`): antes de que el seed de abajo
-- pasara a `where not exists`, usaba `on conflict do nothing` sin que
-- `experiences` tuviera ningún índice único sobre (title, venue_id) —
-- cada re-corrida insertaba una fila duplicada nueva. Esto repara lo
-- que ya haya quedado duplicado en una base existente; en una base al
-- día no afecta ninguna fila.
with survivors as (
  select distinct on (title, venue_id) id, title, venue_id
  from public.experiences
  order by title, venue_id, created_at asc, id asc
),
dupes as (
  select e.id as dupe_id, s.id as survivor_id
  from public.experiences e
  join survivors s
    on s.title = e.title
   and s.venue_id is not distinct from e.venue_id
  where e.id <> s.id
)
update public.experience_bookings eb
set experience_id = d.survivor_id
from dupes d
where eb.experience_id = d.dupe_id;

with survivors as (
  select distinct on (title, venue_id) id, title, venue_id
  from public.experiences
  order by title, venue_id, created_at asc, id asc
)
delete from public.experiences e
using survivors s
where s.title = e.title
  and s.venue_id is not distinct from e.venue_id
  and e.id <> s.id;

-- Idempotente vía `where not exists (...)` — ver comentario igual en
-- setup.sql sobre por qué `on conflict do nothing` no servía acá
-- (`experiences` no tiene ningún índice único sobre title/venue_id).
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

create unique index if not exists group_memberships_active_unique
  on public.group_memberships (group_id, user_id) where status = 'active';

create index if not exists experience_groups_active on public.experience_groups (active);
create index if not exists group_memberships_group on public.group_memberships (group_id);
create index if not exists group_memberships_user  on public.group_memberships (user_id);

alter table public.experience_groups  enable row level security;
alter table public.group_memberships  enable row level security;

drop policy if exists "Anyone can read active groups" on public.experience_groups;
create policy "Anyone can read active groups"
  on public.experience_groups for select using (active = true or public.is_admin(auth.uid()));
drop policy if exists "Admins can manage groups" on public.experience_groups;
create policy "Admins can manage groups"
  on public.experience_groups for insert with check (public.is_admin(auth.uid()));
drop policy if exists "Admins can update groups" on public.experience_groups;
create policy "Admins can update groups"
  on public.experience_groups for update using (public.is_admin(auth.uid()));
drop policy if exists "Admins can delete groups" on public.experience_groups;
create policy "Admins can delete groups"
  on public.experience_groups for delete using (public.is_admin(auth.uid()));

drop policy if exists "Users can read own memberships" on public.group_memberships;
create policy "Users can read own memberships"
  on public.group_memberships for select using (auth.uid() = user_id or public.is_admin(auth.uid()));
drop policy if exists "Users can create own memberships" on public.group_memberships;
create policy "Users can create own memberships"
  on public.group_memberships for insert with check (auth.uid() = user_id or public.is_admin(auth.uid()));
drop policy if exists "Admins can update memberships" on public.group_memberships;
create policy "Admins can update memberships"
  on public.group_memberships for update using (public.is_admin(auth.uid()));

-- Limpieza única de duplicados históricos (fusionado desde el antiguo
-- `20260728_01_dedupe_experience_groups.sql`): misma causa raíz que la
-- limpieza de `experiences` de más arriba, pero acá en
-- `experience_groups`. Reasigna las membresías de los duplicados al
-- sobreviviente más viejo (salvo que eso violara
-- `group_memberships_active_unique`, en cuyo caso la membresía
-- duplicada se descarta porque el usuario ya está activo en el grupo
-- sobreviviente), y borra las filas duplicadas — el
-- `on delete cascade` de `group_memberships` limpia solo cualquier
-- membresía que haya quedado sin reasignar. Segura de correr más de
-- una vez.
with survivors as (
  select distinct on (title, venue_id) id, title, venue_id
  from public.experience_groups
  order by title, venue_id, created_at asc, id asc
),
dupes as (
  select eg.id as dupe_id, s.id as survivor_id
  from public.experience_groups eg
  join survivors s
    on s.title = eg.title
   and s.venue_id is not distinct from eg.venue_id
  where eg.id <> s.id
)
update public.group_memberships gm
set group_id = d.survivor_id
from dupes d
where gm.group_id = d.dupe_id
  and not exists (
    select 1 from public.group_memberships gm2
    where gm2.group_id = d.survivor_id
      and gm2.user_id = gm.user_id
      and gm2.status = 'active'
  );

with survivors as (
  select distinct on (title, venue_id) id, title, venue_id
  from public.experience_groups
  order by title, venue_id, created_at asc, id asc
)
delete from public.experience_groups eg
using survivors s
where s.title = eg.title
  and s.venue_id is not distinct from eg.venue_id
  and eg.id <> s.id;

-- Seed: un par de grupos piloto.
-- Idempotente vía `where not exists (...)` — ver comentario igual en
-- setup.sql sobre por qué `on conflict do nothing` no servía acá.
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

drop policy if exists "Anyone can read active cities" on public.cities;
create policy "Anyone can read active cities"
  on public.cities for select using (active = true or public.is_admin(auth.uid()));
drop policy if exists "Admins can manage cities" on public.cities;
create policy "Admins can manage cities"
  on public.cities for insert with check (public.is_admin(auth.uid()));
drop policy if exists "Admins can update cities" on public.cities;
create policy "Admins can update cities"
  on public.cities for update using (public.is_admin(auth.uid()));
drop policy if exists "Admins can delete cities" on public.cities;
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
drop policy if exists "Anyone can read legal policies" on public.legal_policies;
create policy "Anyone can read legal policies"
  on public.legal_policies for select using (true);
drop policy if exists "Admins can insert legal policies" on public.legal_policies;
create policy "Admins can insert legal policies"
  on public.legal_policies for insert with check (public.is_admin(auth.uid()));
drop policy if exists "Admins can update legal policies" on public.legal_policies;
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
drop policy if exists "Anyone can read site settings" on public.site_settings;
create policy "Anyone can read site settings"
  on public.site_settings for select using (true);
drop policy if exists "Admins can insert site settings" on public.site_settings;
create policy "Admins can insert site settings"
  on public.site_settings for insert with check (public.is_admin(auth.uid()));
drop policy if exists "Admins can update site settings" on public.site_settings;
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

drop policy if exists "Branding assets are publicly readable" on storage.objects;
create policy "Branding assets are publicly readable"
  on storage.objects for select using (bucket_id = 'branding');

drop policy if exists "Admins can upload branding assets" on storage.objects;
create policy "Admins can upload branding assets"
  on storage.objects for insert
  with check (bucket_id = 'branding' and public.is_admin(auth.uid()));

drop policy if exists "Admins can replace branding assets" on storage.objects;
create policy "Admins can replace branding assets"
  on storage.objects for update
  using (bucket_id = 'branding' and public.is_admin(auth.uid()));

drop policy if exists "Admins can delete branding assets" on storage.objects;
create policy "Admins can delete branding assets"
  on storage.objects for delete
  using (bucket_id = 'branding' and public.is_admin(auth.uid()));

-- ══════════════════════════════════════════════════════════════════
-- 17. CATEGORÍAS DINÁMICAS — editables desde /categories en el admin
-- ══════════════════════════════════════════════════════════════════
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

drop policy if exists "Anyone can read active categories" on public.categories;
create policy "Anyone can read active categories"
  on public.categories for select using (active = true or public.is_admin(auth.uid()));
drop policy if exists "Admins can insert categories" on public.categories;
create policy "Admins can insert categories"
  on public.categories for insert with check (public.is_admin(auth.uid()));
drop policy if exists "Admins can update categories" on public.categories;
create policy "Admins can update categories"
  on public.categories for update using (public.is_admin(auth.uid()));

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

drop policy if exists "Anyone can read approved communities" on public.communities;
create policy "Anyone can read approved communities"
  on public.communities for select
  using (status = 'approved' or creator_id = auth.uid() or public.is_admin(auth.uid()));

drop policy if exists "Users can propose communities" on public.communities;
create policy "Users can propose communities"
  on public.communities for insert
  with check (creator_id = auth.uid() and status = 'pending');

drop policy if exists "Creator can edit own pending community" on public.communities;
create policy "Creator can edit own pending community"
  on public.communities for update
  using (
    public.is_admin(auth.uid())
    or (creator_id = auth.uid() and status = 'pending')
  );

drop policy if exists "Admins can delete communities" on public.communities;
create policy "Admins can delete communities"
  on public.communities for delete using (public.is_admin(auth.uid()));

drop policy if exists "Anyone can read members of visible communities" on public.community_members;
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

drop policy if exists "Users can join approved communities" on public.community_members;
create policy "Users can join approved communities"
  on public.community_members for insert
  with check (
    public.is_admin(auth.uid())
    or (
      user_id = auth.uid()
      and exists (select 1 from public.communities c where c.id = community_id and c.status = 'approved')
    )
  );

drop policy if exists "Users can leave, admins can remove anyone" on public.community_members;
create policy "Users can leave, admins can remove anyone"
  on public.community_members for delete
  using (
    public.is_admin(auth.uid())
    or user_id = auth.uid()
  );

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
drop policy if exists "Anyone can read icon variants" on public.app_icon_variants;
create policy "Anyone can read icon variants"
  on public.app_icon_variants for select using (true);

drop policy if exists "Admins can insert icon variants" on public.app_icon_variants;
create policy "Admins can insert icon variants"
  on public.app_icon_variants for insert with check (public.is_admin(auth.uid()));

drop policy if exists "Admins can update icon variants" on public.app_icon_variants;
create policy "Admins can update icon variants"
  on public.app_icon_variants for update using (public.is_admin(auth.uid()));

drop policy if exists "Admins can delete icon variants" on public.app_icon_variants;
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

drop policy if exists "App icon art is publicly readable" on storage.objects;
create policy "App icon art is publicly readable"
  on storage.objects for select using (bucket_id = 'app-icons');

drop policy if exists "Admins can upload app icon art" on storage.objects;
create policy "Admins can upload app icon art"
  on storage.objects for insert
  with check (bucket_id = 'app-icons' and public.is_admin(auth.uid()));

drop policy if exists "Admins can replace app icon art" on storage.objects;
create policy "Admins can replace app icon art"
  on storage.objects for update
  using (bucket_id = 'app-icons' and public.is_admin(auth.uid()));

drop policy if exists "Admins can delete app icon art" on storage.objects;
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

drop policy if exists "Ad campaign images are publicly readable" on storage.objects;
create policy "Ad campaign images are publicly readable"
  on storage.objects for select using (bucket_id = 'ad-campaigns');

drop policy if exists "Admins can upload ad campaign images" on storage.objects;
create policy "Admins can upload ad campaign images"
  on storage.objects for insert
  with check (bucket_id = 'ad-campaigns' and public.is_admin(auth.uid()));

drop policy if exists "Admins can replace ad campaign images" on storage.objects;
create policy "Admins can replace ad campaign images"
  on storage.objects for update
  using (bucket_id = 'ad-campaigns' and public.is_admin(auth.uid()));

drop policy if exists "Admins can delete ad campaign images" on storage.objects;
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

drop policy if exists "Users manage own push tokens" on public.push_tokens;
create policy "Users manage own push tokens"
  on public.push_tokens for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

alter table public.notifications enable row level security;
alter table public.notification_reads enable row level security;

drop policy if exists "Users can read their own notifications" on public.notifications;
create policy "Users can read their own notifications"
  on public.notifications for select
  using (target_type = 'all' or target_user_id = auth.uid());

drop policy if exists "Admins can insert notifications" on public.notifications;
create policy "Admins can insert notifications"
  on public.notifications for insert with check (public.is_admin(auth.uid()));

drop policy if exists "Admins can delete notifications" on public.notifications;
create policy "Admins can delete notifications"
  on public.notifications for delete using (public.is_admin(auth.uid()));

drop policy if exists "Users manage their own read state" on public.notification_reads;
create policy "Users manage their own read state"
  on public.notification_reads for select using (user_id = auth.uid());

drop policy if exists "Users can mark their own notifications read" on public.notification_reads;
create policy "Users can mark their own notifications read"
  on public.notification_reads for insert with check (user_id = auth.uid());

drop policy if exists "Users can unmark their own read state" on public.notification_reads;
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

-- Notificaciones automáticas: DM nuevo, invitación nueva, solicitud de
-- amistad nueva — ver la nota completa en setup.sql. Antes nada
-- disparaba una notificación salvo que un admin la mandara a mano.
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

drop policy if exists "Notification images are publicly readable" on storage.objects;
create policy "Notification images are publicly readable"
  on storage.objects for select using (bucket_id = 'notification-images');

drop policy if exists "Admins can upload notification images" on storage.objects;
create policy "Admins can upload notification images"
  on storage.objects for insert
  with check (bucket_id = 'notification-images' and public.is_admin(auth.uid()));

drop policy if exists "Admins can delete notification images" on storage.objects;
create policy "Admins can delete notification images"
  on storage.objects for delete
  using (bucket_id = 'notification-images' and public.is_admin(auth.uid()));

-- ══════════════════════════════════════════════════════════════════
-- PUBLICIDAD (aliados verificados) + PLAN VIP
-- ══════════════════════════════════════════════════════════════════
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

drop policy if exists "Anyone can read active campaigns in window" on public.ad_campaigns;
create policy "Anyone can read active campaigns in window"
  on public.ad_campaigns for select
  using (
    (active = true and now() between starts_at and ends_at)
    or public.is_admin(auth.uid())
    or public.is_venue_member(venue_id, auth.uid())
  );
drop policy if exists "Admins can insert campaigns" on public.ad_campaigns;
create policy "Admins can insert campaigns"
  on public.ad_campaigns for insert with check (public.is_admin(auth.uid()));
drop policy if exists "Admins can update campaigns" on public.ad_campaigns;
create policy "Admins can update campaigns"
  on public.ad_campaigns for update using (public.is_admin(auth.uid()));
drop policy if exists "Admins can delete campaigns" on public.ad_campaigns;
create policy "Admins can delete campaigns"
  on public.ad_campaigns for delete using (public.is_admin(auth.uid()));
drop policy if exists "Venue owners can manage campaigns if subscribed" on public.ad_campaigns;
create policy "Venue owners can manage campaigns if subscribed"
  on public.ad_campaigns for insert with check (
    public.is_venue_owner(venue_id, auth.uid())
    and exists (
      select 1 from public.subscriptions s
      where s.venue_id = ad_campaigns.venue_id and s.subscriber_type = 'venue'
        and s.status in ('active','trialing')
    )
  );
drop policy if exists "Venue owners can update their own campaigns" on public.ad_campaigns;
create policy "Venue owners can update their own campaigns"
  on public.ad_campaigns for update using (public.is_venue_owner(venue_id, auth.uid()));
drop policy if exists "Venue owners can delete their own campaigns" on public.ad_campaigns;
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
-- Ver la nota completa en setup.sql. Resumen: agentes verificados o
-- admin publican inmuebles (venta/arriendo); se muestran como pines
-- en el mapa y en un listado aparte; gratis por ahora.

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

drop policy if exists "Los inmuebles activos son visibles para todos" on public.properties;
create policy "Los inmuebles activos son visibles para todos"
  on public.properties for select
  using (status = 'active' or owner_id = auth.uid() or public.is_admin(auth.uid()));

drop policy if exists "Solo agentes o admin pueden publicar inmuebles" on public.properties;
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

drop policy if exists "El dueño o un admin puede editar el inmueble" on public.properties;
create policy "El dueño o un admin puede editar el inmueble"
  on public.properties for update
  using (owner_id = auth.uid() or public.is_admin(auth.uid()));

drop policy if exists "El dueño o un admin puede borrar el inmueble" on public.properties;
create policy "El dueño o un admin puede borrar el inmueble"
  on public.properties for delete
  using (owner_id = auth.uid() or public.is_admin(auth.uid()));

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

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('properties', 'properties', true, 10485760, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Las fotos de inmuebles son públicas" on storage.objects;
create policy "Las fotos de inmuebles son públicas"
  on storage.objects for select using (bucket_id = 'properties');

drop policy if exists "Agentes o admin pueden subir fotos de inmuebles" on storage.objects;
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

drop policy if exists "El dueño o admin puede reemplazar sus fotos de inmuebles" on storage.objects;
create policy "El dueño o admin puede reemplazar sus fotos de inmuebles"
  on storage.objects for update
  using (
    bucket_id = 'properties'
    and (name like 'properties/' || auth.uid()::text || '/%' or public.is_admin(auth.uid()))
  );

drop policy if exists "El dueño o admin puede borrar sus fotos de inmuebles" on storage.objects;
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

-- ══════════════════════════════════════════════════════════════════
-- CONSENTIMIENTO DE RESPONSABILIDAD
-- ══════════════════════════════════════════════════════════════════
create table if not exists public.plan_liability_acceptances (
  id             uuid primary key default uuid_generate_v4(),
  user_id        uuid references public.profiles(id) on delete cascade not null,
  pin_id         uuid references public.pins(id) on delete cascade not null,
  action         text not null check (action in ('create_pin', 'join_pin')),
  legal_version  text not null,
  accepted_at    timestamptz not null default now(),
  unique (user_id, pin_id, action)
);

-- Retrofit para bases ya existentes: pin_id pasa a DEFERRABLE
-- INITIALLY DEFERRED. create_pin_with_consent() (más abajo) inserta
-- esta fila antes de que el pin exista, dentro de la misma
-- transacción — la FK solo se valida al COMMIT. Ver
-- 20260723_fix_liability_consent_pin_create.sql.
alter table public.plan_liability_acceptances
  drop constraint if exists plan_liability_acceptances_pin_id_fkey;
alter table public.plan_liability_acceptances
  add constraint plan_liability_acceptances_pin_id_fkey
  foreign key (pin_id) references public.pins(id) on delete cascade
  deferrable initially deferred;

create index if not exists plan_liability_acceptances_pin on public.plan_liability_acceptances (pin_id);
create index if not exists plan_liability_acceptances_user on public.plan_liability_acceptances (user_id);

alter table public.plan_liability_acceptances enable row level security;

drop policy if exists "Users can record their own acceptance" on public.plan_liability_acceptances;
create policy "Users can record their own acceptance"
  on public.plan_liability_acceptances for insert
  with check (user_id = auth.uid());
drop policy if exists "Users can read their own acceptances" on public.plan_liability_acceptances;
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

  -- Ver la nota completa en setup.sql (esta función es security
  -- definer, sus inserts no pasan por las policies normales).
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
-- 8.5 LIMPIEZA RETROACTIVA DE VENUES DUPLICADOS
-- ══════════════════════════════════════════════════════════════════
-- Va acá, al final del archivo — a propósito, no junto al seed de la
-- sección 8 de más arriba. Fusionado (y corregido) desde el antiguo
-- `20260728_00_dedupe_venues.sql`: antes de que `venues.name` tuviera
-- `unique`, cada re-corrida de este archivo sin un constraint con el
-- que `on conflict` pudiera engancharse insertaba un venue duplicado
-- nuevo — y como `experiences`/`experience_groups` referencian su
-- venue por nombre, cada duplicado se propagaba también a esos seeds.
-- Esta sección limpia cualquier duplicado que haya quedado de esas
-- re-corridas viejas y agrega el constraint único de forma
-- retroactiva. Necesita que `pins`, `experiences`, `experience_groups`,
-- `ad_campaigns` y `subscriptions` ya existan — por eso no puede ir en
-- la sección 8 original (esas tablas se crean más abajo en el
-- archivo) y sí acá, después de que todas ya están creadas. Segura de
-- correr las veces que haga falta: si no hay duplicados ni falta el
-- constraint, ningún statement de acá abajo afecta ninguna fila.

-- (a.1) FKs simples — sin ninguna constraint única que pueda chocar al
--       reasignar, así que se hace de una.
with survivors as (
  select distinct on (name) id, name
  from public.venues
  order by name, created_at asc, id asc
),
dupes as (
  select v.id as dupe_id, s.id as survivor_id
  from public.venues v
  join survivors s on s.name = v.name
  where v.id <> s.id
)
update public.pins p
set venue_id = d.survivor_id
from dupes d
where p.venue_id = d.dupe_id;

with survivors as (
  select distinct on (name) id, name
  from public.venues
  order by name, created_at asc, id asc
),
dupes as (
  select v.id as dupe_id, s.id as survivor_id
  from public.venues v
  join survivors s on s.name = v.name
  where v.id <> s.id
)
update public.experiences e
set venue_id = d.survivor_id
from dupes d
where e.venue_id = d.dupe_id;

with survivors as (
  select distinct on (name) id, name
  from public.venues
  order by name, created_at asc, id asc
),
dupes as (
  select v.id as dupe_id, s.id as survivor_id
  from public.venues v
  join survivors s on s.name = v.name
  where v.id <> s.id
)
update public.experience_groups eg
set venue_id = d.survivor_id
from dupes d
where eg.venue_id = d.dupe_id;

with survivors as (
  select distinct on (name) id, name
  from public.venues
  order by name, created_at asc, id asc
),
dupes as (
  select v.id as dupe_id, s.id as survivor_id
  from public.venues v
  join survivors s on s.name = v.name
  where v.id <> s.id
)
update public.ad_campaigns ac
set venue_id = d.survivor_id
from dupes d
where ac.venue_id = d.dupe_id;

-- (a.2) subscriptions — tiene `subscriptions_active_venue_unique` (un
--       venue no puede tener dos suscripciones activas/trialing/
--       past_due a la vez). Si el sobreviviente YA tiene una
--       suscripción en ese estado y el duplicado también, reasignar
--       rompería esa constraint — en ese caso se deja la suscripción
--       del duplicado tal cual está (no se pierde, solo sigue
--       apuntando al venue duplicado, que por eso mismo no se va a
--       borrar en el paso (a.3)). Es el único caso donde esta
--       limpieza no deja todo 100% resuelto sola — si pasa, queda un
--       venue "huérfano" con nombre repetido para revisar a mano (ver
--       query de verificación al final de esta sección).
with survivors as (
  select distinct on (name) id, name
  from public.venues
  order by name, created_at asc, id asc
),
dupes as (
  select v.id as dupe_id, s.id as survivor_id
  from public.venues v
  join survivors s on s.name = v.name
  where v.id <> s.id
)
update public.subscriptions s
set venue_id = d.survivor_id
from dupes d
where s.venue_id = d.dupe_id
  and not (
    s.status in ('active', 'trialing', 'past_due')
    and exists (
      select 1 from public.subscriptions s2
      where s2.venue_id = d.survivor_id
        and s2.status in ('active', 'trialing', 'past_due')
    )
  );

-- (a.3) Borrar venues duplicados — solo los que ya quedaron sin NADA
--       apuntándoles. Si algo no se pudo reasignar (el caso de
--       subscriptions de arriba), ese venue puntual se deja intacto
--       en vez de arriesgar perder historial de facturación.
with survivors as (
  select distinct on (name) id, name
  from public.venues
  order by name, created_at asc, id asc
)
delete from public.venues v
using survivors s
where s.name = v.name
  and v.id <> s.id
  and not exists (select 1 from public.pins p where p.venue_id = v.id)
  and not exists (select 1 from public.subscriptions sub where sub.venue_id = v.id)
  and not exists (select 1 from public.experiences e where e.venue_id = v.id)
  and not exists (select 1 from public.experience_groups eg where eg.venue_id = v.id)
  and not exists (select 1 from public.ad_campaigns ac where ac.venue_id = v.id);

-- (b) Constraint único retroactivo — ahora que (a.3) garantiza que no
--     quedan nombres duplicados que lo bloqueen (salvo el caso raro de
--     (a.2), que de existir hace fallar este ALTER a propósito — mejor
--     que fallar acá y avisar, a que la deuda técnica original vuelva
--     a colarse sin que nadie se entere).
alter table public.venues drop constraint if exists venues_name_unique;
alter table public.venues add constraint venues_name_unique unique (name);

-- Verificación manual opcional: si esta query devuelve filas después de
-- correr esta sección, es el caso raro de (a.2) — dos venues con el
-- mismo nombre que quedaron con suscripciones activas en paralelo.
-- Revisar a mano cuál merece quedar activa antes de fusionarlos.
--
-- select name, count(*) from public.venues group by name having count(*) > 1;

-- ══════════════════════════════════════════════════════════════════
-- MFA REAL: exigir AAL2 en RLS cuando hay 2FA activo (ver la nota
-- completa en setup.sql). Va al final a propósito — recién ahora
-- existen TODAS las tablas de public, incluidas las de bases ya
-- existentes que corren este archivo en vez de setup.sql.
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

-- ✅ Setup v4 completo (categorías dinámicas + comunidades + ícono dinámico + notificaciones). Verifica con diagnostico.sql
