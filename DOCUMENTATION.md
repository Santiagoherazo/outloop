# Outloop — Documentación del proyecto

> Para el modelo de negocio (qué se cobra, qué es gratis, y qué tan construida está cada capa) ver
> **[`MODELO_DE_NEGOCIO.md`](./MODELO_DE_NEGOCIO.md)**. Este documento (`DOCUMENTATION.md`) es sobre
> arquitectura técnica.

> El código fuente (`apps/*/src`, `packages/*/src`) se dejó intencionalmente **sin comentarios inline** — toda la explicación de qué hace cada pieza y por qué vive en este documento, no dispersa en el código. Los archivos de infraestructura (`supabase/migrations/*.sql`, `Dockerfile.dev`, `docker-compose.yml`) sí conservan sus comentarios, porque ahí documentan decisiones no obvias del propio esquema/infraestructura.

## 0. Origen de esta versión — consolidación de los 4 zips

Este repo es el resultado de reconciliar 4 entregas previas que habían divergido entre sí. Resumen de qué traía cada una y qué se tomó de dónde:

| Zip | Qué era | Qué se tomó de acá |
|---|---|---|
| `outloop.zip` (`outloop-fixed`) | Versión **legacy**, previa al monorepo: una sola app Next.js con build de Android/iOS vía Capacitor. Arquitectura de una sola audiencia, superada por el monorepo de 3 apps. | Nada — se dejó fuera por estar completamente superada; se documenta acá solo como referencia histórica. |
| `outloop-monorepo-fixed__1_.zip` | La rama con **más pruebas y documentación** (174 tests, `LIMITS.md`, `DOCUMENTATION.md` más completa), pero con las migraciones **fragmentadas**: `setup.sql`/`diagnostico.sql`/`reset.sql` en una versión más vieja, más 4 archivos incrementales sueltos (`20260704_fix_profile_privilege_escalation.sql`, `20260705_module_system.sql`, `20260707_admin_management.sql`, `20260707_storage_policies.sql`) y sin `grant-first-admin.sql`. | Los 3 archivos de test que no existían en las otras ramas (`utils.test.ts`, `errors.test.ts`, `misc.test.tsx`) y `LIMITS.md`. |
| `outloop-monorepo-fixed0.zip` | Rama con las migraciones **ya consolidadas** en 4 archivos (`setup.sql`, `diagnostico.sql`, `reset.sql`, `grant-first-admin.sql` — los 4 incrementales de arriba ya fusionados dentro de `setup.sql`/`reset.sql`) y la iteración de UI **más reciente** en `outloop-admin` (navegación reestructurada con `AdminTopbar`, `nav.ts`, `useCurrentAdmin.ts`) y ajustes finales en los componentes ya rediseñados de `outloop-app`. | **Base de este repo**: todo el código de las 3 apps, `packages/*`, y las migraciones consolidadas. |
| `outloop-monorepo-redesign.zip` | Mismas migraciones consolidadas que `fixed0` (archivos idénticos byte a byte), pero una iteración de UI intermedia — el mismo rediseño a tema oscuro de `outloop-app`, previo a los últimos ajustes de `fixed0`. | Nada adicional — todo lo que aportaba ya estaba incluido (y superado) en `fixed0`. |

**Qué se corrigió al consolidar (no era solo copiar y pegar):**
- `Button.test.tsx` (ya existía en `fixed0`) verificaba clases de un tema claro (`bg-teal-600`, `bg-red-500`) que ya no existían tras el rediseño a tema oscuro — corregido a `bg-brand-500`/`bg-live-500`.
- Los 3 tests importados de `fixed__1_` (`misc.test.tsx`) también verificaban colores del tema claro (`bg-zinc-100`, `.bg-black\/40`) — corregidos a los del tema oscuro (`bg-ink-800`, `.bg-black\/60`).
- `profile/page.tsx` tenía un error real de TypeScript (`Parameter 's' implicitly has an 'any' type`) que ninguna de las 4 ramas había detectado porque nadie había corrido `type-check` después del último cambio en ese archivo — corregido tipando explícitamente el callback con `Story`.
- Verificado de punta a punta después de la consolidación: `npm install` limpio desde la raíz, `type-check` de las 5 unidades, **174/174 tests**, y `next build` de producción de las 3 apps — todo pasando.

## 0-bis. Segunda ronda de consolidación — 2 zips más

Después de la consolidación de arriba llegaron 2 entregas más:

| Zip | Qué era | Qué se tomó de acá |
|---|---|---|
| `outloop-monorepo-fixed__2_.zip` | Duplicado exacto (0 bytes de diferencia) de `outloop-monorepo-fixed__1_.zip`. | Nada — ya estaba absorbido en la ronda anterior. |
| `outloop-monorepo-features.zip` | Rama construida sobre la base de `redesign` (UI intermedia, con `AdminSidebar` en vez de `AdminTopbar`) que agregó 4 capacidades nuevas que no existían en ninguna rama anterior: verificación en dos pasos (MFA/TOTP), un sistema de tickets de soporte (usuario + panel admin), venues visibles como marcadores en el mapa, y una página de privacidad/datos. | Las 4 capacidades completas, **reimplementadas sobre la UI más reciente** (la de este repo, no la de `redesign`) para no perder el trabajo de navegación ya hecho. |

**Qué se hizo exactamente (no fue copiar y pegar, la UI base había cambiado):**
- `useMFA.ts`, `useSupport.ts`, `useVenues.ts` — hooks copiados tal cual, eran independientes de la UI.
- `/security`, `/support`, `/privacy` (usuario) y `/support` (admin) — páginas nuevas, portadas sin cambios de fondo.
- `/login` — se reescribió el flujo para incorporar el segundo paso de verificación (challenge TOTP) manteniendo la estructura de este repo (más simple que la de `features`), en vez de usar la versión de `features` que estaba montada sobre un diseño de login ya superado.
- `/map` y `MapView.tsx` — se agregó la capa de marcadores de venues (con badge de categoría, descuento y popup) sin tocar el resto del componente, que en este repo ya difiere de `features` en el estilo del mapa (tiles claros vs. oscuros — se mantuvo el criterio de este repo).
- `/profile` — se agregó la tarjeta de accesos a Seguridad / Soporte / Privacidad reutilizando el layout ya existente (que en este repo incluye la grilla de historias, ausente en `features`).
- `types/index.ts` — se agregaron `VenueCategory`, `SupportTicketType/Status` y `SupportTicket`; el `Venue` viejo (más simple) y el nuevo se **fusionaron en una sola interfaz** — había quedado un tipo `Venue` duplicado sin usar en el repo base, y declarar dos interfaces con el mismo nombre pero campos incompatibles rompía el type-check (`category: string` vs `category: VenueCategory`).
- `apps/outloop-admin/src/shared/constants/nav.ts` — se agregó el ítem "Soporte"; el `AdminSidebar.tsx` de este repo ya lee el menú desde acá dinámicamente, así que no hubo que tocar ese componente (a diferencia de `features`, que sí lo hacía porque su base todavía tenía el menú hardcodeado).
- `apps/outloop-admin/src/app/support/layout.tsx` — reescrito para envolver con `AdminSidebar` + `AdminTopbar`, el patrón real de este repo (el de `features` solo tenía `AdminSidebar`, porque `AdminTopbar` no existía en su rama base).
- **SQL**: la migración suelta `20260709_support_tickets.sql` de `features` (tabla `support_tickets`, RLS, policies, seed del módulo `support`) se **fusionó dentro de `setup.sql` y `reset.sql`** como sección 11, y se agregó el bloque 23 y se actualizaron los conteos esperados (16→17 tablas, 42→46 policies, 9→10 módulos) en `diagnostico.sql` — siguiendo la misma convención de los 4 archivos únicos que ya tenía este repo. El archivo incremental suelto **no se dejó** en `supabase/migrations/`.

**Verificación de punta a punta después de esta segunda consolidación:**
- `npm install` limpio desde la raíz (675 paquetes).
- `tsc --noEmit` de `outloop-app` y `outloop-admin`: sin errores (se encontraron y corrigieron 2 errores reales de tipos al fusionar `types/index.ts` y `MapView.tsx`, ver arriba).
- **174/174 tests pasando** (mismos de antes — la rama `features` no traía tests nuevos para sus 4 capacidades; queda como pendiente, ver sección 14).
- `next build` de producción de `outloop-app`: compila y genera `/security`, `/support`, `/privacy` correctamente.
- `next build` de producción de `outloop-admin`: compila y genera `/support` correctamente (probado con credenciales Supabase de prueba, ya que el build de Next necesita las env vars presentes aunque sean dummy).

---

## 1. Qué es Outloop

Una red social basada en geolocalización: los usuarios crean "pines" (encuentros/planes) en un mapa, otros se unen, chatean, y el sistema genera un icebreaker con IA para romper el hielo entre desconocidos. Además de la app de usuarios, hay un panel de administración interno y un portal para los negocios/venues que aparecen en el mapa.

## 2. Arquitectura general

Monorepo con **npm workspaces + Turborepo**, 3 aplicaciones Next.js independientes y 2 paquetes compartidos:

```
outloop-monorepo/
├── apps/
│   ├── outloop-app/       → app de usuarios finales     (público general)
│   ├── outloop-admin/     → panel de administración      (staff interno)
│   └── outloop-venues/    → portal de negocios            (dueños de venues)
├── packages/
│   ├── domain/            → entidades, value objects, puertos (lógica de negocio pura, sin framework)
│   └── ui/                → componentes visuales compartidos (Button, Modal, Avatar…)
├── supabase/
│   ├── migrations/        → schema, RLS, triggers, seeds (ver sección 6)
│   └── functions/         → Edge Functions (Deno) — ej. expirar pines vencidos
├── Dockerfile.dev / docker-compose.yml   → entorno de desarrollo local (ver sección 8)
└── SECURITY_AUDIT.md      → hallazgos y fixes de la auditoría de seguridad
```

**Por qué 3 apps separadas y no una sola**: usuarios finales, staff de Outloop y dueños de negocios son 3 audiencias con permisos, flujos de auth y superficies de ataque completamente distintas. Cada una se despliega como un proyecto de Vercel independiente, con su propio dominio. Ver sección 9 para el detalle de por qué esto importa a nivel de seguridad y despliegue.

**Qué comparten `packages/domain` y `packages/ui`**: reglas de negocio y componentes visuales, para no duplicar código entre las 3 apps. No son servicios ni se despliegan — se compilan como parte del build de cada app que los importa (`@outloop/domain`, `@outloop/ui`).

**Patrón de capas dentro de cada app** (cuando el módulo lo amerita, ej. `onboarding`, `users`, `dashboard`, `venues`):

```
modules/<feature>/
├── application/     → casos de uso (orquestan reglas de negocio, sin saber de Supabase)
├── infrastructure/  → adaptadores concretos (ej. SupabaseUserRepository implementa IUserRepository)
└── ui/ (opcional)   → estado de UI específico del módulo (ej. store de Zustand)
```

La idea: `application/index.ts` depende de una *interfaz* (`IUserRepository`, definida en `packages/domain/src/ports`), nunca de Supabase directamente. Eso es lo que permite testear los casos de uso con un mock del repositorio (ver los `__tests__` junto a cada `application/index.ts`), y cambiar de backend sin tocar la lógica de negocio.

---

## 3. `packages/domain` — referencia

### Entidades (`src/entities/index.ts`)
| Clase | Representa |
|---|---|
| `User` | Un usuario: perfil, verificación, estado Pro, ban, onboarding |
| `Pin` | Un plan/encuentro geolocalizado con categoría, capacidad, expiración |
| `Venue` | Un negocio/lugar (bar, café, restaurante) con partner tier |

### Value Objects (`src/value-objects/index.ts`)
| Clase / const | Para qué sirve |
|---|---|
| `PinCategory` / `PIN_CATEGORIES` | Categorías válidas de un pin (valida contra una lista cerrada) |
| `PinStatus` / `PIN_STATUSES` | Estados válidos: `active`, `full`, `expired`, `cancelled` |
| `CompatibilityScore` | Calcula qué tan compatibles son dos usuarios (para sugerencias) |
| `Coordinates` | Latitud/longitud con validación de rango |
| `UserGoal` / `USER_GOALS` | Objetivo del usuario en la app: `networking`, `friends`, `experiences`, `romantic` |

### Errores de dominio (`src/errors/index.ts`)
Jerarquía para distinguir el tipo de fallo de negocio y mapearlo al status HTTP/UI correcto: `NotFoundError`, `UnauthorizedError`, `ValidationError`, `ConflictError`, `BusinessRuleError` — todas heredan de `DomainError`.

### Puertos (`src/ports/index.ts`)
Interfaces que la capa `application` de cada app usa sin saber la implementación real:
`IUserRepository`, `IPinRepository`, `IVenueRepository`, `IAIService` (Gemini), `IEmailService`, `IPushService`, `IStorageService`, `IMetricsRepository`, `IAuthService`, más los tipos `PaginationOptions`/`PaginatedResult<T>` usados en listados paginados (ej. tabla de usuarios en admin).

> **Nota de la auditoría de seguridad:** `IUserRepository.update()` tenía `homeCountry: string`, inconsistente con `User` (que lo modela como `string | null`) — ya corregido (ver `SECURITY_AUDIT.md`, no listado ahí pero corregido en la misma sesión de fixes de TypeScript previa).

---

## 4. `packages/ui` — referencia

| Componente | Props relevantes |
|---|---|
| `Button` | `variant` (primary/secondary/ghost/danger), `size` (sm/md/lg), `loading`, `fullWidth` |
| `Avatar`, `Badge`, `Input`, `Spinner`, `EmptyState`, `Modal`, `Countdown` | componentes de soporte, ver `src/components/index.tsx` |
| `cn` | helper para combinar clases de Tailwind condicionalmente |

> **Importante:** `outloop-app` tiene su **propio** `Button` local en `src/components/ui/Button.tsx`, independiente del de `@outloop/ui` — son dos componentes distintos con el mismo nombre (14 archivos de `outloop-app` usan el local). Si vas a tocar estilos de botón, confirma primero cuál de los dos estás editando.

---

## 5. Las 3 apps

### 5.1 `outloop-app` (usuarios finales)

**Rutas principales:**
- `(auth)/login`, `(auth)/signup`, `auth/callback` — flujo de autenticación. El `redirectTo` del login con Google usa `NEXT_PUBLIC_APP_URL` (no `location.origin`) para que el redirect de Supabase siempre apunte al dominio canónico, sin importar desde qué URL haya entrado la persona — ver hallazgo en `SECURITY_AUDIT.md` si necesitas el detalle de por qué.
- `(onboarding)/step-1` a `step-4` — flujo de registro de perfil nuevo.
- `(main)/map` — mapa principal con los pines activos.
- `(main)/pin/[id]` — detalle de un pin, chat grupal, icebreaker con IA.
- `(main)/friends`, `(main)/friends/chat/[friendId]` — lista de amigos y chat directo.
- `(main)/profile`, `(main)/profile/[id]` — perfil propio y de terceros.
- `(main)/security` — activar/desactivar verificación en dos pasos (MFA/TOTP vía Supabase Auth).
- `(main)/support` — enviar un ticket de soporte/sugerencia y ver el estado de los propios.
- `(main)/privacy` — privacidad y datos de la cuenta.
- `api/icebreaker` — único endpoint API del monorepo; genera un mensaje de icebreaker vía Gemini para el chat grupal de un pin (ver detalle de seguridad en `SECURITY_AUDIT.md`).

**Módulo con capas:** `modules/onboarding` (`application/index.ts` = caso de uso `CompleteOnboarding`, `infrastructure/SupabaseUserRepository.ts` = adaptador).

**Hooks clave (`lib/hooks/`):** `useAuth`, `useChat`, `useDirectMessages`, `useFriendLocations`, `useFriends`, `useGeolocation`, `usePins`, `useStories`, `useMFA`, `useSupport`, `useVenues` — encapsulan las suscripciones realtime de Supabase y la lógica de fetching por feature. `useFriendLocations.ts` exporta `useAutoShareLocation` (watch continuo de GPS) — ya conectado en `friends/page.tsx`; antes existía pero nunca se invocaba, así que compartir ubicación quedaba congelado en un solo snapshot (ver `SECURITY_AUDIT.md`).

> ✅ **Corregido en la verificación exhaustiva:** `CompleteOnboarding.execute` validaba el formato del username con una regex antes de normalizarlo (lowercase + trim), así que un username válido en mayúsculas se rechazaba en vez de normalizarse. Ya se normaliza una sola vez al inicio del método y se usa ese valor en toda la validación/guardado.

### 5.2 `outloop-admin` (staff interno)

**Rutas:** `(auth)/login`, `dashboard`, `pins`, `reports`, `users`, `venues`, `modules`, `admin-users`, `support` — este último es el panel donde el staff responde los tickets creados desde `(main)/support` en `outloop-app`.

**Módulos con capas:** `dashboard`, `pins`, `users`, `venues`, `modules`, `admin-users` — cada uno con su `application/index.ts` (casos de uso) y, donde aplica, `infrastructure/Supabase*Repository.ts`. `support` todavía no tiene esta capa — el panel de soporte llama a Supabase directamente desde el componente cliente, igual que `reports/page.tsx` (ver pendientes, sección 14).

**Protección de rutas:** `src/middleware.ts` gatea las páginas según pertenencia a la tabla `admin_users`. Nota: el matcher de este middleware excluye `/api/*` — hoy no hay ninguna ruta API en esta app, así que no es explotable, pero si se agrega una en el futuro, revisa que quede protegida también (ver `SECURITY_AUDIT.md`).

**Acciones sensibles:** `BanUser`, `GrantPro`, `VerifyUser` en `modules/users/application/index.ts` — actualizan columnas de `profiles` que están protegidas por RLS + un trigger a nivel de base de datos (ver sección 8). Estas acciones **no funcionaban en absoluto** antes del fix de seguridad de esta sesión (0 filas afectadas en silencio) — ya corregido.

**`/admin-users` (nuevo):** otorga o revoca el rol de admin a otros usuarios. Busca por nombre/username (no hay columna de email en `profiles`, así que no se puede buscar por correo). Nadie puede auto-otorgarse el rol, y no se puede quitar al último admin — ambas cosas reforzadas a nivel de base de datos (RLS + trigger), no solo en la UI. El primer admin de una instalación nueva hay que crearlo a mano desde el SQL Editor (instrucciones al final de `setup.sql`/`reset.sql`).

> ✅ **Corregido en la verificación exhaustiva:** el test `dashboard.test.ts > calls metricsRepo.getDashboardStats once` fallaba, pero el bug no estaba en `GetDashboardStats` (que sí llama al repositorio una sola vez) — estaba en el propio test: el mock se compartía entre casos sin resetear su conteo de llamadas (`beforeEach` estaba importado pero nunca usado). Ya tiene `beforeEach(() => vi.clearAllMocks())`.

### 5.3 `outloop-venues` (portal de negocios)

**Estado actual: solo tiene la landing page (`src/app/page.tsx`).** Las carpetas de rutas para `(auth)`, `dashboard`, `profile` y `stats` **no existen realmente** — lo que hay en el repo es un directorio con el nombre literal `{(auth),dashboard,profile,stats}` (un error de brace-expansion de shell al correr algo como `mkdir {(auth),dashboard,profile,stats}` sin que el shell la expandiera), vacío, sin páginas dentro. Si vas a construir el dashboard de venues, probablemente quieras borrar ese directorio con nombre corrupto y crear las carpetas reales (`(auth)/`, `dashboard/`, `profile/`, `stats/`) desde cero.

**Módulo con capas:** `modules/venues` (`application/index.ts`, `infrastructure/SupabaseVenueRepository.ts`) — ya implementado y testeado (10 tests pasando) aunque todavía no tiene UI que lo consuma.

**Nota de Tailwind:** hasta esta sesión, ni `outloop-admin` ni `outloop-venues` generaban ningún estilo — les faltaba `postcss.config.mjs` (así que Tailwind literalmente no corría) y, ya con eso arreglado, tampoco escaneaban `@outloop/ui` (el paquete de donde viene la mayoría de sus componentes) sin una directiva `@source` explícita en su `globals.css`. Si en el futuro agregas otro paquete compartido nuevo, recuerda agregarlo también con `@source` en cualquier app que lo consuma.

---

## 6. Sistema de módulos activables/configurables

Cada función de la app (mapa, amigos, stories, compartir ubicación, icebreaker con IA, y las nuevas — live, rooms, feed, gamificación) es un **módulo** que el equipo de Outloop puede prender/apagar globalmente desde el panel admin, y que opcionalmente cada usuario puede ajustar para sí mismo.

**Base de datos (`supabase/migrations`):**
- `public.modules` — un registro por módulo (`key`, `name`, `enabled` global, `user_configurable`, `config` jsonb libre). Solo admins pueden escribir; cualquier usuario autenticado puede leer.
- `public.user_module_settings` — preferencia individual de cada usuario dentro de un módulo `user_configurable` (`enabled`, `settings` jsonb). Cada quien lee/edita solo su propia fila.
- `public.is_module_enabled_for(user_id, key)` — función SQL que resuelve el estado final: si el módulo está apagado globalmente, nadie lo ve (sin excepción); si está prendido pero no es configurable por usuario, todos lo ven igual; si es configurable, decide la preferencia del usuario (prendido por defecto si nunca ha guardado una).
- Seed inicial: `map`, `friends`, `stories`, `location_share`, `icebreaker_ai`, `support` → `enabled = true` (ya existen y funcionan hoy). `live`, `rooms`, `feed`, `gamification` → `enabled = false` (el registro ya existe para que el admin los vea listados y los prenda cuando estén construidos, sin necesitar otra migración).

**Panel admin (`outloop-admin`):**
- `/modules` — tarjetas con toggle global por módulo + editor de `config` en JSON. Módulo nuevo `src/modules/modules/` siguiendo el mismo patrón de capas (`application`, `infrastructure`) que `venues`/`users`/`pins`.

**App de usuarios (`outloop-app`):**
- `packages/domain`: puerto `IModuleRepository` + tipo `AppModule`.
- `src/lib/hooks/useModules.ts` — hook `useModules()` con `isEnabled(key)`, `getModule(key)` y `setPreference` (mutation). Ya conectado en:
  - `friends/page.tsx`: el botón "Compartir ubicación" solo aparece si `location_share` sigue activo; el `StoriesBar` solo aparece si `stories` sigue activo.
  - `profile/page.tsx`: nueva sección "Preferencias" (`components/profile/ModulePreferences.tsx`) donde el usuario prende/apaga los módulos `user_configurable` para sí mismo (Stories, Compartir ubicación) — solo aparecen ahí si el admin los dejó activos globalmente.

**Cómo añadir un módulo nuevo (ej. cuando se construya `live`, `rooms`, `feed` o `gamification` de verdad):** ya existe su fila en `modules` con `enabled = false` — solo hace falta envolver el componente/página real con `if (!isEnabled('live')) return null` (o el patrón que corresponda) y, si aplica, agregar su toggle de preferencia en `ModulePreferences.tsx`. El admin lo activa desde `/modules` cuando esté listo, sin tocar código ni desplegar nada nuevo.

## 7. Diseño visual — tema oscuro (`outloop-app`)

A partir de un mockup de referencia (un UI kit de otra app), se construyó un sistema de diseño oscuro **solo para `outloop-app`** (la app de usuarios finales) — `outloop-admin` y `outloop-venues` siguen en su tema claro de dashboard, son audiencias distintas y no hay razón para rediseñarlas basándose en el mockup de una app de consumo.

**Tokens (`outloop-app/src/app/globals.css`, bloque `@theme`):**
- Superficies: `ink-950` (canvas), `ink-900` (tarjetas), `ink-800` (superficie elevada: inputs/pills), `ink-700` (bordes).
- Texto: `mist-050` (primario), `mist-300` (secundario), `mist-500` (terciario/placeholder).
- Marca: `brand-500` (`#1D9E75`, el mismo teal que ya usa el splash screen nativo de Android — no se inventó un color nuevo) y `brand-400` (hover).
- Urgencia: `live-500`.
- Firma visual: clase `.presence-ring` — un anillo degradado teal→dorado (`glow-start`→`glow-end`) alrededor del avatar de alguien con ubicación activa o dentro de un pin en curso. Reemplaza el anillo morado-dorado genérico del mockup original por algo que conecta con lo que Outloop realmente es (presencia en tiempo real), no una copia de otra marca.

**Componentes locales ya migrados** (`outloop-app/src/components/ui/`): `Button`, `Avatar` (con el prop nuevo `active` para el `.presence-ring`), `CategoryBadge`/`CategoryFilter` (fondo translúcido en vez de pastel claro, usando `color-mix()`), `Countdown`, `ApkBanner`.

> Importante: `outloop-app` tiene sus propios componentes de UI, completamente independientes de `@outloop/ui` (el paquete compartido que sí usan `outloop-admin`/`outloop-venues`). El rediseño solo tocó los locales — `@outloop/ui` no se modificó.

**Pantallas ya migradas:** `login`, `signup`, `map` (barra superior en píldoras translúcidas con `backdrop-blur`, FAB, `BottomSheet`, `PinCard`), `friends` (header, tabs, chats, lista de amigos con `.presence-ring` en quien tiene una story sin ver, solicitudes, invitaciones), `profile` (identidad, badges, edición, preferencias de módulos).

**Rollout completado:** en la ronda siguiente se terminaron de migrar todas las pantallas restantes (onboarding `step-1` a `step-4`, `pin/[id]` + `GroupChat.tsx`, `friends/chat/[friendId]` + `DirectChat.tsx`, `profile/[id]`, `NewPinForm.tsx`), incluyendo componentes que se habían pasado por alto la primera vez. Se encontró y corrigió un patrón recurrente: varios `<input>`/`<textarea>` no tenían `bg-`/`text-` explícito, así que se veían con el blanco por defecto del navegador aunque el resto de la pantalla ya fuera oscura — vale la pena revisar esto en cualquier campo nuevo que se agregue.

## 7-bis. Rediseño "Nocturna" y mapa gratuito (octubre 2026)

Segunda ronda de diseño de `outloop-app`, a partir de tres referencias (red social con vidrio, chat grupal en oscuro con acentos cálidos y pantalla de match). **Reemplaza la paleta teal de la sección 7**; el resto de esa sección (componentes locales, `@outloop/ui` intacto) sigue vigente. Referencia visual: el canvas de 12 pantallas hecho para esta ronda.

**Tokens y utilidades (`globals.css`):** `ember` = tiempo/urgencia (cuenta regresiva, "En camino", patrocinado); `live-500` queda reservado para peligro; `plum`; fuentes Outfit (display) y Manrope (texto) con `next/font`. Utilidades: `.glass`, `.glass-strong`, `.bg-grad` (menta→lila, texto oscuro encima), `.text-grad`, `.aurora` (fondo de pantalla), `.ember-dot`, `.num` (cifras tabulares).

**Componentes nuevos/cambiados:** `BottomNav` flotante con "+" central (abre `NewPinForm`), `CategoryIcon` (íconos lucide en vez de emojis; si el admin crea una categoría sin ícono se muestra su emoji), `Button` con variantes `primary` (gradiente), `ember`, `cyan`, `secondary` (vidrio), `ghost`, `danger`; `PinCard` (hero/row/compact), `SponsoredCard`, `BottomSheet`. La variante `accent` se migró a `primary`.

**Pantallas:** `/home` ("Ahora", ahora es la pantalla de aterrizaje), `/map`, amigos, perfil, `pin/[id]`, chats, modales, comunidades, propiedades, onboarding y auth. Los emojis se reemplazaron por íconos salvo las banderas de idioma del perfil. Los pasos de rediseño de pantallas secundarias fueron en parte mecánicos (fondos `aurora`, tarjetas `glass`); conviene una revisión visual en dispositivo.

**Mapa sin key ni costo:** MapLibre GL + teselas vectoriales de [OpenFreeMap](https://openfreemap.org) (sin API key, sin registro). No existe estilo oscuro oficial, así que `lib/map/nocturnaStyle.ts` descarga el estilo `positron` y lo recolorea en runtime a la paleta "Nocturna" (si la descarga falla, se usa el estilo claro tal cual). **La atribución (OpenMapTiles / OpenStreetMap, ODbL) debe seguir visible.** La CSP permite `https://tiles.openfreemap.org` en `img-src` y `connect-src` (meta en `layout.tsx` y `CSP_REPORT_ONLY` en `next.config.ts`). Alternativas si el servicio gratuito deja de servir: autohospedar con PMTiles/Protomaps o usar un proveedor con plan propio.

**Pantallas nuevas:**
- `pin/[id]/live` ("En vivo"): cuenta regresiva en segundos, mapa del punto de encuentro con quienes comparten ubicación (`components/map/LiveMap.tsx`), estado "Llegó/En camino" por integrante en tiempo real (canal de `pin_members`) y botón "Ya llegué" (`useConfirmArrival`, usa la columna existente `confirmed_attendance`; la policy de update solo permite la fila propia). Sin migraciones.
- `pin/[id]/connect/[userId]` ("Conexión"): compatibilidad calculada en `lib/match.ts` (intereses 50 %, objetivos 30 %, idiomas 20 %; coeficiente de solapamiento; las dimensiones sin datos se excluyen y se renormalizan los pesos). Acciones: mensaje, agregar a amigos, seguir explorando.

**Sin verificar en este entorno:** carga real de teselas de OpenFreeMap, `next build` (las fuentes de Google necesitan red), build Capacitor con las rutas dinámicas nuevas, y que el realtime de `pin_members` esté habilitado en el proyecto de Supabase.

## 8. Base de datos (Supabase / Postgres)

Ver `supabase/migrations/`:

El esquema vive en **exactamente 4 archivos**, sin migraciones incrementales sueltas: todo lo que en algún momento fueron parches (el fix de privilege escalation, el sistema de módulos, la gestión de admins, las policies de Storage) ya quedó fusionado dentro de `setup.sql`/`reset.sql`.

| # | Archivo | Para qué |
|---|---|---|
| 1 | `setup.sql` | Instalación desde cero (proyecto nuevo de Supabase, base vacía) — crea las 17 tablas, funciones, triggers, cron jobs, políticas de RLS (incluidas las de `storage.objects`) y el seed de venues y módulos. Ya trae fusionado el fix de seguridad de `profiles`, el sistema de módulos, la gestión de admins y el sistema de tickets de soporte — no hace falta correr nada más encima. |
| 2 | `diagnostico.sql` | Verificación de solo lectura (23 bloques, más varios tests funcionales que se auto-revierten) — se corre después de `setup.sql` o `reset.sql` para confirmar que el esquema, las policies y los triggers quedaron exactamente como deben. No modifica datos. |
| 3 | `reset.sql` | Mismo esquema que `setup.sql`, pero pensado para correr sobre una base de datos **ya existente en producción**, sin perder datos: no hace ningún `drop table`. Las piezas que Postgres no deja re-crear sin error (policies de RLS, la suscripción a Realtime, los cron jobs) están envueltas para poder re-ejecutar el archivo las veces que haga falta. Úsalo para aplicar features nuevas (como las de esta entrega) a un ambiente que ya tiene usuarios/datos reales, sin tener que reinstalar desde cero. |
| 4 | `grant-first-admin.sql` | Script de arranque, de un solo uso por ambiente (dev/staging/producción) — otorga el **primer** administrador. No es parte de `setup.sql`/`reset.sql` a propósito: es un dato específico de cada ambiente (qué email es admin), no schema. El propio archivo explica por qué esto tiene que correr desde el SQL Editor de Supabase (bypasea RLS) y no desde el panel admin. |

**17 tablas:** `profiles`, `venues`, `pins`, `pin_members`, `pin_messages`, `icebreakers`, `friendships`, `pin_invites`, `direct_messages`, `friend_locations`, `stories`, `story_views`, `admin_users`, `reports`, `modules`, `user_module_settings`, `support_tickets`.

**7 funciones:** `handle_new_user` (crea el perfil al registrarse), `check_pin_capacity`, `handle_story_view`, `is_admin(uuid)`, `protect_profile_admin_columns` (fix de seguridad — ver `SECURITY_AUDIT.md`), `is_module_enabled_for(uuid, text)` (resuelve el estado final de un módulo — ver sección 6), y `protect_last_admin()` (impide borrar al último admin).

**5 triggers:** `on_auth_user_created`, `before_member_join_capacity_check` (BEFORE INSERT — rechaza el insert si el pin ya está lleno, en vez de solo marcarlo `full` después), `on_story_view`, `protect_profile_admin_columns_trigger`, `protect_last_admin_trigger`.

**46 policies de RLS** repartidas entre las 17 tablas (incluye 4 de `support_tickets`: insert propio, select propio, select admin, update admin), más las policies de `storage.objects` (fuera del conteo de `public`, ya fusionadas dentro de `setup.sql`/`reset.sql`) — es la capa de autorización real de todo el proyecto (las 3 apps usan la anon key + RLS, no la service role, salvo la Edge Function `expire-pins`).

**Cron jobs (`pg_cron`):** `expire-pins` (cada minuto) y `expire-ephemeral-content` (cada hora).

**Primer administrador:** nadie puede otorgarse el rol de admin a sí mismo (requiere ya ser admin para poder insertar). En una instalación nueva, corre **`grant-first-admin.sql`** una sola vez desde el SQL Editor de Supabase (también hay una versión corta de la misma instrucción al final de `setup.sql`, como referencia rápida) — después de eso, todo se maneja desde `/admin-users` en el panel, sin volver a tocar el SQL Editor.

---

## 9. Flujos principales

**Onboarding:** `signup` → Supabase Auth crea el usuario → trigger `handle_new_user` crea su fila en `profiles` → `step-1` a `step-4` recolectan datos → `CompleteOnboarding` (caso de uso) valida y guarda todo de una vez, marcando `onboarding_completed = true`.

**Crear y unirse a un pin:** un usuario crea un pin en el mapa → otros lo ven y se unen (`pin_members`) → el trigger `check_pin_capacity` evita que se pase del límite → dentro del pin hay chat grupal (`pin_messages`) y un botón para generar un icebreaker con IA (`api/icebreaker`, con cooldown por pin).

**En vivo y conexión:** dentro de un pin activo, un miembro abre "En vivo" → ve la cuenta regresiva, el mapa y quién ya llegó → toca "Ya llegué" (`pin_members.confirmed_attendance = true`) → cuando dos miembros llegaron, cada uno puede abrir la pantalla de conexión del otro, ver la compatibilidad y escribirle o agregarlo.

**Moderación desde admin:** un admin ve la lista de usuarios/pines/reportes → puede banear, otorgar Pro o verificar una cuenta → esas mutaciones pasan por RLS + el trigger de protección (sección 6) que solo las permite si `is_admin(auth.uid())` es verdadero.

---

## 10. Cómo correr el proyecto en local

### Opción A — Docker (recomendado si quieres las 3 apps a la vez)

```bash
cp apps/outloop-app/.env.local.example    apps/outloop-app/.env.local
cp apps/outloop-admin/.env.local.example  apps/outloop-admin/.env.local
cp apps/outloop-venues/.env.local.example apps/outloop-venues/.env.local
# rellena las credenciales reales de Supabase / Gemini en cada uno

docker compose up            # las 3 apps
docker compose up app        # solo :3000 — usuarios
docker compose up admin      # solo :3001 — admin
docker compose up venues     # solo :3002 — venues
```

Las 3 comparten el mismo Supabase en la nube — no hay Postgres local en este compose.

### Opción B — npm directo (sin Docker)

```bash
npm install
npm run dev --workspace=@outloop/app      # :3000
npm run dev --workspace=@outloop/admin    # :3001
npm run dev --workspace=@outloop/venues   # :3002
```

### Base de datos de un proyecto Supabase nuevo

Copia y pega `supabase/migrations/setup.sql` en el SQL Editor de tu proyecto de Supabase, y luego `diagnostico.sql` para confirmar que todo quedó bien.

---

## 11. Despliegue (Vercel)

Cada app necesita su **propio proyecto de Vercel** (mismo repo, importado 3 veces), con:
- **Root Directory** → `apps/outloop-app` / `apps/outloop-admin` / `apps/outloop-venues` respectivamente.
- **"Include files outside of the Root Directory in the Build Step"** activado (necesario para que cada app pueda compilar `packages/domain` y `packages/ui`, que viven fuera de su carpeta).

Las 3 apps ya traen su propio `vercel.json` (`apps/<app>/vercel.json`) con `buildCommand`/`installCommand` apuntando de vuelta a la raíz del monorepo (`cd ../.. && npx turbo run build --filter=@outloop/<app>`) — Vercel lo toma solo una vez configurado el Root Directory, no hay que escribir nada manualmente. El de `outloop-app` además agrega headers CORS (`Access-Control-Allow-Origin: *`) a `/api/*`, presumiblemente para que el build empaquetado de Capacitor (la app Android) pueda llamar al endpoint `/api/icebreaker` desde un origen distinto — ver el hallazgo correspondiente en `SECURITY_AUDIT.md`, no lo modifiqué porque no sé si el flujo de auth del build de Android depende de esto.

Ver el historial de esta conversación para el detalle completo de por qué (arquitectura de 3 públicos distintos) y cómo se diagnosticó el error inicial de `routes-manifest.json`.

---

## 12. Seguridad

Ver **`SECURITY_AUDIT.md`** en la raíz del repo para el detalle completo de la auditoría: el hallazgo crítico de privilege escalation en `profiles`, el bug funcional relacionado (ban/Pro/verify no funcionaban), y los hallazgos menores pendientes de decisión (rate limiting del endpoint de IA, prompt injection de baja severidad, policies de Storage sin versionar, y el aviso de `npm audit` sin fix seguro disponible).

---

## 13. Capacidad y límites técnicos

Ver **`LIMITS.md`** en la raíz del repo: cuántos usuarios simultáneos soporta cada plan de Supabase/Vercel, qué límites ya existen en el código (miembros por pin, tamaños de archivo, cooldown del icebreaker) y cuáles faltan por completo hoy (creación de pines, mensajes de chat, solicitudes de amistad y reportes no tienen ningún rate limit — abierto a spam/abuso si el proyecto crece).

---

## 14. Pendientes conocidos (requieren tu decisión — no los toqué sin confirmar)

1. `outloop-venues` no tiene páginas de dashboard/auth/stats implementadas — solo la carpeta corrupta por brace-expansion (sección 5.3).
2. Rate limits que faltan por completo hoy: creación de pines, mensajes de chat, solicitudes de amistad, reportes, y ahora también **tickets de soporte** (un usuario podría spamear `/support` sin límite — no tiene rate limit ni de aplicación ni de base de datos, ver `LIMITS.md`).
3. Los 5 puntos listados en la sección "Pendiente de tu decisión" de `SECURITY_AUDIT.md` (CORS wildcard de `outloop-app/vercel.json`, rate limiting del endpoint de IA, prompt injection de baja severidad, bucket `dm-media` público, y el aviso de `npm audit` sin fix seguro disponible).
4. Las 4 capacidades traídas de `outloop-monorepo-features.zip` (MFA, soporte, venues en el mapa, privacidad) **no tienen tests** — ninguna de las ramas anteriores los traía. `useMFA`, `useSupport` y `useVenues` quedaron sin cobertura, igual que las páginas nuevas.
5. `apps/outloop-admin/src/app/support` todavía llama a Supabase directo desde el componente cliente (mismo patrón que `reports/page.tsx`), sin pasar por la capa `application`/`infrastructure` que sí tienen `dashboard`, `pins`, `users`, `venues`, `modules` y `admin-users` — si quieres mantener la arquitectura en capas de forma consistente, valdría la pena migrarlo.
6. El enrolamiento de MFA (generar el QR/secreto TOTP la primera vez) vive en `(main)/security/page.tsx` usando directamente `supabase.auth.mfa.enroll` — no se agregó ningún flujo de recuperación (códigos de respaldo) si la persona pierde el segundo factor; hoy la única salida sería que un admin la desenrole manualmente desde Supabase.

## 15. Verificación exhaustiva (todo corrido de verdad)

`npm install` limpio → type-check de las 5 unidades → **174/174 tests pasando** (14 archivos de test) → build de producción de las 3 apps → `setup.sql`/`reset.sql`/`diagnostico.sql` corridos contra Postgres real (instalación fresca + reset corrido 2 veces para confirmar idempotencia, incluyendo Storage). Detalle completo en `SECURITY_AUDIT.md`, sección "Verificación exhaustiva realizada".
