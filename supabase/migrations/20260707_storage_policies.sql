-- ══════════════════════════════════════════════════════════════════
-- Storage: límites de tamaño/tipo por bucket + RLS en storage.objects
-- Ejecutar en Supabase SQL Editor. Seguro de correr en producción:
-- crea los buckets si no existen, o actualiza su configuración si ya
-- existen (on conflict do update) — no borra ningún archivo.
-- ══════════════════════════════════════════════════════════════════
--
-- Contexto (ver SECURITY_AUDIT.md): las policies de Storage nunca
-- habían quedado versionadas en el repo, y las subidas desde el
-- cliente (avatars, stories-media, dm-media) no validaban tipo ni
-- tamaño de archivo antes de subir. El código de la app ya se
-- corrigió para validar en el cliente (rápido, buena UX), pero la
-- validación real e infranqueable vive acá: en el propio bucket de
-- Storage (allowed_mime_types / file_size_limit) y en estas policies
-- de RLS, que exigen que cada quien solo pueda escribir dentro de su
-- propia carpeta (path prefijado con su auth.uid()).

-- ─── Buckets: crear si no existen, o actualizar límites si ya existen ───
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('avatars', 'avatars', true, 5242880, array['image/jpeg','image/png','image/webp']),
  ('stories-media', 'stories-media', true, 31457280, array['image/jpeg','image/png','image/webp','video/mp4','video/quicktime']),
  ('dm-media', 'dm-media', true, 15728640, array['image/jpeg','image/png','image/webp','video/mp4','video/quicktime','audio/webm','audio/mp4','audio/mpeg'])
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- ─── RLS en storage.objects ─────────────────────────────────────────
-- Lectura pública en los 3 (los avatares/fotos/videos se muestran vía
-- URL pública directa en toda la app — ver nota al final sobre
-- dm-media, que idealmente debería restringirse a los 2 participantes
-- de la conversación en vez de ser público).

drop policy if exists "Avatars are publicly readable" on storage.objects;
create policy "Avatars are publicly readable"
  on storage.objects for select using (bucket_id = 'avatars');

drop policy if exists "Story media is publicly readable" on storage.objects;
create policy "Story media is publicly readable"
  on storage.objects for select using (bucket_id = 'stories-media');

drop policy if exists "DM media is publicly readable" on storage.objects;
create policy "DM media is publicly readable"
  on storage.objects for select using (bucket_id = 'dm-media');

-- Escritura: cada quien solo puede subir dentro de su propia carpeta.
-- avatars/{userId}.{ext}  ·  stories/{userId}/...  ·  dm/{userId}/...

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

-- Nota: el bucket `apk` (distribución del instalador Android, ver
-- ci.yml) no se toca acá a propósito — solo lo escribe el job de CI
-- con la service_role key, que bypasea RLS. No agregar una policy de
-- insert para `authenticated` ahí; sin ella, por defecto RLS ya
-- bloquea que cualquier usuario normal suba algo a ese bucket.

-- ══════════════════════════════════════════════════════════════════
-- ⚠️  Pendiente de decisión (no es un bug, es una elección de producto)
-- ══════════════════════════════════════════════════════════════════
-- dm-media es público: cualquiera con la URL puede ver una foto/video
-- de un chat directo, aunque no sea uno de los 2 participantes. Esto
-- es consistente con cómo ya funcionaba antes de esta migración (nada
-- empeoró), pero si se quiere que sea privado de verdad, la solución
-- es: (1) crear el bucket como `public = false`, y (2) generar signed
-- URLs bajo demanda (supabase.storage.from('dm-media').createSignedUrl())
-- en vez de usar getPublicUrl() en el código de la app. Es un cambio
-- más grande (afecta cómo se renderizan los mensajes con media), por
-- eso no lo apliqué sin confirmar contigo primero.
