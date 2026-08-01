-- ══════════════════════════════════════════════════════════════════
-- 16. APP ICON VARIANTS — ícono dinámico del launcher (Android)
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

-- Seed: las dos variantes que ya vienen empaquetadas en el APK actual
-- (ver android/app/src/main/AndroidManifest.xml). "evento" es una
-- demo de la infraestructura (mismo logo, fondo amarillo de acento) —
-- reemplázala subiendo arte real desde /app-icon cuando quieras.
insert into public.app_icon_variants (key, name, description, background_color, bundled, status, active, sort_order)
values
  ('default', 'Outloop clásico', 'Ícono de marca por defecto', '#FFFFFF', true, 'bundled', true, 0),
  ('evento',  'Edición evento (demo)', 'Mismo logo con fondo de acento — ejemplo de variante ya empaquetada', '#FFD23F', true, 'bundled', false, 1)
on conflict (key) do nothing;


-- ✅ Migración de ícono dinámico aplicada. Si vas a correr esto sobre
-- una base que YA tiene setup.sql corrido completo, esto es todo lo
-- que necesitas (es idempotente, usa 'if not exists'/'on conflict').
