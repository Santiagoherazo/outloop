-- ─────────────────────────────────────────────────────────────────
-- Usuarios de prueba para dev/staging.
--
-- ⚠️  NO correr esto en producción — crea cuentas reales con
-- contraseña conocida. Pensado para bases de desarrollo/staging
-- donde necesitas varios usuarios ya logueables para probar flujos
-- (crear/unirse a un outloop, chat, perfil, etc.) sin tener que
-- registrarte a mano cada vez.
--
-- Idempotente: si ya corriste esto antes, el chequeo `if exists (...)
-- then continue` de más abajo se salta cualquier email que ya exista
-- en auth.users, así que se puede re-ejecutar sin duplicar usuarios
-- ni reventar. (Nota: `auth.users` no tiene un índice único simple
-- sobre `email` con el que un `on conflict` pudiera engancharse acá,
-- por eso el chequeo se hace a mano con `exists` en vez de eso.)
--
-- Login de cada uno: el email de abajo + contraseña
-- "OutloopTest2026!"
-- ─────────────────────────────────────────────────────────────────

create extension if not exists pgcrypto;

do $$
declare
  v_password  text := 'OutloopTest2026!';
  v_user      record;
  v_user_id   uuid;
  -- (email, display_name, username, bio, is_local, verified, interests)
  v_users     jsonb := '[
    {"email":"test1@outloop.test","display_name":"Ana Test","username":"ana_test","bio":"Cuenta de prueba — le gusta el café y las caminatas.","is_local":true,"verified":false,"interests":["café","caminatas","fotografía"]},
    {"email":"test2@outloop.test","display_name":"Carlos Test","username":"carlos_test","bio":"Cuenta de prueba — recién llegado a la ciudad.","is_local":false,"verified":false,"interests":["deporte","música","cerveza artesanal"]},
    {"email":"test3@outloop.test","display_name":"Sofía Test","username":"sofia_test","bio":"Cuenta de prueba — verificada, para probar el badge.","is_local":true,"verified":true,"interests":["arte","yoga","brunch"]},
    {"email":"test4@outloop.test","display_name":"Diego Test","username":"diego_test","bio":"Cuenta de prueba — perfil nuevo, onboarding sin completar.","is_local":false,"verified":false,"interests":[]},
    {"email":"test5@outloop.test","display_name":"Valentina Test","username":"valentina_test","bio":"Cuenta de prueba — para probar chats y pin_members grupales.","is_local":true,"verified":false,"interests":["senderismo","cine","juegos de mesa"]}
  ]'::jsonb;
begin
  for v_user in select * from jsonb_to_recordset(v_users) as u(
    email text, display_name text, username text, bio text,
    is_local boolean, verified boolean, interests jsonb
  )
  loop
    -- Si el email ya existe, no lo toca — así podés re-correr el
    -- script después de que alguien ya jugó con estas cuentas sin
    -- resetearles la contraseña ni el perfil por accidente.
    if exists (select 1 from auth.users where email = v_user.email) then
      continue;
    end if;

    v_user_id := uuid_generate_v4();

    insert into auth.users (
      instance_id, id, aud, role, email, encrypted_password,
      email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
      created_at, updated_at,
      confirmation_token, recovery_token,
      email_change_token_new, email_change
    ) values (
      '00000000-0000-0000-0000-000000000000',
      v_user_id, 'authenticated', 'authenticated',
      v_user.email, crypt(v_password, gen_salt('bf')),
      now(), '{"provider":"email","providers":["email"]}', '{}',
      now(), now(),
      '', '', '', ''
    );

    -- Sin esto, Supabase Auth no reconoce el login por email/password
    -- (el usuario existe en auth.users pero no tiene "identity"
    -- asociada, y el signInWithPassword falla).
    insert into auth.identities (
      id, provider_id, user_id, identity_data, provider,
      last_sign_in_at, created_at, updated_at
    ) values (
      uuid_generate_v4(), v_user_id::text, v_user_id,
      jsonb_build_object('sub', v_user_id::text, 'email', v_user.email),
      'email', now(), now(), now()
    );

    -- El trigger on_auth_user_created ya creó la fila en profiles con
    -- los defaults (display_name derivado del email, onboarding_completed
    -- = false) — acá la completamos con los datos de prueba reales.
    -- test4 se deja con onboarding_completed = false a propósito, para
    -- tener siempre a mano un usuario que ve la pantalla de onboarding.
    update public.profiles set
      display_name         = v_user.display_name,
      username              = v_user.username,
      bio                   = v_user.bio,
      is_local               = v_user.is_local,
      verified               = v_user.verified,
      interests              = (select coalesce(array_agg(value #>> '{}'), '{}') from jsonb_array_elements(v_user.interests)),
      onboarding_completed   = (v_user.email <> 'test4@outloop.test')
    where id = v_user_id;
  end loop;
end $$;

-- ─── Verificación ───────────────────────────────────────────────
select p.username, p.display_name, u.email, p.is_local, p.verified, p.onboarding_completed
from public.profiles p
join auth.users u on u.id = p.id
where u.email like '%@outloop.test'
order by u.email;
-- ✅ Esperado: 5 filas (test1..test5@outloop.test)
