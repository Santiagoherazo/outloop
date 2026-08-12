# LIMITS.md — Capacidad y límites técnicos de Outloop

**Fecha:** julio 2026. **Metodología:** revisé el código real (qué límites ya existen, cuáles faltan) y busqué los números oficiales vigentes de Supabase y Vercel — no los adiviné de memoria, porque cambian con el tiempo. Todo lo marcado "🔍 verificado en código" lo confirmé leyendo tu repo; todo lo marcado "🌐 fuente externa" depende del plan que tengas contratado y puede cambiar — confírmalo en `supabase.com/pricing` y `vercel.com/docs/limits` antes de tomar una decisión importante con estos números.

---

## Respuesta directa a tus preguntas

| Pregunta | Respuesta corta |
|---|---|
| ¿Cuántos usuarios simultáneos soporta? | **200** (plan Free) o **500** (Pro) conectados a la vez vía Realtime (chat en vivo, ubicación compartida). Sin Realtime, las peticiones normales no tienen ese techo — las limita el plan de Vercel (ver abajo). |
| ¿Cuántas solicitudes soporta? | Con Vercel Hobby: ~100,000 invocaciones de función/mes y 100GB de banda ancha. Cada función tiene 10 segundos para responder (Hobby) o hasta 60s (Pro). |
| ¿Cuántos "outloops" (pines) se pueden crear al mismo tiempo? | **Sin límite hoy** — cualquier usuario puede crear pines uno tras otro sin ningún freno. Esto es un hallazgo real de esta revisión, no una limitación de la infraestructura — está abierto a abuso/spam. Ver sección de hallazgos. |
| ¿Cuánta gente cabe en un solo pin? | Entre **2 y 12** — reforzado a nivel de base de datos (`check` constraint), no se puede saltar ni modificando el cliente. |
| ¿Cuántos pines se muestran en el mapa a la vez? | **50** — el mapa solo trae los primeros 50 pines activos por consulta. Si hay más de 50 activos en un momento dado, el resto no aparece hasta que alguno expire. |

---

## 1. Límites que ya existen en tu código (🔍 verificado)

| Qué | Límite | Dónde |
|---|---|---|
| Miembros por pin | 2–12 | `pins.max_members check (between 2 and 12)` — DB |
| Pines mostrados en el mapa | 50 por consulta | `usePins.ts` (`.limit(50)`) |
| Mensajes directos cargados | 200 más recientes por conversación | `useDirectMessages.ts` |
| Notificaciones/badges cargados | 100 | `useDirectMessages.ts` |
| Icebreaker con IA por pin | 1 cada 10 minutos | `api/icebreaker/route.ts` — ⚠️ en memoria, no confiable en serverless (ver `SECURITY_AUDIT.md`) |
| Tamaño de avatar | 5MB, solo JPG/PNG/WEBP | Validado en cliente + en el bucket de Storage |
| Tamaño de foto/video de story | 30MB, JPG/PNG/WEBP/MP4/MOV | Validado en cliente + en el bucket de Storage |
| Tamaño de media en chat directo | 15MB, incluye audio | Validado en cliente + en el bucket de Storage |
| Resultados de búsqueda de usuarios (admin) | 10 por búsqueda | `SupabaseAdminRepository.searchUsers` |
| Paginación en panel admin | 25 por página | `users`/`pins`/`venues` en `outloop-admin` |

## 2. Límites que NO existen hoy (hallazgos de esta revisión — abiertos a abuso)

Ninguno de estos rompe nada ahora mismo, pero son la puerta de entrada más obvia para spam o abuso si la app crece. No los toqué sin confirmarte, igual que hice antes con el CORS wildcard — son decisiones de producto (¿cuál es el número correcto?), no bugs con una respuesta única.

| Qué le falta límite | Riesgo concreto |
|---|---|
| **Crear pines** | Un usuario puede crear pines sin parar, uno tras otro. Podría llenar el mapa de spam. |
| **Enviar mensajes** (chat directo y grupal) | Sin cooldown — se puede floodear un chat completo con cientos de mensajes por segundo. |
| **Solicitudes de amistad** | Un usuario puede mandar solicitudes a cientos de personas seguidas (vector de spam/acoso). |
| **Reportes** (`reports` table) | Un usuario puede reportar a otro usuario repetidamente sin límite — podría usarse para acosar en vez de moderar. |
| **Stories por día** | Sin tope — solo expiran a las 24h, pero se pueden publicar decenas el mismo día. |
| **Tickets de soporte** (nuevo — `support_tickets`) | Un usuario puede crear tickets sin parar desde `(main)/support`. Sin límite ni de cantidad ni de tiempo entre uno y otro. |

**Recomendación concreta si quieres que las agregue:** un rate limit simple a nivel de base de datos (ej. "máximo 5 pines activos por usuario a la vez", "máximo 1 solicitud de amistad cada 10 segundos al mismo destinatario") es fácil de sumar como constraint o trigger, siguiendo el mismo patrón que ya usamos para `protect_last_admin`. Dime los números que tengan sentido para tu producto y los implemento y pruebo igual que el resto del sistema.

## 3. Límites de infraestructura (🌐 dependen de tu plan — confirmar antes de decidir)

### Supabase

| | Free | Pro ($25/mes) |
|---|---|---|
| Tamaño de base de datos | 500 MB | 8 GB incluidos |
| Almacenamiento (Storage) | 1 GB | 100 GB incluidos |
| Conexiones directas a Postgres | 60 | más, vía pooler |
| Conexiones vía pooler | 200 | más |
| Conexiones Realtime simultáneas | **200** | **500** |
| Mensajes Realtime/mes | 2 millones | 5 millones |
| Usuarios activos mensuales (auth) | 50,000 | 100,000 |
| Invocaciones de Edge Functions/mes | 500,000 | más |
| Backups automáticos | ❌ No hay | ✅ Diarios |
| Pausa por inactividad | Sí, a los 7 días sin uso | No pausa |

**Lo que más te va a afectar en Free si el proyecto ya es real:** la pausa automática a los 7 días de inactividad (si nadie usa la app una semana, queda offline hasta que la reactives a mano) y la ausencia de backups automáticos — dado que ya hay datos reales de usuarios, esto es lo primero que yo movería a Pro, incluso antes de preocuparte por el límite de conexiones.

### Vercel

| | Hobby (gratis) | Pro ($20/mes/asiento) |
|---|---|---|
| Uso comercial | ❌ **No permitido** (solo proyectos personales) | ✅ Permitido |
| Ancho de banda | 100 GB/mes | 1 TB incluido |
| Duración máx. por función | 10s | 60s (hasta 300s con Fluid Compute) |
| Tamaño máx. del body de una request | 4.5 MB (no aplica a las fotos — suben directo a Supabase Storage, no pasan por una función de Vercel) | 4.5 MB |
| Build concurrente | 1 a la vez | Varios en paralelo |
| Colaboradores en el equipo | 1 | Varios |

**⚠️ Esto es importante y no es solo un tema de capacidad:** los términos de servicio de Vercel **prohíben uso comercial en el plan Hobby** — el momento en que Outloop genere ingresos, tenga usuarios pagos, o simplemente deje de ser un proyecto personal, técnicamente necesitas Pro para cumplir sus términos, no solo por los límites técnicos.

---

## 4. Lo que no pude medir directamente

No puedo hacer una prueba de carga real contra tu proyecto de Supabase/Vercel desde este sandbox (no tengo tus credenciales de producción, y tampoco sería buena idea probar carga contra un proyecto real sin que lo sepas de antemano). Los números de esta sección son los límites *documentados* por cada plataforma, no una medición empírica de cuánta carga aguanta tu esquema específico bajo tráfico real. Si quieres un número más preciso ("con mi Postgres actual, ¿cuántas queries por segundo aguanta el mapa?"), lo ideal es correr una prueba de carga controlada (ej. con `k6` o `autocannon`) contra un ambiente de staging — puedo ayudarte a armar ese script si te interesa.

---

## 5. Resumen — qué revisar primero si el proyecto crece

1. **Corto plazo, gratis:** agregar límites de código a creación de pines / mensajes / solicitudes de amistad (sección 2) — cierra el vector de abuso más obvio sin gastar un peso.
2. **Cuando tengas usuarios reales usando la app en producción:** mover Supabase a Pro — por los backups y la pausa automática, no solo por capacidad.
3. **El día que el proyecto genere ingresos o deje de ser personal:** mover Vercel a Pro — es un requisito de sus términos de servicio, no una opción de rendimiento.
