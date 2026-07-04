-- ══════════════════════════════════════════════════════════════════
-- OUTLOOP — Diagnóstico completo v2
-- Ejecutar en Supabase SQL Editor para verificar el setup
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

-- ─── 5. Políticas RLS por tabla ───────────────────────────────────
select tablename, count(*) as politicas
from pg_policies
where schemaname = 'public'
group by tablename
order by tablename;
-- ✅ Esperado: ~30 políticas en total distribuidas

-- ─── 6. Funciones del dominio (esperado: 4) ───────────────────────
select routine_name, security_type
from information_schema.routines
where routine_schema = 'public'
  and routine_name in (
    'handle_new_user','check_pin_capacity',
    'handle_story_view','is_admin'
  )
order by routine_name;
-- ✅ Esperado: 4 filas, todas DEFINER

-- ─── 7. Triggers activos (esperado: 3) ───────────────────────────
select
  trigger_name,
  event_object_table as tabla,
  event_manipulation as evento,
  action_timing as momento
from information_schema.triggers
where trigger_schema in ('public','auth')
order by event_object_table;
-- ✅ Esperado: on_auth_user_created / after_member_join / on_story_view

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

-- ─── 9. Cron jobs (esperado: 2) ───────────────────────────────────
select jobname, schedule, active
from cron.job
where jobname in ('expire-pins','expire-ephemeral-content');
-- ✅ expire-pins → '* * * * *'
-- ✅ expire-ephemeral-content → '0 * * * *'

-- ─── 10. Extensiones (esperado: 2) ────────────────────────────────
select extname, extversion
from pg_extension
where extname in ('uuid-ossp','pg_cron')
order by extname;

-- ─── 11. Realtime — tablas publicadas (esperado: 8) ───────────────
select tablename
from pg_publication_tables
where pubname = 'supabase_realtime'
  and tablename in (
    'pins','pin_members','pin_messages','friendships',
    'pin_invites','direct_messages','friend_locations','stories'
  )
order by tablename;

-- ─── 12. Seed venues (esperado: 5 activos) ────────────────────────
select name, category, neighborhood, partner_tier, active, discount_pct
from public.venues
order by name;

-- ─── 13. Verificación FK profiles → auth.users ────────────────────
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

-- ─── 14. Test del trigger handle_new_user ────────────────────────
-- Simula que un usuario que ya existe pero no tiene perfil
-- recibe un perfil vacío (cubre el bug del FK violation).
-- Resultado esperado: 0 (si todos los auth.users tienen su profile)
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

-- ══════════════════════════════════════════════════════════════════
-- ✅ Si todos los bloques devuelven los valores esperados = OK
-- ══════════════════════════════════════════════════════════════════
