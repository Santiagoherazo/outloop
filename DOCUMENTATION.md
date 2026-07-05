# Outloop — Documentación del proyecto

> El código fuente (`apps/*/src`, `packages/*/src`) se dejó intencionalmente **sin comentarios inline** — toda la explicación de qué hace cada pieza y por qué vive en este documento, no dispersa en el código. Los archivos de infraestructura (`supabase/migrations/*.sql`, `Dockerfile.dev`, `docker-compose.yml`) sí conservan sus comentarios, porque ahí documentan decisiones no obvias del propio esquema/infraestructura.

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
- `api/icebreaker` — único endpoint API del monorepo; genera un mensaje de icebreaker vía Gemini para el chat grupal de un pin (ver detalle de seguridad en `SECURITY_AUDIT.md`).

**Módulo con capas:** `modules/onboarding` (`application/index.ts` = caso de uso `CompleteOnboarding`, `infrastructure/SupabaseUserRepository.ts` = adaptador).

**Hooks clave (`lib/hooks/`):** `useAuth`, `useChat`, `useDirectMessages`, `useFriendLocations`, `useFriends`, `useGeolocation`, `usePins`, `useStories` — encapsulan las suscripciones realtime de Supabase y la lógica de fetching por feature. `useFriendLocations.ts` exporta `useAutoShareLocation` (watch continuo de GPS) — ya conectado en `friends/page.tsx`; antes existía pero nunca se invocaba, así que compartir ubicación quedaba congelado en un solo snapshot (ver `SECURITY_AUDIT.md`).

> ✅ **Corregido en la verificación exhaustiva:** `CompleteOnboarding.execute` validaba el formato del username con una regex antes de normalizarlo (lowercase + trim), así que un username válido en mayúsculas se rechazaba en vez de normalizarse. Ya se normaliza una sola vez al inicio del método y se usa ese valor en toda la validación/guardado.

### 5.2 `outloop-admin` (staff interno)

**Rutas:** `(auth)/login`, `dashboard`, `pins`, `reports`, `users`, `venues`.

**Módulos con capas:** `dashboard`, `pins`, `users`, `venues` — cada uno con su `application/index.ts` (casos de uso) y, donde aplica, `infrastructure/Supabase*Repository.ts`.

**Protección de rutas:** `src/middleware.ts` gatea las páginas según pertenencia a la tabla `admin_users`. Nota: el matcher de este middleware excluye `/api/*` — hoy no hay ninguna ruta API en esta app, así que no es explotable, pero si se agrega una en el futuro, revisa que quede protegida también (ver `SECURITY_AUDIT.md`).

**Acciones sensibles:** `BanUser`, `GrantPro`, `VerifyUser` en `modules/users/application/index.ts` — actualizan columnas de `profiles` que están protegidas por RLS + un trigger a nivel de base de datos (ver sección 6). Estas acciones **no funcionaban en absoluto** antes del fix de seguridad de esta sesión (0 filas afectadas en silencio) — ya corregido.

> ✅ **Corregido en la verificación exhaustiva:** el test `dashboard.test.ts > calls metricsRepo.getDashboardStats once` fallaba, pero el bug no estaba en `GetDashboardStats` (que sí llama al repositorio una sola vez) — estaba en el propio test: el mock se compartía entre casos sin resetear su conteo de llamadas (`beforeEach` estaba importado pero nunca usado). Ya tiene `beforeEach(() => vi.clearAllMocks())`.

### 5.3 `outloop-venues` (portal de negocios)

**Estado actual: solo tiene la landing page (`src/app/page.tsx`).** Las carpetas de rutas para `(auth)`, `dashboard`, `profile` y `stats` **no existen realmente** — lo que hay en el repo es un directorio con el nombre literal `{(auth),dashboard,profile,stats}` (un error de brace-expansion de shell al correr algo como `mkdir {(auth),dashboard,profile,stats}` sin que el shell la expandiera), vacío, sin páginas dentro. Si vas a construir el dashboard de venues, probablemente quieras borrar ese directorio con nombre corrupto y crear las carpetas reales (`(auth)/`, `dashboard/`, `profile/`, `stats/`) desde cero.

**Módulo con capas:** `modules/venues` (`application/index.ts`, `infrastructure/SupabaseVenueRepository.ts`) — ya implementado y testeado (10 tests pasando) aunque todavía no tiene UI que lo consuma.

---

## 6. Base de datos (Supabase / Postgres)

Ver `supabase/migrations/`:

| Archivo | Para qué |
|---|---|
| `setup.sql` | Instalación desde cero (proyecto nuevo de Supabase) — crea las 14 tablas, RLS, triggers, cron jobs, seed de venues. **Incluye el fix de seguridad de esta sesión.** |
| `reset.sql` | Igual que `setup.sql` pero es idempotente: primero borra todo (`drop table/function/trigger if exists`) antes de recrear — para resetear una base ya existente sin recrear el proyecto de Supabase. |
| `diagnostico.sql` | 16 bloques de verificación de solo lectura (más un test funcional que se auto-revierte) — corre esto después de `setup.sql`/`reset.sql` para confirmar que todo quedó bien. |
| `20260704_fix_profile_privilege_escalation.sql` | Migración incremental **solo para bases ya desplegadas en producción** — aplica el mismo fix de seguridad sin borrar datos. Si vas a instalar desde cero, no la necesitas: ya está dentro de `setup.sql`/`reset.sql`. |

**14 tablas:** `profiles`, `venues`, `pins`, `pin_members`, `pin_messages`, `icebreakers`, `friendships`, `pin_invites`, `direct_messages`, `friend_locations`, `stories`, `story_views`, `admin_users`, `reports`.

**5 funciones:** `handle_new_user` (crea el perfil al registrarse), `check_pin_capacity`, `handle_story_view`, `is_admin(uuid)`, y `protect_profile_admin_columns` (fix de seguridad — ver `SECURITY_AUDIT.md`).

**4 triggers:** `on_auth_user_created`, `after_member_join`, `on_story_view`, `protect_profile_admin_columns_trigger`.

**35 policies de RLS** repartidas entre las 14 tablas — es la capa de autorización real de todo el proyecto (las 3 apps usan la anon key + RLS, no la service role, salvo la Edge Function `expire-pins`).

**Cron jobs (`pg_cron`):** `expire-pins` (cada minuto) y `expire-ephemeral-content` (cada hora).

---

## 7. Flujos principales

**Onboarding:** `signup` → Supabase Auth crea el usuario → trigger `handle_new_user` crea su fila en `profiles` → `step-1` a `step-4` recolectan datos → `CompleteOnboarding` (caso de uso) valida y guarda todo de una vez, marcando `onboarding_completed = true`.

**Crear y unirse a un pin:** un usuario crea un pin en el mapa → otros lo ven y se unen (`pin_members`) → el trigger `check_pin_capacity` evita que se pase del límite → dentro del pin hay chat grupal (`pin_messages`) y un botón para generar un icebreaker con IA (`api/icebreaker`, con cooldown por pin).

**Moderación desde admin:** un admin ve la lista de usuarios/pines/reportes → puede banear, otorgar Pro o verificar una cuenta → esas mutaciones pasan por RLS + el trigger de protección (sección 6) que solo las permite si `is_admin(auth.uid())` es verdadero.

---

## 8. Cómo correr el proyecto en local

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

## 9. Despliegue (Vercel)

Cada app necesita su **propio proyecto de Vercel** (mismo repo, importado 3 veces), con:
- **Root Directory** → `apps/outloop-app` / `apps/outloop-admin` / `apps/outloop-venues` respectivamente.
- **"Include files outside of the Root Directory in the Build Step"** activado (necesario para que cada app pueda compilar `packages/domain` y `packages/ui`, que viven fuera de su carpeta).

Las 3 apps ya traen su propio `vercel.json` (`apps/<app>/vercel.json`) con `buildCommand`/`installCommand` apuntando de vuelta a la raíz del monorepo (`cd ../.. && npx turbo run build --filter=@outloop/<app>`) — Vercel lo toma solo una vez configurado el Root Directory, no hay que escribir nada manualmente. El de `outloop-app` además agrega headers CORS (`Access-Control-Allow-Origin: *`) a `/api/*`, presumiblemente para que el build empaquetado de Capacitor (la app Android) pueda llamar al endpoint `/api/icebreaker` desde un origen distinto — ver el hallazgo correspondiente en `SECURITY_AUDIT.md`, no lo modifiqué porque no sé si el flujo de auth del build de Android depende de esto.

Ver el historial de esta conversación para el detalle completo de por qué (arquitectura de 3 públicos distintos) y cómo se diagnosticó el error inicial de `routes-manifest.json`.

---

## 10. Seguridad

Ver **`SECURITY_AUDIT.md`** en la raíz del repo para el detalle completo de la auditoría: el hallazgo crítico de privilege escalation en `profiles`, el bug funcional relacionado (ban/Pro/verify no funcionaban), y los hallazgos menores pendientes de decisión (rate limiting del endpoint de IA, prompt injection de baja severidad, policies de Storage sin versionar, y el aviso de `npm audit` sin fix seguro disponible).

---

## 11. Pendientes conocidos (requieren tu decisión — no los toqué sin confirmar)

1. `outloop-venues` no tiene páginas de dashboard/auth/stats implementadas — solo la carpeta corrupta por brace-expansion (sección 5.3).
2. Los 5 puntos listados en la sección "Pendiente de tu decisión" de `SECURITY_AUDIT.md` (CORS wildcard de `outloop-app/vercel.json`, rate limiting del endpoint de IA, prompt injection de baja severidad, policies de Storage sin versionar, y el aviso de `npm audit` sin fix seguro disponible).

## 12. Verificación exhaustiva (todo corrido de verdad)

`npm install` limpio → type-check de las 5 unidades → 96/96 tests pasando → build de producción de las 3 apps → `docker compose config` validado → `setup.sql`/`reset.sql`/`diagnostico.sql` corridos contra Postgres real (instalación fresca + reset corrido 2 veces para confirmar idempotencia). Detalle completo en `SECURITY_AUDIT.md`, sección "Verificación exhaustiva realizada".
