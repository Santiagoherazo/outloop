-- ══════════════════════════════════════════════════════════════════
-- Sistema de módulos activables/configurables
-- Ejecutar en Supabase SQL Editor sobre la base de datos EXISTENTE.
-- No borra datos, es seguro correrlo en producción.
-- ══════════════════════════════════════════════════════════════════

create table if not exists public.modules (
  key                text primary key,
  name               text not null,
  description        text,
  enabled            boolean not null default true,
  user_configurable  boolean not null default false,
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

alter table public.modules              enable row level security;
alter table public.user_module_settings enable row level security;

create or replace function public.is_module_enabled_for(p_user_id uuid, p_key text)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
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
$$;

drop policy if exists "Anyone authenticated can read modules" on public.modules;
create policy "Anyone authenticated can read modules"
  on public.modules for select using (auth.role() = 'authenticated' or auth.role() = 'service_role');

drop policy if exists "Admins can update modules" on public.modules;
create policy "Admins can update modules"
  on public.modules for update using (public.is_admin(auth.uid()));

drop policy if exists "Admins can insert modules" on public.modules;
create policy "Admins can insert modules"
  on public.modules for insert with check (public.is_admin(auth.uid()));

drop policy if exists "Users manage own module settings" on public.user_module_settings;
create policy "Users manage own module settings"
  on public.user_module_settings for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Admins can read all module settings" on public.user_module_settings;
create policy "Admins can read all module settings"
  on public.user_module_settings for select using (public.is_admin(auth.uid()));

-- Seed: los que ya existen y funcionan hoy quedan `enabled = true`.
-- Los inspirados en el diseño nuevo (Live, Rooms, Feed, Gamificación)
-- quedan `enabled = false` hasta que se construyan.
insert into public.modules (key, name, description, enabled, user_configurable, config) values
  ('map',            'Mapa',                'Mapa principal con pines/eventos geolocalizados',        true,  false, '{}'),
  ('friends',        'Amigos y Chat',        'Lista de amigos, solicitudes, chat directo y grupal',    true,  false, '{}'),
  ('stories',        'Stories',              'Historias efímeras de 24h en el perfil',                 true,  true,  '{"expire_hours": 24}'),
  ('location_share',  'Compartir ubicación', 'Compartir ubicación en vivo con amigos',                 true,  true,  '{}'),
  ('icebreaker_ai',   'Icebreaker con IA',   'Genera un mensaje de icebreaker con Gemini en el chat grupal de un pin', true, false, '{"cooldown_seconds": 300}'),
  ('live',            'Live Streaming',      'Transmisión en vivo con reacciones y espectadores',      false, false, '{}'),
  ('rooms',           'Rooms (voz/video)',   'Llamadas grupales de voz/video estilo Clubhouse',        false, false, '{"max_participants": 20}'),
  ('feed',            'Feed / Reels',        'Feed de posts estilo Instagram (Friends / Discovery)',   false, false, '{}'),
  ('gamification',    'Gamificación / Puntos', 'Sistema de puntos, "Voices" y ranking ("Your cred")',  false, true,  '{}')
on conflict (key) do nothing;
