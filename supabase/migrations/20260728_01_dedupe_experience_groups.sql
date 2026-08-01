-- ══════════════════════════════════════════════════════════════════
-- ⚠️  FUSIONADO EN reset.sql — este archivo ya NO hace falta correrlo
-- por separado. Su contenido quedó incorporado dentro de reset.sql,
-- justo antes del seed correspondiente, para que reset.sql sea
-- autocontenido y no dependa de acordarse de correr parches sueltos
-- en orden. Se deja este archivo solo como referencia histórica.
-- ══════════════════════════════════════════════════════════════════

-- ══════════════════════════════════════════════════════════════════
-- Limpieza de duplicados en experience_groups
-- ══════════════════════════════════════════════════════════════════
-- Causa raíz (ver setup.sql / reset.sql, ya corregidos): el seed de
-- "Running Club El Poblado" y "Club de conversación en inglés" usaba
-- `on conflict do nothing`, pero la tabla nunca tuvo un índice único
-- sobre (title, venue_id) — solo `id`, que siempre es un uuid nuevo.
-- Como no había ninguna constraint con la que "chocar", cada re-corrida
-- del seed (reset de dev, CI, docker-compose) insertaba una fila nueva
-- con el mismo título/horario/precio. Esta migración es un cleanup
-- de una sola vez para lo que ya haya quedado duplicado en la base;
-- el seed ya no vuelve a generar más duplicados de acá en adelante.
--
-- Estrategia:
--   1. Definir el "sobreviviente" de cada grupo de duplicados como el
--      más viejo (mismo title + venue_id), por created_at.
--   2. Reasignar las membresías de los duplicados al sobreviviente,
--      salvo que eso violara `group_memberships_active_unique` (un
--      mismo usuario no puede tener dos membresías activas al mismo
--      grupo) — en ese caso la membresía duplicada se descarta, ya
--      que el usuario ya está activo en el grupo sobreviviente.
--   3. Borrar las filas duplicadas de experience_groups. El
--      `on delete cascade` de group_memberships limpia solo cualquier
--      membresía que haya quedado sin reasignar por el punto 2.
--
-- Segura de correr más de una vez: si no hay duplicados, ambos
-- statements no afectan ninguna fila.

with survivors as (
  select distinct on (title, venue_id) id, title, venue_id
  from public.experience_groups
  order by title, venue_id, created_at asc, id asc
),
dupes as (
  select eg.id as dupe_id, s.id as survivor_id
  from public.experience_groups eg
  join survivors s
    on s.title = eg.title
   and s.venue_id is not distinct from eg.venue_id
  where eg.id <> s.id
)
update public.group_memberships gm
set group_id = d.survivor_id
from dupes d
where gm.group_id = d.dupe_id
  and not exists (
    select 1 from public.group_memberships gm2
    where gm2.group_id = d.survivor_id
      and gm2.user_id = gm.user_id
      and gm2.status = 'active'
  );

with survivors as (
  select distinct on (title, venue_id) id, title, venue_id
  from public.experience_groups
  order by title, venue_id, created_at asc, id asc
)
delete from public.experience_groups eg
using survivors s
where s.title = eg.title
  and s.venue_id is not distinct from eg.venue_id
  and eg.id <> s.id;
