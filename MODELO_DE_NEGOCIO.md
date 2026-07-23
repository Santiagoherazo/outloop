# Modelo de negocio → implementación

> Este documento traduce `Outloop_Modelo_de_Negocio.docx` (el informe de estrategia) a piezas concretas
> del código, y deja explícito qué está construido, qué es solo esquema/placeholder, y qué falta.
> Actualízalo cada vez que una capa pase de fase (ver §4 del informe original).

## Principio rector

Nunca se cobra por acceso a otras personas. Se cobra por lo que Outloop organiza, cura o construye
activamente. Esto se refleja en el código así: **no existe** ningún plan ni suscripción para "crear un
pin", "unirse a un pin" ni el emparejamiento aleatorio — a propósito. Si en algún momento aparece un plan
o toggle que cobre por eso, es un bug de producto, no un detalle de implementación.

## Capas y su estado real

| Capa (informe) | Estado | Dónde vive en el código |
| --- | --- | --- |
| Planes P2P | ✅ Gratis, ya existe | `pins` (tabla), sin ningún plan asociado — a propósito |
| Emparejamiento aleatorio | ⏳ No construido, siempre gratis | Módulo `random_matching` registrado en `/modules` (apagado) como placeholder; falta diseñar el algoritmo (horario/zona/afinidad) — ver "Próximos pasos" del informe |
| Interacciones (Rutas y Mini Battles) | ⏳ Billing listo, feature de producto no construida | Módulo `interactions` en `/modules` — su `config` trae `free_trial_days` y `zones.<ciudad>.billing_enabled` para poder prender el cobro ciudad por ciudad **sin migraciones** (las claves de `zones` deben coincidir con `cities.key`, ver tabla `cities` §"carga del mapa por ciudad"). Planes `interactions_trial` / `interactions_pro` en `/billing`. Falta: la estructura de datos de Rutas + su conexión con Gamificación (ver informe §7) |
| Experiences curadas | ✅ Billing y CRUD listos | Tablas `experiences` / `experience_bookings`, admin en `/experiences` (crear evento, ver cupos ocupados, registrar reservas manuales) |
| Puntos seguros / aliados (B2B) | ✅ Billing listo, cobro manual | Planes `venue_ruta_destino`, `venue_experience_host`, `venue_comision_reservas` en `/billing` (el último con `commission_pct`, no precio fijo) |
| Publicidad (aliados verificados) | ✅ Construido | Módulo `advertising` en `/modules` (`config.rotation_every` controla cada cuántos pins orgánicos se intercala una tarjeta patrocinada, sin migración). Plan `venue_feed_patrocinado` en `/billing`. Tabla `ad_campaigns` — exclusiva para `venues` ya verificados, a propósito NO abierta a marcas externas. UI: `SponsoredCard` intercalada en el feed vía `useAdCampaigns` / `interleaveSponsored`, siempre oculta si el usuario tiene VIP activo |
| VIP (usuario) | ✅ Plan sembrado y beneficios conectados | Plan `user_vip_monthly` (`tier = 'pro'`) en `/billing`. Conectado en código: feed sin publicidad, pin destacado gratis para el creador (`pins.featured_until` + trigger `enforce_pin_feature_requires_vip`, valida VIP en el servidor — ver `2026-vip-perks.sql`), e icebreaker sin cooldown por usuario (`api/icebreaker/route.ts`). **Sigue pendiente:** filtros de búsqueda avanzados, acceso anticipado a Experiences, insignia visible y stats de actividad — listados en el plan pero sin producto todavía |
| Consentimiento de responsabilidad | ✅ Construido (crear/unirse a pin) | Tabla `plan_liability_acceptances`, versionada por `LIABILITY_VERSION` (`lib/legal.ts`) y auditable (solo insert, nunca update/delete). Bloqueado a nivel de servidor: `enforce_liability_consent_on_pin_create` y `enforce_liability_consent_on_pin_join` (triggers `before insert`) rechazan el insert de `pins`/`pin_members` si no existe la fila de consentimiento — ver `supabase/migrations/setup.sql` (o `reset.sql`), sección "CONSENTIMIENTO DE RESPONSABILIDAD". La fila de consentimiento se crea junto con el pin en una sola transacción vía la función `create_pin_with_consent` (RPC), no con inserts separados desde el cliente. En UI: `<LiabilityConsent />` en `NewPinForm` y en el flujo de unirse, con el botón deshabilitado hasta marcar el checkbox. **Texto legal placeholder, sin revisión de abogado — no lanzar así.** Emparejamiento aleatorio y Rutas no existen en código todavía, así que no tienen este enforcement conectado; deben seguir el mismo patrón cuando se construyan |

## Por qué la arquitectura permite pivotar rápido

Tres "palancas" configurables desde el panel admin, sin tocar código ni correr migraciones para casi
cualquier ajuste de negocio:

1. **`/modules`** — prende/apaga cualquier función y edita su `config` (por campos con toggles, o JSON
   crudo para estructuras más finas como `zones`). Así se activa el cobro de Interacciones ciudad por
   ciudad, sin nueva migración.
2. **`/billing`** — los planes (precio, período, features, a quién aplican) se crean/editan/desactivan
   en caliente. Cambiar un precio, lanzar un plan nuevo o retirar uno no requiere deploy.
3. **`/experiences`** — cada evento piloto se publica y ajusta desde el admin (precio individual/grupal,
   cupo, formato) sin código.

Cuando una capa nueva necesite folder-propio (como Interacciones cuando exista Rutas de verdad), el
patrón a seguir es el mismo que ya usan `billing`, `releases` y `experiences`: dominio (`packages/domain`)
→ casos de uso (`application/`) → repositorio Supabase (`infrastructure/`) → página admin. Así cualquier
pivote de negocio nuevo se puede montar en horas, no días.

## Pendientes explícitos (no incluidos en esta entrega)

- Algoritmo y estructura de datos de Emparejamiento aleatorio y Rutas — cuando se construyan, deben
  conectar el mismo patrón de consentimiento de responsabilidad (acción + `legal_version` + trigger
  `before insert`), incluyendo la confirmación por parada individual acordada para Rutas.
- Reemplazar el texto placeholder de `apps/outloop-app/src/lib/legal.ts` por uno revisado por un
  abogado local — requisito antes de lanzar cualquier capa paga, el enforcement técnico ya existe.
- Integración real de pasarela de pago (Stripe/Wompi/ePayco) — hoy todo el cobro es manual desde el
  admin; el esquema (`payment_method`, `external_reference`) ya está listo para conectarla sin
  volver a migrar.
- Conectar los beneficios de VIP que hoy solo existen como texto del plan, no en producto: filtros de
  búsqueda avanzados, acceso anticipado a Experiences, insignia visible en el perfil, stats de
  actividad. (Pin destacado gratis para VIP e icebreaker sin cooldown por usuario ya quedaron
  conectados — ver `2026-vip-perks.sql`.)
- Compra suelta de `pin_destacado` para usuarios SIN VIP — depende de la integración real de pasarela
  de pago; hoy solo el camino gratis para VIP está conectado (`useFeaturePin`).
- Flujo de cambio de plan (cancelar el actual + activar el nuevo en la misma transacción, sin
  prorrateo) — hoy el índice único de `subscriptions` ya lo permite a nivel de datos, pero falta el
  caso de uso/UI que lo ejecute en un solo paso.
