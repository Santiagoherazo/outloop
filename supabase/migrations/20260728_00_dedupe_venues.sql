-- ══════════════════════════════════════════════════════════════════
-- ⚠️  FUSIONADO EN reset.sql — este archivo ya NO hace falta correrlo
-- por separado. Su contenido quedó incorporado dentro de reset.sql,
-- justo antes del seed correspondiente, para que reset.sql sea
-- autocontenido y no dependa de acordarse de correr parches sueltos
-- en orden. Se deja este archivo solo como referencia histórica.
-- ══════════════════════════════════════════════════════════════════

-- ══════════════════════════════════════════════════════════════════
-- Limpieza de duplicados en venues + constraint único retroactivo
-- ══════════════════════════════════════════════════════════════════
-- Causa raíz: el seed de venues (setup.sql / reset.sql, ya corregidos)
-- usaba `on conflict do nothing`, pero `venues` no tenía ningún índice
-- único más allá de `id` (siempre un uuid nuevo) — así que la cláusula
-- era un no-op silencioso y cada re-corrida del seed insertaba venues
-- duplicados nuevos.
--
-- Esto es más grave que un simple duplicado suelto: `experiences` y
-- `experience_groups` (y sus respectivos seeds) buscan su venue por
-- `name` (`where v.name = 'Bonuar'`) — si había 3 filas "Bonuar", cada
-- select devolvía 3 filas y el insert dependiente multiplicaba también
-- SUS duplicados, uno por cada venue_id distinto. Por eso corre ANTES
-- que 20260728_01_dedupe_experience_groups.sql y
-- 20260728_02_dedupe_experiences.sql (ver prefijo _00_): si no se
-- deduplican los venues primero, esas dos limpiezas no agarran los
-- casos donde el mismo título de experience/grupo quedó repartido
-- entre dos venue_id distintos (uno por cada venue duplicado).
--
-- Reasigna el FK en TODAS las tablas que referencian venues: pins,
-- experiences, experience_groups, ad_campaigns directo; subscriptions
-- con cuidado especial (ver abajo) porque tiene un índice único parcial
-- (una suscripción activa por venue) que sí puede chocar.
--
-- Segura de correr más de una vez: si no hay duplicados, todos los
-- statements no afectan ninguna fila y el `add constraint` de más abajo
-- usa `if not exists`.

-- 1) FKs simples — sin ninguna constraint única que pueda chocar al
--    reasignar, así que se hace de una.
with survivors as (
  select distinct on (name) id, name
  from public.venues
  order by name, created_at asc, id asc
),
dupes as (
  select v.id as dupe_id, s.id as survivor_id
  from public.venues v
  join survivors s on s.name = v.name
  where v.id <> s.id
)
update public.pins p
set venue_id = d.survivor_id
from dupes d
where p.venue_id = d.dupe_id;

with survivors as (
  select distinct on (name) id, name
  from public.venues
  order by name, created_at asc, id asc
),
dupes as (
  select v.id as dupe_id, s.id as survivor_id
  from public.venues v
  join survivors s on s.name = v.name
  where v.id <> s.id
)
update public.experiences e
set venue_id = d.survivor_id
from dupes d
where e.venue_id = d.dupe_id;

with survivors as (
  select distinct on (name) id, name
  from public.venues
  order by name, created_at asc, id asc
),
dupes as (
  select v.id as dupe_id, s.id as survivor_id
  from public.venues v
  join survivors s on s.name = v.name
  where v.id <> s.id
)
update public.experience_groups eg
set venue_id = d.survivor_id
from dupes d
where eg.venue_id = d.dupe_id;

with survivors as (
  select distinct on (name) id, name
  from public.venues
  order by name, created_at asc, id asc
),
dupes as (
  select v.id as dupe_id, s.id as survivor_id
  from public.venues v
  join survivors s on s.name = v.name
  where v.id <> s.id
)
update public.ad_campaigns ac
set venue_id = d.survivor_id
from dupes d
where ac.venue_id = d.dupe_id;

-- 2) subscriptions — tiene `subscriptions_active_venue_unique` (un
--    venue no puede tener dos suscripciones activas/trialing/past_due
--    a la vez). Si el sobreviviente YA tiene una suscripción en ese
--    estado y el duplicado también, reasignar rompería esa constraint
--    — en ese caso se deja la suscripción del duplicado tal cual está
--    (no se pierde, solo sigue apuntando al venue duplicado, que por
--    eso mismo no se va a borrar en el paso 3). Es el único caso donde
--    esta limpieza no deja todo 100% resuelto solo — si pasa, va a
--    quedar un venue "huérfano" con nombre repetido para revisar a
--    mano (ver query de verificación al final del archivo).
with survivors as (
  select distinct on (name) id, name
  from public.venues
  order by name, created_at asc, id asc
),
dupes as (
  select v.id as dupe_id, s.id as survivor_id
  from public.venues v
  join survivors s on s.name = v.name
  where v.id <> s.id
)
update public.subscriptions s
set venue_id = d.survivor_id
from dupes d
where s.venue_id = d.dupe_id
  and not (
    s.status in ('active', 'trialing', 'past_due')
    and exists (
      select 1 from public.subscriptions s2
      where s2.venue_id = d.survivor_id
        and s2.status in ('active', 'trialing', 'past_due')
    )
  );

-- 3) Borrar venues duplicados — solo los que ya quedaron sin NADA
--    apuntándoles. Si algo no se pudo reasignar (el caso de
--    subscriptions de arriba), ese venue puntual se deja intacto en
--    vez de arriesgar perder historial de facturación.
with survivors as (
  select distinct on (name) id, name
  from public.venues
  order by name, created_at asc, id asc
)
delete from public.venues v
using survivors s
where s.name = v.name
  and v.id <> s.id
  and not exists (select 1 from public.pins p where p.venue_id = v.id)
  and not exists (select 1 from public.subscriptions sub where sub.venue_id = v.id)
  and not exists (select 1 from public.experiences e where e.venue_id = v.id)
  and not exists (select 1 from public.experience_groups eg where eg.venue_id = v.id)
  and not exists (select 1 from public.ad_campaigns ac where ac.venue_id = v.id);

-- 4) Constraint único retroactivo — `setup.sql`/`reset.sql` ya lo
--    declaran inline para instalaciones nuevas; esto lo agrega a bases
--    ya existentes ahora que (3) garantiza que no quedan nombres
--    duplicados que lo bloqueen (salvo el caso raro de (2), que de
--    existir hace fallar este ALTER a propósito — mejor que fallar acá
--    y avisar, a que la deuda técnica original vuelva a colarse sin
--    que nadie se entere).
alter table public.venues drop constraint if exists venues_name_unique;
alter table public.venues add constraint venues_name_unique unique (name);

-- Verificación manual opcional: si esta query devuelve filas después de
-- correr la migración, es el caso raro de (2) — dos venues con el mismo
-- nombre que quedaron con suscripciones activas en paralelo. Revisar a
-- mano cuál merece quedar activa antes de fusionarlos.
--
-- select name, count(*) from public.venues group by name having count(*) > 1;
