-- ══════════════════════════════════════════════════════════════════
-- FIX DE SEGURIDAD — Privilege escalation en public.profiles
-- Ejecutar en Supabase SQL Editor sobre la base de datos EXISTENTE.
-- No borra datos, es seguro correrlo en producción.
-- ══════════════════════════════════════════════════════════════════
--
-- Problema: la policy "Users can update own profile" permite a
-- cualquier usuario autenticado actualizar CUALQUIER columna de su
-- propia fila en profiles, incluyendo verified, pro_until, banned,
-- ban_reason y banned_at. Como el panel admin usa la ANON key (no la
-- service role), la única barrera real era la UI del admin — nada
-- impedía llamar directamente a supabase.from('profiles').update(...)
-- desde la consola del navegador para auto-verificarse, auto-otorgarse
-- Pro indefinido o auto-desbanearse.
--
-- Además, de paso corrige un bug funcional: como no existía ninguna
-- policy que permitiera a un admin actualizar la fila de OTRO usuario,
-- los botones de Ban / Grant Pro / Verify en el panel admin no hacían
-- nada (0 filas afectadas, sin error visible) al intentar modificar
-- el perfil de alguien más.
--
-- Fix: (1) se agrega la policy que faltaba para que admins puedan
-- actualizar perfiles ajenos, y (2) un trigger BEFORE UPDATE revierte
-- las columnas sensibles a su valor anterior salvo que la operación
-- venga de service_role o de un usuario presente en admin_users.

drop policy if exists "Admins can update any profile" on public.profiles;
create policy "Admins can update any profile"
  on public.profiles for update using (public.is_admin(auth.uid()));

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

  new.verified   := old.verified;
  new.pro_until  := old.pro_until;
  new.banned     := old.banned;
  new.ban_reason := old.ban_reason;
  new.banned_at  := old.banned_at;

  return new;
end;
$$;

drop trigger if exists protect_profile_admin_columns_trigger on public.profiles;
create trigger protect_profile_admin_columns_trigger
  before update on public.profiles
  for each row execute procedure public.protect_profile_admin_columns();

-- ─── Verificación rápida (opcional) ────────────────────────────────
-- Corre esto autenticado como un usuario normal (no admin) para
-- confirmar que el intento de auto-verificarse queda sin efecto:
--
--   update public.profiles set verified = true where id = auth.uid();
--   select verified from public.profiles where id = auth.uid();
--   -- Debe seguir mostrando `false` si el usuario no es admin.
