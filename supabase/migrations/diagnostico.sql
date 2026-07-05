-- ══════════════════════════════════════════════════════════════════
-- OUTLOOP — Diagnóstico completo v3
-- Ejecutar en Supabase SQL Editor para verificar el setup.
-- Es 100% de solo lectura, salvo la sección 15, que corre dentro de
-- una transacción que se revierte sola (BEGIN … ROLLBACK) — no deja
-- ningún rastro en la base de datos aunque falle.
-- ══════════════════════════════════════════════════════════════════

-- ─── 1. Tablas presentes (esperado: 14) ───────────────────────────
select
  table_name,
  (select count(*) from information_schema.columns c
   where c.table_schema = t.table_schema
     and c.table_name   = t.table_name) as columnas
from information_schema.tables t
where table_schema = 'public'
  and table_type   = 'BASE TABLE'
  and table_name in (
    'profiles','venues','pins','pin_members','pin_messages',
    'icebreakers','friendships','pin_invites',
    'direct_messages','friend_locations',
    'stories','story_views','admin_users','reports'
  )
order by table_name;
-- ✅ Esperado: 14 filas

-- ─── 2. Columnas clave de profiles ────────────────────────────────
select column_name, data_type, column_default
from information_schema.columns
where table_schema = 'public' and table_name = 'profiles'
order by ordinal_position;
-- ✅ Debe incluir: goals, onboarding_completed, banned, ban_reason, banned_at

-- ─── 3. Columnas clave de venues ──────────────────────────────────
select column_name, data_type
from information_schema.columns
where table_schema = 'public' and table_name = 'venues'
order by ordinal_position;
-- ✅ Debe incluir: photo_urls, hours, description

-- ─── 4. RLS habilitado en todas (esperado: 14 × true) ─────────────
select tablename, rowsecurity as rls_enabled
from pg_tables
where schemaname = 'public'
  and tablename in (
    'profiles','venues','pins','pin_members','pin_messages',
    'icebreakers','friendships','pin_invites',
    'direct_messages','friend_locations',
    'stories','story_views','admin_users','reports'
  )
order by tablename;
-- ✅ Esperado: 14 filas, todas con rls_enabled = true

-- ─── 5. Políticas RLS por tabla (esperado: 35 en total) ───────────
select tablename, count(*) as politicas
from pg_policies
where schemaname = 'public'
group by tablename
order by tablename;
-- ✅ Esperado: profiles=4, pins=4, friendships=4, direct_messages=4,
--    pin_members=3, pin_invites=3, story_views=2, stories=2,
--    friend_locations=2, pin_messages=2, reports=2,
--    venues=1, admin_users=1, icebreakers=1  →  suman 35

-- ─── 6. Funciones del dominio (esperado: 5) ───────────────────────
select routine_name, security_type
from information_schema.routines
where routine_schema = 'public'
  and routine_name in (
    'handle_new_user','check_pin_capacity','handle_story_view',
    'is_admin','protect_profile_admin_columns'
  )
order by routine_name;
-- ✅ Esperado: 5 filas, todas SECURITY DEFINER

-- ─── 7. Triggers activos (esperado: 4) ────────────────────────────
select
  trigger_name,
  event_object_table as tabla,
  event_manipulation as evento,
  action_timing as momento
from information_schema.triggers
where trigger_schema in ('public','auth')
order by event_object_table;
-- ✅ Esperado: on_auth_user_created (auth.users) / after_member_join
--    (pin_members) / on_story_view (story_views) /
--    protect_profile_admin_columns_trigger (profiles)

-- ─── 8. Índices (esperado: ~15) ───────────────────────────────────
select tablename, indexname
from pg_indexes
where schemaname = 'public'
  and tablename in (
    'pins','pin_members','pin_messages',
    'friendships','pin_invites','direct_messages',
    'stories','reports'
  )
order by tablename, indexname;

-- ─── 9. Cron jobs (esperado: 2) ────────────────────────────────────
select jobname, schedule, active
from cron.job
where jobname in ('expire-pins','expire-ephemeral-content');
-- ✅ expire-pins → '* * * * *'
-- ✅ expire-ephemeral-content → '0 * * * *'

-- ─── 10. Extensiones (esperado: 2) ─────────────────────────────────
select extname, extversion
from pg_extension
where extname in ('uuid-ossp','pg_cron')
order by extname;

-- ─── 11. Realtime — tablas publicadas (esperado: 8) ────────────────
select tablename
from pg_publication_tables
where pubname = 'supabase_realtime'
  and tablename in (
    'pins','pin_members','pin_messages','friendships',
    'pin_invites','direct_messages','friend_locations','stories'
  )
order by tablename;

-- ─── 12. Seed venues (esperado: 5 activos) ─────────────────────────
select name, category, neighborhood, partner_tier, active, discount_pct
from public.venues
order by name;

-- ─── 13. Verificación FK profiles → auth.users ─────────────────────
-- Este es el origen del error "FK violation pins_creator_id_fkey"
-- Si este query falla, el trigger no creó el perfil correctamente.
select
  tc.constraint_name,
  tc.table_name,
  kcu.column_name,
  ccu.table_name as foreign_table,
  ccu.column_name as foreign_column
from information_schema.table_constraints tc
join information_schema.key_column_usage kcu
  on tc.constraint_name = kcu.constraint_name
join information_schema.constraint_column_usage ccu
  on ccu.constraint_name = tc.constraint_name
where tc.constraint_type = 'FOREIGN KEY'
  and tc.table_schema = 'public'
  and tc.table_name in ('pins','pin_members','pin_messages',
                         'friendships','pin_invites','direct_messages',
                         'reports')
order by tc.table_name;

-- ─── 14. Usuarios sin perfil (esperado: 0) ─────────────────────────
-- Simula que un usuario que ya existe pero no tiene perfil recibe un
-- perfil vacío (cubre el bug del FK violation).
select count(*) as usuarios_sin_perfil
from auth.users u
left join public.profiles p on p.id = u.id
where p.id is null;
-- ✅ Esperado: 0
-- Si es > 0, ejecuta esto para reparar:
-- insert into public.profiles (id, display_name, onboarding_completed)
-- select u.id,
--        coalesce(u.raw_user_meta_data->>'full_name', split_part(u.email,'@',1), 'Usuario'),
--        false
-- from auth.users u
-- left join public.profiles p on p.id = u.id
-- where p.id is null
-- on conflict (id) do nothing;

-- ─── 15. Fix de seguridad: objetos presentes ───────────────────────
-- Confirma que el trigger anti-privilege-escalation y la policy que
-- permite a los admins moderar perfiles ajenos están instalados.
select
  (select count(*) from pg_proc where proname = 'protect_profile_admin_columns') as funcion_presente,
  (select count(*) from information_schema.triggers
     where trigger_name = 'protect_profile_admin_columns_trigger') as trigger_presente,
  (select count(*) from pg_policies
     where schemaname = 'public' and tablename = 'profiles'
       and policyname = 'Admins can update any profile') as policy_admin_presente;
-- ✅ Esperado: 1, 1, 1

-- ─── 16. Fix de seguridad: prueba funcional en vivo ────────────────
-- Corre DENTRO de una transacción que se revierte sola al final
-- (rollback), así que es seguro correrlo incluso en producción: no
-- deja ningún cambio permanente pase lo que pase.
--
-- Qué hace: toma un perfil cualquiera, intenta invertir su columna
-- `verified` SIN pasar por contexto de admin ni de service_role (que
-- es justo la situación que el SQL Editor reproduce por defecto), y
-- confirma que el trigger revirtió el cambio.
begin;

do $$
declare
  test_id  uuid;
  v_before boolean;
  v_after  boolean;
begin
  select id, verified into test_id, v_before from public.profiles limit 1;

  if test_id is null then
    raise notice 'ℹ️  No hay perfiles todavía — prueba omitida (esto es normal en una instalación recién creada sin usuarios).';
  else
    update public.profiles set verified = not coalesce(v_before, false) where id = test_id;
    select verified into v_after from public.profiles where id = test_id;

    if v_after is not distinct from v_before then
      raise notice '✅ Trigger de protección funcionando correctamente: verified se mantuvo en % pese al intento de cambio.', v_after;
    else
      raise warning '❌ ALERTA — el trigger NO está protegiendo esta columna: verified cambió de % a %. Revisa que protect_profile_admin_columns_trigger exista y esté activo.', v_before, v_after;
    end if;
  end if;
end $$;

rollback;
-- ✅ Esperado: NOTICE en verde con el mensaje "Trigger de protección funcionando correctamente"
--    (el ROLLBACK garantiza que este perfil de prueba queda exactamente igual que antes)

-- ══════════════════════════════════════════════════════════════════
-- ✅ Si todos los bloques devuelven los valores esperados = OK
-- ══════════════════════════════════════════════════════════════════
