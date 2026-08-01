-- ══════════════════════════════════════════════════════════════════
-- ⚠️  FUSIONADO EN reset.sql — este archivo ya NO hace falta correrlo
-- por separado. Su contenido quedó incorporado dentro de reset.sql,
-- justo antes del seed correspondiente, para que reset.sql sea
-- autocontenido y no dependa de acordarse de correr parches sueltos
-- en orden. Se deja este archivo solo como referencia histórica.
-- ══════════════════════════════════════════════════════════════════

-- ══════════════════════════════════════════════════════════════════
-- Limpieza de duplicados en experiences
-- ══════════════════════════════════════════════════════════════════
-- Misma causa raíz que 20260728_dedupe_experience_groups.sql, pero acá
-- en `experiences` (ver setup.sql / reset.sql, ya corregidos): el seed
-- de "Trivia de viernes" y "Cena temática" usaba `on conflict do
-- nothing` sin que la tabla tuviera ningún índice único sobre
-- (title, venue_id) — solo `id`, siempre un uuid nuevo. Cada
-- re-corrida del seed insertaba una fila duplicada nueva. Este es el
-- cleanup de una sola vez para lo que ya haya quedado duplicado.
--
-- A diferencia de experience_groups, acá NO hace falta lógica especial
-- de "saltar si generaría conflicto": `experience_bookings` no tiene
-- ningún índice único (una persona puede reservar cupo individual y
-- grupal, o varias veces), así que reasignar todas las reservas de los
-- duplicados al sobreviviente es directo.
--
-- Nota: `starts_at`/`ends_at` en este seed se calculan en base a
-- `now()` en el momento de la inserción ("en 7 días", "en 14 días"),
-- así que el sobreviviente que se conserva (el más viejo) puede haber
-- quedado con una fecha ya vieja/pasada según cuándo se corrió el seed
-- por primera vez — el comentario original del seed ya avisa "ajusta
-- fechas/precios reales antes de producción", así que corresponde
-- revisar `starts_at` a mano después de correr esta limpieza.
--
-- Segura de correr más de una vez: si no hay duplicados, ambos
-- statements no afectan ninguna fila.

with survivors as (
  select distinct on (title, venue_id) id, title, venue_id
  from public.experiences
  order by title, venue_id, created_at asc, id asc
),
dupes as (
  select e.id as dupe_id, s.id as survivor_id
  from public.experiences e
  join survivors s
    on s.title = e.title
   and s.venue_id is not distinct from e.venue_id
  where e.id <> s.id
)
update public.experience_bookings eb
set experience_id = d.survivor_id
from dupes d
where eb.experience_id = d.dupe_id;

with survivors as (
  select distinct on (title, venue_id) id, title, venue_id
  from public.experiences
  order by title, venue_id, created_at asc, id asc
)
delete from public.experiences e
using survivors s
where s.title = e.title
  and s.venue_id is not distinct from e.venue_id
  and e.id <> s.id;
