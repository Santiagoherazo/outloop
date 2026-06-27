-- ══════════════════════════════════════════════════════════════════
-- OUTLOOP — Diagnóstico del setup
-- Ejecutar en Supabase SQL Editor para verificar que todo está OK
-- ══════════════════════════════════════════════════════════════════

-- ─── 1. Tablas (esperado: 12) ─────────────────────────────────────
select table_name,
  (select count(*) from information_schema.columns c
   where c.table_schema = t.table_schema and c.table_name = t.table_name) as columnas
from information_schema.tables t
where table_schema = 'public' and table_type = 'BASE TABLE'
  and table_name in (
    'profiles','venues','pins','pin_members','pin_messages','icebreakers',
    'friendships','pin_invites','direct_messages','friend_locations','stories','story_views'
  )
order by table_name;
-- ✅ 12 filas

-- ─── 2. RLS habilitado en todas (esperado: 12 × true) ─────────────
select tablename, rowsecurity as rls_enabled
from pg_tables
where schemaname = 'public'
  and tablename in (
    'profiles','venues','pins','pin_members','pin_messages','icebreakers',
    'friendships','pin_invites','direct_messages','friend_locations','stories','story_views'
  )
order by tablename;

-- ─── 3. Políticas RLS (esperado: ~30) ────────────────────────────
select tablename, count(*) as politicas
from pg_policies where schemaname = 'public'
group by tablename order by tablename;

-- ─── 4. Triggers (esperado: 3) ───────────────────────────────────
select trigger_name, event_object_table as tabla, event_manipulation as evento
from information_schema.triggers
where trigger_schema in ('public','auth')
order by event_object_table;
-- ✅ on_auth_user_created, after_member_join, on_story_view

-- ─── 5. Funciones (esperado: 3) ──────────────────────────────────
select routine_name, security_type
from information_schema.routines
where routine_schema = 'public'
  and routine_name in ('handle_new_user','check_pin_capacity','handle_story_view')
order by routine_name;
-- ✅ 3 filas DEFINER

-- ─── 6. Índices (esperado: ~15) ───────────────────────────────────
select tablename, indexname
from pg_indexes
where schemaname = 'public'
  and tablename in ('pins','pin_members','pin_messages','friendships','pin_invites','direct_messages','stories')
order by tablename, indexname;

-- ─── 7. Cron jobs (esperado: 2) ──────────────────────────────────
select jobname, schedule, active
from cron.job
where jobname in ('expire-pins','expire-ephemeral-content');
-- ✅ expire-pins → '* * * * *'
-- ✅ expire-ephemeral-content → '0 * * * *'

-- ─── 8. Extensiones (esperado: 2) ────────────────────────────────
select extname, extversion from pg_extension
where extname in ('uuid-ossp','pg_cron') order by extname;

-- ─── 9. Realtime (esperado: 8 tablas) ────────────────────────────
select tablename from pg_publication_tables
where pubname = 'supabase_realtime'
  and tablename in (
    'pins','pin_members','pin_messages','friendships','pin_invites',
    'direct_messages','friend_locations','stories'
  )
order by tablename;

-- ─── 10. Seed venues (esperado: 5) ───────────────────────────────
select name, category, neighborhood, partner_tier from public.venues order by name;

-- ══════════════════════════════════════════════════════════════════
-- ✅ Si todos los bloques devuelven los valores esperados = OK
-- ══════════════════════════════════════════════════════════════════
