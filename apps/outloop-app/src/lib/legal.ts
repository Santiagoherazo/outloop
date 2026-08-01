/**
 * ⚠️ TEXTO PLACEHOLDER — NO ES TEXTO LEGAL REVISADO.
 *
 * `LIABILITY_VERSION` es lo que se guarda en cada fila de
 * `plan_liability_acceptances` (ver
 * supabase/migrations/setup.sql, tabla plan_liability_acceptances).
 * Súbela cada vez
 * que el texto de abajo cambie de forma material, así queda
 * registrado exactamente qué versión aceptó cada usuario en cada
 * momento — no hay que tocar la base de datos para eso, solo este
 * valor.
 *
 * Antes de lanzar cualquier capa paga (Experiences, Interacciones,
 * publicidad a aliados), este texto debe ser reemplazado por uno
 * revisado por un abogado local — ver MODELO_DE_NEGOCIO.md §5 y el
 * informe de estrategia.
 */
export const LIABILITY_VERSION = 'placeholder-v1'

export const LIABILITY_TEXT_SHORT =
  'Entiendo que este plan lo organizan sus participantes y que asistir es bajo mi propia responsabilidad. Outloop verifica los puntos seguros donde ocurren los planes, pero no supervisa el encuentro en sí.'

export const LIABILITY_TEXT_FULL = [
  'Outloop conecta personas para que organicen planes en puntos seguros verificados. Lo que ocurra durante el plan —incluyendo la interacción entre participantes— es responsabilidad de cada persona que asiste, no de Outloop.',
  'Verificamos que el punto de encuentro sea un aliado real antes de que aparezca en la app. Eso no significa que Outloop supervise, modere o garantice lo que pase durante el plan en sí.',
  'Al crear o unirte a un plan, confirmas que asistes por decisión propia y bajo tu responsabilidad, y que usarás el sentido común habitual al conocer gente nueva en persona.',
]
