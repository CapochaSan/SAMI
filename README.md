# SAMI — Software de Administración de Miembros para Iglesias

Plataforma multiplataforma (Web administrativa + App móvil + API REST) diseñada para acompañar el ciclo de vida pastoral en **Iglesia Río de Vida (Río II)**, desde el alta rápida de visitantes en recepción hasta el discipulado, la membresía bautizada, la gestión de ministerios y el cuidado pastoral confidencial bajo secreto pastoral (**RN-06**).

---

## Arquitectura y Estructura del Monorepo

SAMI está organizado con **Turborepo + pnpm workspaces** siguiendo **Clean Architecture / Arquitectura Hexagonal** (todas las dependencias apuntan hacia adentro, hacia `@sami/domain`):

```text
SAMI/
├── apps/
│   ├── api/                 # Backend NestJS + Prisma ORM + Swagger + JWT/RBAC + AES-256-GCM
│   ├── web/                 # Portal Web Next.js (App Router + Tailwind CSS · Iglesia Río de Vida)
│   └── mobile/              # App Móvil React Native + Expo (Recepción Rápida y Seguimiento)
├── packages/
│   ├── domain/              # Núcleo de dominio puro (0 dependencias externas: State, Factory, ACL RN-06)
│   ├── contracts/           # Esquemas Zod y DTOs compartidos con mensajes en español (+30 UX)
│   └── application/         # Casos de uso y puertos (IUnitOfWork, ICipherService, ITokenService)
├── docs/
│   ├── 01-Vision-y-Roles.md
│   ├── 02-Arquitectura-y-Stack.md
│   ├── 03-Backlog-y-Features.md
│   ├── adr/                 # Decisiones de arquitectura (ADR-001 a ADR-004)
│   └── diagrams/            # Diagramas Docs-as-Code en Mermaid (C4 Nivel 1 y DER completo)
├── docker-compose.yml       # PostgreSQL 16 local (puerto 5433)
├── pnpm-workspace.yaml
├── turbo.json
└── tsconfig.base.json       # strict: true compartido por todo el monorepo
```

### Reglas de Negocio Clave
- **RN-01:** Alta rápida de `VISITANTE_NUEVO` en recepción (Nombre, Apellido, Teléfono, Fecha de visita; Email opcional) con detección de reingresos por teléfono sin duplicar registros.
- **RN-02:** Promoción oficial a `MIEMBRO_BAUTIZADO` exigiendo fecha de bautismo válida, tipo de incorporación (`BAUTISMO_LOCAL` o `TRASLADO_CERTIFICADO` con iglesia de origen) y aprobación de Pastor/Líder.
- **RN-03:** Titularidad y equipos de Ministerio con ministerios sensibles (`esSensible`) sin excepciones y excepciones en equipos de apoyo exclusivas de `ADMIN_PASTOR`.
- **RN-04:** Auditoría operativa obligatoria (`SeguimientoOperativo`) en toda transición de estado, contacto o asignación.
- **RN-05:** Diseño accesible para público +30 años (tipografía mínima `16px`, áreas táctiles `>= 48px/52px`, alto contraste, íconos siempre con etiqueta de texto y mensajes en español claro).
- **RN-06:** Secreto Pastoral con cifrado **AES-256-GCM** (`ICipherService`), propiedad exclusiva del pastor/anciano autor (`esAncianoOPastor`), **ACL individual revocable** sin re-compartición transitiva, filtrado silencioso y auditoría ciega aislada de RN-04.

---

## Requisitos Previos

- **Node.js** `>= 18.18` (probado en Node 19+ / 20+)
- **pnpm** `9.x` (`npm install -g pnpm@9`)
- **Docker Desktop** (para levantar PostgreSQL 16 local)

---

## Guía Rápida de Puesta en Marcha Local

### 1. Instalar dependencias
```bash
pnpm install
```

### 2. Configurar variables de entorno
Copiá los archivos de ejemplo en cada proyecto (o usá los valores de desarrollo local):
- Raíz: `.env.example`
- API: `apps/api/.env.example` → `apps/api/.env` (incluye `DATABASE_URL`, `JWT_SECRET`, `ENCRYPTION_MASTER_KEY`, `GOOGLE_CLIENT_ID`, `WEB_APP_URL`)
- Web: `apps/web/.env.example` → `apps/web/.env.local` (`NEXT_PUBLIC_API_URL=http://localhost:3001/api/v1` y opcional `NEXT_PUBLIC_GOOGLE_CLIENT_ID`)
- Mobile: `apps/mobile/.env.example` → `apps/mobile/.env` (`EXPO_PUBLIC_API_URL=http://localhost:3001/api/v1`)

### 3. Levantar PostgreSQL, aplicar migraciones y poblar datos iniciales
```bash
docker compose up -d postgres
pnpm --filter @sami/api prisma:deploy
pnpm --filter @sami/api prisma:seed
```

**Credenciales creadas por el seed local:**
| Rol | Correo | Contraseña |
| :--- | :--- | :--- |
| Pastor / Anciano (`ADMIN_PASTOR`, `esAncianoOPastor = true`) | `admin@sami.local` | `AdminSami2026!` |
| Líder de Ministerio (`LIDER_MINISTERIO`) | `lider@sami.local` | `LiderSami2026!` |
| Servidor de Recepción (`SERVIDOR`) | `servidor@sami.local` | `ServidorSami2026!` |

### 4. Ejecutar API, Portal Web y App Móvil
```bash
# Compilar paquetes compartidos primero
pnpm build

# API REST (http://localhost:3001/api/v1 · Swagger en http://localhost:3001/api/docs)
pnpm --filter @sami/api start

# Portal Web Administrativo (http://localhost:3000)
pnpm --filter @sami/web dev

# Aplicación Móvil Expo (React Native)
pnpm --filter @sami/mobile dev
```

### 5. Verificación y Pruebas
```bash
pnpm build       # Compila todos los paquetes y apps (incluye next build)
pnpm typecheck   # Validación TypeScript strict: true
pnpm lint        # ESLint en todo el monorepo
pnpm test        # Vitest (domain, application, api + E2E Supertest) y Jest/RNTL (mobile)
```

---

## Estado Actual del Roadmap

- [x] **Fase 1 — Fundaciones, Dominio Puro, Prisma/PostgreSQL y Autenticación JWT + RBAC**
- [x] **Fase 2 — Casos de Uso Pastorales, Secreto Pastoral RN-06 (AES-256-GCM + ACL), API REST completa, Diagramas C4/DER y App Móvil Operativa (Recepción Rápida y Bandeja)**
- [x] **Fase 3 · Bloque 3A — Portal Web Iglesia Río de Vida (Login, Tablero Pastoral con Embudo y Cumpleaños del Mes, Directorio de Personas, Ficha con Línea de Tiempo RN-04 y Promoción a Miembro Bautizado RN-02)**
- [x] **Fase 3 · Bloque 3B — Automatización Diaria de Cumpleaños (Strategy + `@Cron('0 8 * * *')` + disparo manual), Gestión Web de Ministerios (RN-03) y Consejería Confidencial con ACL revocable y Auditoría Ciega (RN-06)**
- [x] **Fase 4 · Bloque 4A — Sistema Visual Editorial "Río de Vida" (Tema Claro Marfil + Oscuro Carbón sin FOUC), PWA instalable con exclusión RN-06, Navegación Adaptativa con FAB/BottomSheet, Dashboard Bento Grid y `/configuracion`**
- [x] **Fase 4 · Bloque 4B — Motor de Búsqueda Difusa PostgreSQL (`unaccent` + `pg_trgm` + índices GIN), Buscador Global `Ctrl+K / Cmd+K` y Directorio debounced**
- [x] **Fase 4 · Bloque 4C — Tablero Drag & Drop accesible de Ministerios (`@dnd-kit/core` + `UndoSnackbar` 5s) y Módulo de Reportes Estadísticos (`/reportes` con `recharts` + exportación oficial PDF y CSV UTF-8 BOM)**
- [x] **Fase 4 · Bloque 4D — Onboarding Multi-Acceso (Google OAuth + OTP de 6 dígitos), Modelo `Iglesia` + Invitaciones (`/usuarios`), `IglesiaActivaGuard` y `DemoModeProvider` con tutorial interactivo en 4 pasos** — *Roadmap completo finalizado.*
