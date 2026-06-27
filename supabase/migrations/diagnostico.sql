-- ══════════════════════════════════════════════════════════════════
-- OUTLOOP APP — Diagnóstico del setup
-- Ejecutar en Supabase SQL Editor para verificar que todo está OK
-- ══════════════════════════════════════════════════════════════════

-- ─── 1. TABLAS existentes ─────────────────────────────────────────
select
  table_name,
  (select count(*) from information_schema.columns c
   where c.table_schema = t.table_schema and c.table_name = t.table_name) as columnas
from information_schema.tables t
where table_schema = 'public'
  and table_type = 'BASE TABLE'
  and table_name in (
    'profiles','venues','pins','pin_members',
    'pin_messages','icebreakers','friendships','pin_invites'
  )
order by table_name;
-- ✅ Esperado: 8 filas

-- ─── 2. RLS habilitado en todas las tablas ────────────────────────
select
  tablename,
  rowsecurity as rls_enabled
from pg_tables
where schemaname = 'public'
  and tablename in (
    'profiles','venues','pins','pin_members',
    'pin_messages','icebreakers','friendships','pin_invites'
  )
order by tablename;
-- ✅ Esperado: rls_enabled = true en las 8 tablas

-- ─── 3. Políticas RLS por tabla ───────────────────────────────────
select
  tablename,
  policyname,
  cmd as operacion
from pg_policies
where schemaname = 'public'
order by tablename, policyname;
-- ✅ Esperado: ~20 políticas en total

-- ─── 4. Triggers activos ──────────────────────────────────────────
select
  trigger_name,
  event_object_table as tabla,
  event_manipulation as evento,
  action_timing as momento
from information_schema.triggers
where trigger_schema = 'public'
order by event_object_table;
-- ✅ Esperado: on_auth_user_created (auth.users), after_member_join (pin_members)

-- ─── 5. Funciones definidas ───────────────────────────────────────
select
  routine_name as funcion,
  routine_type as tipo,
  security_type
from information_schema.routines
where routine_schema = 'public'
  and routine_name in ('handle_new_user','check_pin_capacity')
order by routine_name;
-- ✅ Esperado: 2 filas, security_type = DEFINER

-- ─── 6. Índices relevantes ────────────────────────────────────────
select
  indexname,
  tablename
from pg_indexes
where schemaname = 'public'
  and tablename in ('pins','pin_members','pin_messages','friendships','pin_invites')
order by tablename, indexname;
-- ✅ Esperado: ~10 índices (pins_status_expires, pins_category, pins_creator,
--    pins_location, pin_members_user, pin_members_pin, messages_pin,
--    friendships_requester, friendships_addressee, friendships_status,
--    pin_invites_invitee, pin_invites_pin)

-- ─── 7. Cron job programado ───────────────────────────────────────
select
  jobname,
  schedule,
  active
from cron.job
where jobname = 'expire-pins';
-- ✅ Esperado: 1 fila, schedule = '* * * * *', active = true

-- ─── 8. Extensiones instaladas ───────────────────────────────────
select
  extname as extension,
  extversion as version
from pg_extension
where extname in ('uuid-ossp','pg_cron')
order by extname;
-- ✅ Esperado: 2 filas

-- ─── 9. Venues seed data ─────────────────────────────────────────
select name, category, neighborhood, partner_tier
from public.venues
order by name;
-- ✅ Esperado: 5 venues (Bonuar, Café Velvet, Huasi, Pergamino Café, Urbania Café)

-- ─── 10. Tablas en Realtime ──────────────────────────────────────
select
  pt.pubname,
  c.relname as tabla
from pg_publication_tables pt
join pg_class c on c.relname = pt.tablename
where pt.pubname = 'supabase_realtime'
  and pt.tablename in (
    'pins','pin_members','pin_messages','friendships','pin_invites'
  )
order by pt.tablename;
-- ✅ Esperado: 5 tablas en la publicación supabase_realtime

-- ─── RESUMEN RÁPIDO ───────────────────────────────────────────────
-- Si todos los bloques anteriores devuelven los valores esperados,
-- el setup de Outloop está 100% operativo.
-- Cualquier fila faltante indica que la sección correspondiente
-- de setup.sql no se ejecutó correctamente.
