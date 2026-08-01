-- ══════════════════════════════════════════════════════════════════
-- OUTLOOP — Diagnóstico completo v6
-- Ejecutar en Supabase SQL Editor para verificar el setup.
-- Es 100% de solo lectura, salvo las secciones 16 y 18, que corren
-- dentro de una transacción que se revierte sola (BEGIN … ROLLBACK)
-- — no dejan ningún rastro en la base de datos aunque fallen.
--
-- v6: refrescado contra el estado real de setup.sql/reset.sql — el
-- esquema creció bastante desde v5 (37 tablas, 23 funciones,
-- 14 triggers, 120 policies) y algunos números/listas esperados
-- habían quedado desactualizados. También se fusionaron los antiguos
-- parches sueltos (`20260728_00/01/02_dedupe_*.sql`) dentro de
-- `reset.sql`, así que ya no hace falta correrlos aparte.
--
-- v7: CORRECCIÓN a v6 — en v6 se había asumido que `site_settings`
-- (tabla) y `branding` (bucket) eran residuos viejos de una versión
-- anterior de este diagnóstico, y se quitaron de las listas
-- esperadas. Eso estaba mal: son una función real y en uso — el panel
-- admin tiene una página completa en /settings
-- (apps/outloop-admin/src/app/settings/page.tsx) que lee y escribe
-- `site_settings` y sube logo/favicon al bucket `branding`
-- (SupabaseSiteSettingsRepository.ts en ambas apps). El problema real
-- nunca fue el diagnóstico: era que a `setup.sql`/`reset.sql` les
-- faltaba crear esa tabla y ese bucket por completo. Ya se agregaron
-- ahí (sección "16.5 CONFIGURACIÓN DEL SITIO"), y acá se restauran los
-- checks correspondientes con los números ya correctos: 38 tablas,
-- 123 policies, 8 buckets, 26 policies de storage.
-- ══════════════════════════════════════════════════════════════════

-- ─── 1. Tablas presentes (esperado: 38) ───────────────────────────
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
    'notifications','notification_reads','ad_campaigns','plan_liability_acceptances',
    'properties','push_tokens'
  )
order by table_name;
-- ✅ Esperado: 38 filas
-- ℹ️  `properties` y `push_tokens` se agregaron a esta lista (módulos
--    Promoción de Inmuebles y Notificaciones push). `site_settings`
--    vuelve a estar acá (ver nota v7 arriba): sí existe, ahora también
--    en setup.sql/reset.sql.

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

-- ─── 4. RLS habilitado en todas (esperado: 38 × true) ─────────────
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
    'notifications','notification_reads','ad_campaigns','plan_liability_acceptances',
    'properties','push_tokens'
  )
order by tablename;
-- ✅ Esperado: 38 filas, todas con rls_enabled = true

-- ─── 5. Políticas RLS por tabla (esperado: 123 en total) ───────────
select tablename, count(*) as politicas
from pg_policies
where schemaname = 'public'
group by tablename
order by tablename;
-- ✅ Esperado: ad_campaigns=4, admin_users=3, app_icon_variants=4,
--    app_releases=4, categories=3, cities=4, communities=4,
--    community_members=3, direct_messages=4, experience_bookings=3,
--    experience_groups=4, experiences=4, friend_locations=2,
--    friendships=4, group_memberships=3, icebreakers=1,
--    legal_policies=3, modules=3, notification_reads=3, notifications=3,
--    pin_invites=3, pin_members=4, pin_messages=2, pins=6,
--    plan_liability_acceptances=2, plans=4, profiles=4, properties=4,
--    push_tokens=1, reports=4, site_settings=3, stories=2, story_views=2,
--    subscriptions=4, support_tickets=4, user_module_settings=2,
--    user_status_history=2, venues=4
--    →  suman 123 en 38 tablas

-- ─── 6. Funciones del dominio (esperado: 23) ──────────────────────
select routine_name, security_type
from information_schema.routines
where routine_schema = 'public'
  and routine_name in (
    'handle_new_user','check_pin_capacity','handle_story_view',
    'is_admin','protect_profile_admin_columns','is_module_enabled_for',
    'protect_last_admin','sync_subscription_effect','handle_community_approved',
    'is_blocked_between','block_user','unblock_user','is_active_user',
    'session_meets_aal_requirement','get_pin_creator',
    'protect_properties_admin_columns','enforce_pin_feature_requires_vip',
    'enforce_liability_consent_on_pin_create','enforce_liability_consent_on_pin_join',
    'create_pin_with_consent','notify_new_direct_message','notify_new_pin_invite',
    'notify_new_friend_request'
  )
order by routine_name;
-- ✅ Esperado: 23 filas, todas SECURITY DEFINER

-- ─── 7. Triggers activos (esperado: 14) ───────────────────────────
select
  trigger_name,
  event_object_table as tabla,
  event_manipulation as evento,
  action_timing as momento
from information_schema.triggers
where trigger_schema in ('public','auth')
order by event_object_table;
-- ✅ Esperado: on_auth_user_created (auth.users) /
--    before_member_join_capacity_check (pin_members) /
--    enforce_liability_consent_on_pin_join_trigger (pin_members) /
--    on_story_view (story_views) /
--    protect_profile_admin_columns_trigger (profiles) /
--    protect_last_admin_trigger (admin_users) /
--    on_community_approved (communities) /
--    on_direct_message_notify (direct_messages) /
--    on_pin_invite_notify (pin_invites) /
--    on_friend_request_notify (friendships) /
--    protect_properties_admin_columns_trigger (properties) /
--    enforce_liability_consent_on_pin_create_trigger (pins) /
--    enforce_pin_feature_requires_vip_trigger (pins) /
--    on_subscription_change (subscriptions)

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

-- ─── 11. Realtime — tablas publicadas (esperado: 10) ───────────────
select tablename
from pg_publication_tables
where pubname = 'supabase_realtime'
  and tablename in (
    'pins','pin_members','pin_messages','friendships',
    'pin_invites','direct_messages','friend_locations','stories',
    'notifications','notification_reads'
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

-- ─── 17. Sistema de módulos: seed presente (esperado: 18) ───────────
select key, name, enabled, user_configurable
from public.modules
order by enabled desc, key;
-- ✅ Esperado: 18 filas. enabled=true (12): map, friends, stories,
--    location_share, icebreaker_ai, support, app_updates, communities,
--    app_icon, notifications, advertising, real_estate.
--    enabled=false (6): live, rooms, feed, gamification, random_matching,
--    interactions (listos para activar cuando estén construidos, o
--    cuando corresponda cobrar por zona en el caso de interactions).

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

-- ─── 21. Storage: buckets configurados (esperado: 8) ────────────────
select id, public, file_size_limit, allowed_mime_types
from storage.buckets
where id in ('avatars', 'stories-media', 'dm-media', 'app-icons',
             'ad-campaigns', 'notification-images', 'properties', 'branding')
order by id;
-- ✅ Esperado: 8 filas, las 8 con file_size_limit no nulo. `public`
--    debe ser true en todos MENOS `dm-media` (ver sección 28 — es
--    privado a propósito, un DM es 1-a-1).
--    (el bucket `apk` es aparte — lo administra el CI, no esta migración)

-- ─── 22. Storage: policies de RLS en storage.objects (esperado: 26) ──
select policyname, cmd
from pg_policies
where schemaname = 'storage' and tablename = 'objects'
order by policyname;
-- ✅ Esperado: 26 filas — lectura pública de avatars/stories-media/
--    app-icons/ad-campaigns/notification-images/properties/branding (7,
--    una por bucket público) + lectura de dm-media restringida a
--    remitente/destinatario (1) + escritura de usuario (avatars
--    insert/update, stories-media insert, dm-media insert = 4) +
--    escritura admin sobre app-icons (insert/update/delete = 3) +
--    escritura admin sobre ad-campaigns (insert/update/delete = 3) +
--    escritura admin sobre notification-images (insert/delete = 2) +
--    escritura sobre properties: agente o admin sube, dueño o admin
--    reemplaza/borra (insert/update/delete = 3) + escritura admin sobre
--    branding (insert/update/delete = 3)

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

-- ─── 27.5 Configuración del sitio: objetos + seed presente ─────────
select 'site_settings (tabla)' as objeto, count(*) as filas
from information_schema.tables
where table_schema = 'public' and table_name = 'site_settings'
union all
select 'bucket branding', count(*)
from storage.buckets where id = 'branding'
union all
select 'site_settings fila id=1 (seed)', count(*)
from public.site_settings where id = 1;
-- ✅ Esperado: las 3 filas en 1 — si "fila id=1 (seed)" da 0, el admin
--    va a ver los DEFAULTS hardcodeados en vez de datos reales hasta
--    que alguien guarde algo desde /settings (no rompe nada, pero vale
--    la pena correr el insert de la sección "16.5" de nuevo).

-- ─── 27.6 Configuración del sitio: policies de RLS (esperado: 3) ────
select policyname, cmd
from pg_policies
where schemaname = 'public' and tablename = 'site_settings'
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
-- ✅ Esperado: 8 filas — reports: select+update (2) / pins: update+delete (2) /
--    venues: insert+update+delete (3) / pin_members: update (1)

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
-- ✅ Esperado: igual a la cantidad total de tablas de public (38 al momento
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
