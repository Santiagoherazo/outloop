-- ══════════════════════════════════════════════════════════════════
-- OUTLOOP — Otorgar el PRIMER administrador
-- Script de un solo uso, por ambiente (dev / staging / producción).
-- No es parte de setup.sql ni reset.sql a propósito: es un dato de
-- arranque específico de cada ambiente, no schema.
-- ══════════════════════════════════════════════════════════════════
--
-- Por qué esto tiene que correr acá y no desde el panel admin:
-- la policy de INSERT en admin_users exige que quien inserta YA sea
-- admin (public.is_admin(auth.uid())). Es intencional — nadie puede
-- auto-otorgarse el rol. El SQL Editor de Supabase corre como
-- superuser (bypasea RLS), así que es el único lugar donde se puede
-- romper ese huevo-y-gallina la primera vez.
--
-- Después de correr esto UNA vez, ya nunca más necesitas volver al
-- SQL Editor para esto: entras al panel admin → /admin-users → buscas
-- gente → "Otorgar admin" / "Revocar admin", todo desde la UI.
--
-- ─── Requisito previo ───────────────────────────────────────────────
-- La persona ya se registró normal en la app (o sea, ya tiene fila en
-- auth.users y en public.profiles). Este script NO crea usuarios,
-- solo otorga el rol a uno que ya existe.

-- 1) Reemplaza el email y corre esto:
insert into public.admin_users (user_id, granted_by)
select id, id  -- se auto-asigna como "otorgado por sí mismo" al ser el primero
from auth.users
where email = 'tu-email@ejemplo.com'
on conflict do nothing;

-- 2) Verifica que quedó:
select
  au.user_id,
  u.email,
  p.display_name,
  au.granted_by,
  au.created_at
from public.admin_users au
join auth.users u on u.id = au.user_id
left join public.profiles p on p.id = au.user_id
order by au.created_at;

-- ✅ Esperado: 1 fila, con tu email y tu display_name.
-- Si sale 0 filas, revisa que el email esté escrito exactamente igual
-- que en auth.users (mayúsculas/minúsculas y espacios importan).

-- ─── A partir de aquí, gestiona admins desde el panel ──────────────
-- No vuelvas a correr este script salvo que necesites arrancar un
-- ambiente nuevo desde cero (por ejemplo, un staging separado de prod).
