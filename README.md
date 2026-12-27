# Outloop Monorepo

![Next.js](https://img.shields.io/badge/Next.js-16-000000?logo=nextdotjs&logoColor=white)
![React](https://img.shields.io/badge/React-19-61dafb?logo=react&logoColor=black)
![TypeScript](https://img.shields.io/badge/TypeScript-5-3178c6?logo=typescript&logoColor=white)
![Turborepo](https://img.shields.io/badge/Turborepo-monorepo-ef4444?logo=turborepo&logoColor=white)
![Supabase](https://img.shields.io/badge/Supabase-Postgres%20%C2%B7%20RLS-3ecf8e?logo=supabase&logoColor=white)
![License](https://img.shields.io/badge/license-MIT-green)

![Outloop — pantalla de inicio](docs/screenshot.png)

Turborepo · Hexagonal Architecture · 3 Next.js apps

## Apps

| App | Puerto | URL | Descripción |
|-----|--------|-----|-------------|
| `@outloop/app` | 3000 | outloop-cyan.vercel.app | App principal (móvil + web) |
| `@outloop/admin` | 3001 | admin.outloop.app | Panel de administración |
| `@outloop/venues` | 3002 | venues.outloop.app | Portal para aliados |

## Packages

| Package | Descripción |
|---------|-------------|
| `@outloop/domain` | Entidades, puertos, value objects, errores |
| `@outloop/ui` | Design system compartido |

## Arquitectura por módulo

```
src/modules/<nombre>/
├── domain/           # Entidades + puertos (cero dependencias externas)
├── application/      # Casos de uso (solo importa domain)
├── infrastructure/   # Adaptadores Supabase/AI/etc (implementa ports)
└── ui/               # Hooks React + componentes del módulo
```

## Inicio rápido

```bash
npm install
npm run dev:app      # App en :3000
npm run dev:admin    # Admin en :3001
npm run dev:venues   # Venues en :3002
npm test             # Todos los tests
npm run type-check   # TypeScript en todas las apps
```

## Deploy en Vercel (3 proyectos separados)

### 1. App principal (@outloop/app)
- Conecta el repo y selecciona `apps/outloop-app` como Root Directory
- Activa "Include files outside of the Root Directory in the Build Step" (necesario para que compile `packages/domain` y `packages/ui`)
- Ya existe `apps/outloop-app/vercel.json` con el `buildCommand`/`installCommand` correctos (`cd ../.. && npx turbo run build --filter=@outloop/app`) — Vercel lo detecta solo una vez configurado el Root Directory, no hace falta tocar nada más ahí

### 2. Admin (@outloop/admin)
- Crea un nuevo proyecto en Vercel
- Root Directory: `apps/outloop-admin`

### 3. Portal venues (@outloop/venues)
- Crea un nuevo proyecto en Vercel
- Root Directory: `apps/outloop-venues`

## Variables de entorno requeridas

### App principal + Admin
```
NEXT_PUBLIC_SUPABASE_URL=https://xxxx.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=eyJ...
SUPABASE_SERVICE_ROLE_KEY=eyJ...
GEMINI_API_KEY=AIza...
```

### Venues portal
```
NEXT_PUBLIC_SUPABASE_URL=https://xxxx.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=eyJ...
```

## GitHub Secrets (para CI/CD)

| Secret | Usado en |
|--------|----------|
| `NEXT_PUBLIC_SUPABASE_URL` | CI + Android build |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | CI |
| `SUPABASE_URL` | Upload APK |
| `SUPABASE_SERVICE_ROLE_KEY` | Upload APK |
| `GEMINI_API_KEY` | Build app |

## Base de datos (Supabase)

```
supabase/migrations/
├── setup.sql              # Instalación completa (fresh DB) — 16 tablas, RLS, triggers, cron, seed
├── reset.sql               # Actualización para producción (idempotente, NO borra tablas/datos)
├── diagnostico.sql         # 22 bloques de verificación (incluye tests funcionales autorreversibles)
└── grant-first-admin.sql   # Bootstrap del primer administrador (correr una sola vez, por ambiente)
```

Ver `SECURITY_AUDIT.md` para el detalle del fix de seguridad incluido en `setup.sql`/`reset.sql`, y `DOCUMENTATION.md` para la referencia completa de arquitectura y módulos de todo el código.

## Supabase Storage — Buckets requeridos

| Bucket | Tipo | Descripción |
|--------|------|-------------|
| `avatars` | Público | Fotos de perfil |
| `apk` | Público | APK Android |
| `dm-media` | Público | Fotos/videos en DMs |
| `stories-media` | Público | Media de historias |

## Flujo de usuario

```
Login / Signup
    ↓
Onboarding (4 pasos: identidad → idiomas/goals → intereses → avatar)
    ↓
Mapa principal (pines activos + GPS automático)
```

## Tests

```bash
npm test                              # Todos
npx turbo test --filter=@outloop/domain   # Solo domain
npx turbo test --filter=@outloop/admin    # Solo admin
```

9 suites · 60+ casos · sin red ni Supabase
