-- ══════════════════════════════════════════════════════════════════
-- OUTLOOP — Diagnóstico completo v5
-- Ejecutar en Supabase SQL Editor para verificar el setup.
-- Es 100% de solo lectura, salvo la sección 15, que corre dentro de
-- una transacción que se revierte sola (BEGIN … ROLLBACK) — no deja
-- ningún rastro en la base de datos aunque falle.
-- ══════════════════════════════════════════════════════════════════

-- ─── 1. Tablas presentes (esperado: 32) ───────────────────────────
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
    'stories','story_views','admin_users','reports',
    'modules','user_module_settings','support_tickets',
    'plans','subscriptions','app_releases','experiences','experience_bookings','cities',
    'legal_policies','site_settings','user_status_history','experience_groups','group_memberships',
    'categories','communities','community_members','app_icon_variants',
    'notifications','notification_reads','ad_campaigns','plan_liability_acceptances'
  )
order by table_name;
-- ✅ Esperado: 36 filas

-- ─── 2. Columnas clave de profiles ────────────────────────────────
select column_name, data_type, column_default
from information_schema.columns
where table_schema = 'public' and table_name = 'profiles'
order by ordinal_position;
-- ✅ Debe incluir: goals, onboarding_completed, banned, ban_reason, banned_at,
--    deactivated, deactivated_at, deactivation_reason

-- ─── 3. Columnas clave de venues ──────────────────────────────────
select column_name, data_type
from information_schema.columns
where table_schema = 'public' and table_name = 'venues'
order by ordinal_position;
-- ✅ Debe incluir: photo_urls, hours, description

-- ─── 4. RLS habilitado en todas (esperado: 32 × true) ─────────────
select tablename, rowsecurity as rls_enabled
from pg_tables
where schemaname = 'public'
  and tablename in (
    'profiles','venues','pins','pin_members','pin_messages',
    'icebreakers','friendships','pin_invites',
    'direct_messages','friend_locations',
    'stories','story_views','admin_users','reports',
    'modules','user_module_settings','support_tickets',
    'plans','subscriptions','app_releases','experiences','experience_bookings','cities',
    'legal_policies','site_settings','user_status_history','experience_groups','group_memberships',
    'categories','communities','community_members','app_icon_variants',
    'notifications','notification_reads','ad_campaigns','plan_liability_acceptances'
  )
order by tablename;
-- ✅ Esperado: 36 filas, todas con rls_enabled = true

-- ─── 5. Políticas RLS por tabla (esperado: 98 en total) ───────────
select tablename, count(*) as politicas
from pg_policies
where schemaname = 'public'
group by tablename
order by tablename;
-- ✅ Esperado: profiles=4, pins=4, friendships=4, direct_messages=4,
--    pin_members=3, pin_invites=3, admin_users=3, story_views=2, stories=2,
--    friend_locations=2, pin_messages=2, reports=2, modules=3,
--    user_module_settings=2, support_tickets=4,
--    venues=1, icebreakers=1,
--    plans=4, subscriptions=4, app_releases=4, experiences=4, experience_bookings=3,
--    cities=4, legal_policies=3, site_settings=3, user_status_history=2,
--    experience_groups=4, group_memberships=3,
--    categories=3, communities=4, community_members=3, app_icon_variants=4,
--    notifications=3, notification_reads=3, ad_campaigns=4,
--    plan_liability_acceptances=2
--    →  suman 110

-- ─── 6. Funciones del dominio (esperado: 9) ───────────────────────
select routine_name, security_type
from information_schema.routines
where routine_schema = 'public'
  and routine_name in (
    'handle_new_user','check_pin_capacity','handle_story_view',
    'is_admin','protect_profile_admin_columns','is_module_enabled_for',
    'protect_last_admin','sync_subscription_effect','handle_community_approved'
  )
order by routine_name;
-- ✅ Esperado: 9 filas, todas SECURITY DEFINER

-- ─── 7. Triggers activos (esperado: 6) ────────────────────────────
select
  trigger_name,
  event_object_table as tabla,
  event_manipulation as evento,
  action_timing as momento
from information_schema.triggers
where trigger_schema in ('public','auth')
order by event_object_table;
-- ✅ Esperado: on_auth_user_created (auth.users) /
--    before_member_join_capacity_check (pin_members) / on_story_view
--    (story_views) / protect_profile_admin_columns_trigger (profiles) /
--    protect_last_admin_trigger (admin_users) /
--    on_community_approved (communities)

-- ─── 8. Índices (esperado: ~28 — incluye los índices automáticos de cada primary key) ───────────────────────────────────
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
-- Este es el origen del error de onboarding "Cannot coerce the result
-- to a single JSON object" (PostgREST/PGRST116): el UPDATE final del
-- onboarding no encuentra fila en profiles para hacer update → 0 filas
-- devueltas → .single() truena. setup.sql y reset.sql ya traen un
-- backfill automático justo después de crear el trigger
-- on_auth_user_created, así que en una instalación al día este número
-- debería ser siempre 0. Si te sigue dando > 0 (por ejemplo, corriste
-- una versión vieja de setup.sql/reset.sql sin el backfill), repara así:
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

-- ─── 17. Sistema de módulos: seed presente (esperado: 14) ───────────
select key, name, enabled, user_configurable
from public.modules
order by enabled desc, key;
-- ✅ Esperado: 14 filas. enabled=true: map, friends, stories,
--    location_share, icebreaker_ai, support, communities, app_icon, notifications,
--    advertising. enabled=false: live, rooms, feed, gamification (listos para activar cuando estén construidos).

-- ─── 18. Sistema de módulos: prueba funcional en vivo ──────────────
-- Igual que el bloque 16, corre en una transacción que se revierte
-- sola — no deja ningún rastro en la base de datos.
begin;

do $$
declare
  test_user uuid;
begin
  select id into test_user from auth.users limit 1;

  if test_user is null then
    raise notice 'ℹ️  No hay usuarios todavía — prueba omitida (normal en una instalación recién creada).';
  else
    -- 'map' es enabled=true y NO user_configurable → debe dar true pase lo que pase
    if public.is_module_enabled_for(test_user, 'map') then
      raise notice '✅ Módulo global no configurable (map) responde true, como se espera.';
    else
      raise warning '❌ ALERTA — map debería ser true (enabled=true, user_configurable=false).';
    end if;

    -- 'live' es enabled=false → debe dar false sin importar nada del usuario
    if public.is_module_enabled_for(test_user, 'live') then
      raise warning '❌ ALERTA — live está enabled=false globalmente pero is_module_enabled_for devolvió true.';
    else
      raise notice '✅ Módulo apagado globalmente (live) responde false, como se espera.';
    end if;

    -- 'stories' es user_configurable → si el usuario apaga su preferencia, debe respetarse
    insert into public.user_module_settings (user_id, module_key, enabled)
      values (test_user, 'stories', false)
      on conflict (user_id, module_key) do update set enabled = false;

    if public.is_module_enabled_for(test_user, 'stories') then
      raise warning '❌ ALERTA — el usuario apagó stories pero is_module_enabled_for sigue devolviendo true.';
    else
      raise notice '✅ Preferencia de usuario respetada: stories apagado por el usuario responde false.';
    end if;
  end if;
end $$;

rollback;
-- ✅ Esperado: 3 NOTICE en verde (o el mensaje de "prueba omitida" si la
--    base está recién creada sin usuarios)

-- ─── 19. Gestión de admins: cuántos hay ahora mismo ────────────────
select au.user_id, p.display_name, au.granted_by, au.created_at
from public.admin_users au
left join public.profiles p on p.id = au.user_id
order by au.created_at;
-- ℹ️  Si sale 0 filas, todavía no tienes ningún admin — ve al bloque
--    "IMPORTANTE — Primer administrador" al final de setup.sql/reset.sql.

-- ─── 20. Gestión de admins: el trigger protege al último admin ─────
-- Corre en una transacción que se revierte sola.
begin;

do $$
declare
  admin_count int;
  test_admin_id uuid;
begin
  select count(*) into admin_count from public.admin_users;

  if admin_count = 0 then
    raise notice 'ℹ️  No hay ningún admin todavía — prueba omitida (normal en una instalación recién creada).';
  elsif admin_count > 1 then
    raise notice 'ℹ️  Hay % admins — la prueba de "no puedes borrar al último" no aplica ahora mismo (solo se activa cuando queda 1).', admin_count;
  else
    select user_id into test_admin_id from public.admin_users limit 1;
    begin
      delete from public.admin_users where user_id = test_admin_id;
      raise warning '❌ ALERTA — se pudo borrar al último admin. El trigger protect_last_admin_trigger no está funcionando.';
    exception when others then
      raise notice '✅ Trigger funcionando: se bloqueó el intento de borrar al último admin (%).', sqlerrm;
    end;
  end if;
end $$;

rollback;
-- ✅ Esperado: NOTICE en verde (o el mensaje informativo si hay 0 o 2+ admins)

-- ─── 21. Storage: buckets configurados (esperado: 5) ────────────────
select id, public, file_size_limit, allowed_mime_types
from storage.buckets
where id in ('avatars', 'stories-media', 'dm-media', 'branding', 'app-icons')
order by id;
-- ✅ Esperado: 5 filas, las 5 con public=true y file_size_limit no nulo.
--    (el bucket `apk` es aparte — lo administra el CI, no esta migración)

-- ─── 22. Storage: policies de RLS en storage.objects (esperado: 15) ──
select policyname, cmd
from pg_policies
where schemaname = 'storage' and tablename = 'objects'
order by policyname;
-- ✅ Esperado: 15 filas — 5 de lectura pública (una por bucket) + 4 de
--    escritura de usuario (avatars insert/update, stories-media insert,
--    dm-media insert) + 3 de escritura admin sobre `branding`
--    (insert/update/delete, solo admins pueden cambiar el logo) + 3 de
--    escritura admin sobre `app-icons` (insert/update/delete)

-- ─── 23. Soporte: tabla, columnas y policies ────────────────────────
select column_name, data_type
from information_schema.columns
where table_schema = 'public' and table_name = 'support_tickets'
order by ordinal_position;
-- ✅ Debe incluir: id, user_id, type, subject, message, status,
--    admin_response, resolved_at, created_at

select tablename, count(*) as politicas
from pg_policies
where schemaname = 'public' and tablename = 'support_tickets'
group by tablename;
-- ✅ Esperado: 4 policies (insert propio, select propio, select admin, update admin)

-- ─── 24. Fix consentimiento de responsabilidad: FK diferible ───────
select conname, condeferrable, condeferred
from pg_constraint
where conrelid = 'public.plan_liability_acceptances'::regclass
  and contype = 'f';
-- ✅ Esperado: plan_liability_acceptances_pin_id_fkey con
--    condeferrable=true y condeferred=true (initially deferred)

-- ─── 25. Fix consentimiento de responsabilidad: función RPC ────────
select routine_name, security_type
from information_schema.routines
where routine_schema = 'public'
  and routine_name = 'create_pin_with_consent';
-- ✅ Esperado: 1 fila, SECURITY DEFINER

select has_function_privilege(
  'authenticated',
  'public.create_pin_with_consent(text,text,text,double precision,double precision,text,text,integer,timestamptz,text,text)',
  'execute'
) as authenticated_puede_ejecutar;
-- ✅ Esperado: true

-- ─── 26. Módulo Promoción de Inmuebles: objetos presentes ──────────
select 'modules' as objeto, count(*) as filas
from public.modules where key = 'real_estate'
union all
select 'properties (tabla)', count(*)
from information_schema.tables
where table_schema = 'public' and table_name = 'properties'
union all
select 'profiles.is_real_estate_agent (columna)', count(*)
from information_schema.columns
where table_schema = 'public' and table_name = 'profiles' and column_name = 'is_real_estate_agent'
union all
select 'bucket properties', count(*)
from storage.buckets where id = 'properties';
-- ✅ Esperado: las 4 filas en 1

-- ─── 27. Módulo Promoción de Inmuebles: policies de RLS (esperado: 4) ──
select policyname, cmd
from pg_policies
where schemaname = 'public' and tablename = 'properties'
order by policyname;

-- ─── 28. dm-media debe ser privado (checklist de lanzamiento, sección 0) ──
select id, public from storage.buckets where id = 'dm-media';
-- ✅ Esperado: public = false

-- ─── 29. Bloqueo global: funciones presentes (checklist, sección 5) ──
select routine_name, security_type
from information_schema.routines
where routine_schema = 'public'
  and routine_name in ('is_blocked_between', 'block_user', 'unblock_user')
order by routine_name;
-- ✅ Esperado: 3 filas, todas SECURITY DEFINER

-- ─── 30. Trigger de capacidad debe ser BEFORE INSERT (checklist, sección 10) ──
select trigger_name, event_manipulation, action_timing
from information_schema.triggers
where event_object_table = 'pin_members';
-- ✅ Esperado: before_member_join_capacity_check / INSERT / BEFORE

-- ─── 31. Moderación: admin puede ver y actuar sobre reports/pins/venues
--         (auditoría de seguridad, ronda 2 — antes 0 policies para admin) ──
select tablename, policyname, cmd
from pg_policies
where schemaname = 'public'
  and (
    (tablename = 'reports' and policyname like 'Admins%')
    or (tablename = 'pins' and policyname like 'Admins%')
    or (tablename = 'venues' and policyname like 'Admins%')
    or (tablename = 'pin_members' and policyname like 'Admins%')
  )
order by tablename, cmd;
-- ✅ Esperado: 6 filas (reports: select+update / pins: update+delete /
--    venues: insert+update+delete se acorta a 3, pin_members: update)
--    — en total 7 filas contando venues completo

-- ─── 32. is_active_user: banned/deactivated deben bloquear escritura ──
select routine_name, security_type
from information_schema.routines
where routine_schema = 'public' and routine_name = 'is_active_user';
-- ✅ Esperado: 1 fila, SECURITY DEFINER

-- ─── 33. MFA real: session_meets_aal_requirement aplicado como
--         RESTRICTIVE a TODAS las tablas (checklist / auditoría ronda 2) ──
select count(*) as tablas_con_policy_mfa
from pg_policies
where schemaname = 'public' and policyname = 'MFA: exige AAL2 si hay 2FA activo';
-- ✅ Esperado: igual a la cantidad total de tablas de public (36 al momento
--    de escribir esto — si agregaste tablas nuevas después de este punto,
--    hay que volver a correr el DO block del final de setup.sql/reset.sql)

select count(*) as total_tablas from pg_tables where schemaname = 'public';
-- ✅ Esperado: el mismo número que la fila anterior

-- ─── 34. Notificaciones automáticas: DM / invitación / solicitud de
--         amistad (antes nada las disparaba salvo un admin a mano) ──
select trigger_name, event_object_table, action_timing, event_manipulation
from information_schema.triggers
where trigger_name in (
  'on_direct_message_notify', 'on_pin_invite_notify', 'on_friend_request_notify'
)
order by trigger_name;
-- ✅ Esperado: 3 filas

-- ══════════════════════════════════════════════════════════════════
-- ✅ Si todos los bloques devuelven los valores esperados = OK
-- ══════════════════════════════════════════════════════════════════
