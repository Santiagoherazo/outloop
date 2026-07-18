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
| Consentimiento de responsabilidad | ❌ No construido | Requiere su propia migración (registro auditable y versionado por acción, no por cuenta) — bloquea el lanzamiento de cualquier capa paga según el informe §5. Prioridad alta para el próximo sprint |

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

- Algoritmo y estructura de datos de Emparejamiento aleatorio y Rutas.
- Consentimiento de responsabilidad versionado por acción (crear/unirse a plan, emparejarse, confirmar
  parada de ruta) — requiere revisión legal antes de cualquier lanzamiento pago, según el informe.
- Integración real de pasarela de pago (Stripe/Wompi/ePayco) — hoy todo el cobro es manual desde el
  admin; el esquema (`payment_method`, `external_reference`) ya está listo para conectarla sin
  volver a migrar.
