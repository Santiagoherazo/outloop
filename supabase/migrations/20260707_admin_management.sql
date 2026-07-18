-- ══════════════════════════════════════════════════════════════════
-- Gestión de administradores desde el panel admin
-- Ejecutar en Supabase SQL Editor sobre la base de datos EXISTENTE.
-- No borra datos, es seguro correrlo en producción.
-- ══════════════════════════════════════════════════════════════════
--
-- Antes: admin_users solo tenía una policy de SELECT que dejaba a cada
-- quien ver si ELLOS MISMOS eran admin (auth.uid() = user_id) — no
-- servía para listar todos los admins, y no existía ninguna policy de
-- INSERT/DELETE, así que otorgar o revocar el rol solo era posible
-- desde el SQL Editor (como superuser), nunca desde la app.
--
-- Ahora: cualquier admin puede ver la lista completa y otorgar/revocar
-- el rol a otros — pero nadie puede auto-otorgárselo (requiere ya ser
-- admin para poder insertar), y no se puede eliminar al último admin
-- (evita dejar el panel inaccesible para siempre).

alter table public.admin_users add column if not exists granted_by uuid references auth.users(id) on delete set null;

create or replace function public.protect_last_admin()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if (select count(*) from public.admin_users) <= 1 then
    raise exception 'No puedes eliminar al último administrador de la plataforma';
  end if;
  return old;
end;
$$;

drop trigger if exists protect_last_admin_trigger on public.admin_users;
create trigger protect_last_admin_trigger
  before delete on public.admin_users
  for each row execute procedure public.protect_last_admin();

drop policy if exists "Admins can see admin table" on public.admin_users;
drop policy if exists "Admins can see all admins" on public.admin_users;
create policy "Admins can see all admins"
  on public.admin_users for select using (public.is_admin(auth.uid()));

drop policy if exists "Admins can grant admin role" on public.admin_users;
create policy "Admins can grant admin role"
  on public.admin_users for insert with check (public.is_admin(auth.uid()));

drop policy if exists "Admins can revoke admin role" on public.admin_users;
create policy "Admins can revoke admin role"
  on public.admin_users for delete using (public.is_admin(auth.uid()));

-- ─── Si esta es la primera vez que activas esto y AÚN NO tienes ────
-- ─── ningún admin, descomenta y corre esto una sola vez (reemplaza ─
-- ─── el email por el tuyo):                                        ─
--
-- insert into public.admin_users (user_id)
-- select id from auth.users where email = 'tu-email@ejemplo.com'
-- on conflict do nothing;
