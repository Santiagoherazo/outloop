/**
 * Escapa un valor de búsqueda antes de interpolarlo en un string de filtro
 * de PostgREST (los que se arman a mano para pasarle a `.or(...)`).
 *
 * PostgREST usa `,` y `()` como separadores estructurales del filtro, y `%`
 * (además de `_`) como comodines dentro de `ilike`. Si no se escapan, un
 * usuario puede alterar la estructura del filtro que se está armando (p. ej.
 * cerrar la condición actual e inyectar una nueva) o forzar coincidencias no
 * intencionadas con comodines.
 *
 * La forma soportada por PostgREST para incluir literalmente `,` y `()` en
 * un valor es envolverlo en comillas dobles, escapando `\` y `"` con `\`.
 * Los comodines de `ilike` (`%`, `_`) se escapan por separado con `\` (el
 * carácter de escape por defecto de LIKE/ILIKE en Postgres).
 *
 * Uso:
 *   query.or(`display_name.ilike.${toIlikePattern(search)},username.ilike.${toIlikePattern(search)}`)
 */
export function toIlikePattern(rawSearch: string): string {
  const escapedLikeWildcards = rawSearch
    .replace(/\\/g, '\\\\')
    .replace(/%/g, '\\%')
    .replace(/_/g, '\\_')

  const quotedForPostgrest = escapedLikeWildcards
    .replace(/\\/g, '\\\\')
    .replace(/"/g, '\\"')

  return `"%${quotedForPostgrest}%"`
}
