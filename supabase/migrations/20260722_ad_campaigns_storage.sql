-- La tabla `ad_campaigns` (setup.sql) ya existía con su columna
-- `image_url`, pero nunca se creó un bucket para alojar esas imágenes
-- subidas desde el panel admin — hasta ahora `image_url` solo se podía
-- llenar pegando una URL ya alojada en otro lado. Este bucket permite
-- además subir el archivo directamente (mismo patrón que `app-icons`).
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
