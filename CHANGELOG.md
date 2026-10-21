# Changelog

Todas las versiones notables de Outloop se documentan en este archivo.

El formato sigue [Keep a Changelog](https://keepachangelog.com/es/1.1.0/) y
este proyecto usa Cambio Semántico de Versiones de manera práctica: la app
tiene su propia versión por build (`outloop-app/src/shared/version.ts`), y
acá se registra el contenido de cada entrega.

## [Unreleased]

### Rediseño "Nocturna" y mapa gratuito — 2026-10-21

- **Mapa sin API key:** MapLibre + OpenFreeMap con estilo oscuro recoloreado en runtime; CSP actualizada.
- **Nuevo sistema visual** en `outloop-app` (vidrio, gradiente menta→lila, ember para urgencia, fuentes Outfit/Manrope, íconos en vez de emojis) aplicado a todas las pantallas.
- **Nuevas pantallas:** `/home` ("Ahora"), `pin/[id]/live` ("En vivo" con "Ya llegué") y `pin/[id]/connect/[userId]` (compatibilidad).
- **Tests:** recolor del estilo de mapa y cálculo de compatibilidad.

### Esta entrega — 2026-09-21

Actualización mayor centrada en **seguridad, identidad, cumplimiento legal y
portabilidad de datos**, además de correcciones de bugs reales en RLS y en el
sistema de módulos.

#### Nuevas funcionalidades

- **Verificación de identidad** (módulo `identity_verification`):
  - El usuario sube una selfie y un humano la revisa; al aprobar queda
    verificado (check azul en `profiles.verified`).
  - Verificación por cédula vía proveedor externo (Truora, opcional) con
    firma de webhook verificada con `jose`.
  - Cola de revisión en el panel admin (`/verifications`) con previsualización
    de la selfie, aprobación/rechazo con motivo, y badge de pendientes en el
    sidebar.
  - Bucket privado `identity-verifications` + políticas RLS (solo el dueño
    puede subir a su carpeta; dueño o admin pueden leer).
- **Códigos de respaldo de 2FA**: 10 códigos de un solo uso generados al
  completar el enrolamiento MFA, almacenados solo como hash SHA-256 en
  `mfa_backup_codes`. Flujo de recuperación `/api/mfa/recover` que desactiva
  el 2FA perdido (patrón GitHub/Google), con límite de intentos en BD
  (`mfa_recovery_attempts`) y uso de la Admin API de GoTrue.
- **Recuperación de contraseña**: páginas `/forgot-password` y
  `/reset-password`, con anti-enumeración de cuentas.
- **Portabilidad de datos (GDPR art. 20)**: el usuario descarga todo lo suyo
  en JSON desde `/api/my-data/export` (corre con la sesión del usuario y RLS
  aplicando — defensa en profundidad).
- **Pantalla de Seguridad rediseñada**: credenciales (contraseña/correo),
  verificación de identidad, mis datos/exportar, sesiones activas y zona de
  riesgo (desactivar cuenta).
- **Procesos legales (retention/legal hold)**:
  - Tablas `legal_requests` y `legal_policies`.
  - `legal_hold` en `profiles`: mientras esté activo, ni el dueño de la
    cuenta puede desactivarla — lo exige el trigger de `profiles`.
  - Panel admin `/legal` para registrar solicitudes de autoridades
    (preservación / entrega / emergencia) y proseguir con paginación del
    seguimiento.
  - `/api/legal-export`: exportación completa del usuario con `service_role`
    (incluye datos que el propio usuario no ve), restringida a admins y con
    registro de auditoría en `legal_requests`.
- **Safety check-in** (patrón "Date Check-In" de Tinder): al unirte a un pin
  podés avisar a un amigo aceptado cuándo/dónde/con quién es el plan. Función
  `create_safety_checkin` (security definer que valida membresía + amistad) y
  tabla `safety_checkins`.
- **Moderación más rápida desde el panel**: desde un reporte podés banear o
  desactivar al usuario directamente, y hay una ficha completa por usuario en
  `/users/[id]`.

#### Correcciones

- **Bug de producción (RLS restrictive + 2FA)**: `session_meets_aal_requirement()`
  se aplicaba sin excepción a cada tabla, incluida la de administración. Un
  admin con 2FA activo en su propia cuenta y sesión en `aal1` quedaba
  bloqueado en silencio para cualquier operación (el update afectaba 0 filas
  sin devolver error — "el módulo no se deja apagar"). Ahora los admins
  (`is_admin`) están exentos de ese requisito de `aal2`.
- **`modules` ilegible para usuarios anónimos**: la policy exigía estar
  autenticado, lo que rompía el gating de `/login` y `/register` (esas
  pantallas se ven ANTES de loguearse; `isEnabled()` siempre daba `false`).
  Ahora cualquiera puede leer `modules` (son flags de features, no datos
  sensibles); solo admins escriben.
- **Nuevos módulos seed**: `login`, `register`, `users` y
  `identity_verification` entran en la tabla `modules` — ahora el acceso a
  auth también es apagable.
- **Defensa en profundidad en `SupabaseModuleRepository`**: si un update a un
  módulo afecta 0 filas (posible con policies RESTRICTIVE), ahora la UI
  muestra error en vez de "listo".
- **`useModules` sin sesión**: la query corre siempre; sin `userId` resuelve
  solo el estado global (necesario para auth per-módulo).
- El usuario ya puede desactivar/reactivar SU propia cuenta (antes solo un
  admin podía), salvo que esté bajo `legal_hold`.

#### UI y dependencias

- Paleta del tema oscuro ajustada (`globals.css` de las 3 apps) y nuevos
  colores de categorías/venues coherentes con el tema.
- Atribución del mapa (OSM/CARTO) integrada al tema oscuro — la licencia
  ODbL exige que se conserve.
- `jose` agregado como dependencia de `outloop-app` para validar el JWT del
  webhook de Truora.
- `APP_VERSION` subida a `1.0.1790011844`.

## Antes de este changelog

El historial de consolidación, auditorías de seguridad y decisiones previas
está documentado en `DOCUMENTATION.md`, `SECURITY_AUDIT.md`,
`MODELO_DE_NEGOCIO.md` y `LIMITS.md`.