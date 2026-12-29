# SAMI — Software de Administración de Miembros para Iglesias

**Versión actual:** `v2.5.0` · **"Ecosistema Unificado"** (Variante C.1)  
**Organización:** Iglesia Cristiana Evangélica Río de Vida · Río II  
**Producción:** https://sami.iglesiariodevida.org

Plataforma multiplataforma (Web administrativa PWA + PWA de Campamentos SAAC + App móvil + API REST unificada) diseñada para acompañar el ciclo de vida pastoral en **Iglesia Río de Vida (Río II)**, desde el alta rápida de visitantes en recepción hasta el discipulado, la membresía bautizada, la gestión de ministerios, células, biblioteca unificada, agenda, campamentos (SAAC), reportes, auditoría con rollback Super-Admin y cuidado pastoral confidencial bajo secreto pastoral (**RN-06**).

---

## Arquitectura y Estructura del Monorepo

SAMI está organizado con **Turborepo + pnpm workspaces** siguiendo **Clean Architecture / Arquitectura Hexagonal** (todas las dependencias apuntan hacia adentro, hacia `@sami/domain`):

```text
SAMI/
├── apps/
│   ├── api/                 # Backend NestJS 10 + Prisma ORM 5 + Swagger + JWT/RBAC + AES-256-GCM + Campamentos
│   ├── web/                 # Portal Web Next.js 14 (App Router + Tailwind CSS + PWA Offline/Push)
│   ├── saac/                # PWA Campamentos React 18 + Vite 5 + Dexie IndexedDB offline-first (Verde Salvia)
│   └── mobile/              # App Móvil React Native + Expo (Recepción, Seguimiento, Células, Agenda, Push)
├── packages/
│   ├── domain/              # Núcleo de dominio puro (0 dependencias externas: State, Factory, ACL RN-06)
│   ├── contracts/           # Esquemas Zod y DTOs compartidos con mensajes en español (+30 UX)
│   └── application/         # Casos de uso y puertos (IUnitOfWork, ICipherService, ITokenService)
├── docs/
│   ├── 01-Vision-y-Roles.md
│   ├── 01-contexto-sistema.md
│   ├── 02-Arquitectura-y-Stack.md
│   ├── 02-der-modelo-datos.md
│   ├── 03-Backlog-y-Features.md
│   ├── 04-reglas-de-seguridad.md
│   ├── 05-reglas-de-logueo.md
│   ├── 06-reglas-de-datos.md
│   ├── 07-manual-de-usuario.md
│   └── 08-guia-despliegue-produccion.md
├── CHANGELOG.md
├── docker-compose.yml       # PostgreSQL 16 local (puerto 5433)
├── pnpm-workspace.yaml
├── turbo.json
└── tsconfig.base.json       # strict: true compartido por todo el monorepo
```

### Reglas de Negocio Clave
- **RN-01:** Alta rápida de `VISITANTE_NUEVO` en recepción (Nombre, Apellido, Fecha de visita; Teléfono, Email y DNI opcionales) con detección de reingresos sin duplicar registros.
- **RN-02:** Ciclo de vida de **7 estados** (`VISITANTE_NUEVO`, `ASISTENTE_RECURRENTE`, `EN_DISCIPULADO`, `MIEMBRO_BAUTIZADO`, `INACTIVO`, `TRASLADADO`, `FALLECIDO`) con cierre automático de asignaciones activas en bajas/salidas y soporte de disciplina pastoral reservada.
- **RN-03:** Modelo unificado de **Siervos** (con marca `esEncargado` para responsables ante ancianos) y **Asistentes del Ministerio** (no requieren bautismo), con soporte de **subgrupos/clases** (`admiteSubgrupos`, ej. Escuela Bíblica).
- **RN-04:** Auditoría operativa obligatoria (`SeguimientoOperativo`) en toda transición de estado, contacto, edición o asignación.
- **RN-05:** Diseño accesible para público +30 años (tipografía mínima `15px–16px`, áreas táctiles `>= 44px/48px`, alto contraste, `tabular-nums`, íconos Lucide con etiqueta clara y mensajes en español).
- **RN-06:** Secreto Pastoral con cifrado **AES-256-GCM** (`ICipherService`), propiedad exclusiva del pastor/anciano autor (`esAncianoOPastor`), **ACL individual revocable**, filtrado silencioso y auditoría ciega aislada de RN-04, `AuditoriaSistema` y el módulo de Campamentos (`camp_*`).

### Identidad Visual por Defecto
- **Logo por defecto:** **`Escudo Circular Petróleo`** (`/images/logo-riodevida-circular.png`) en Login, `AppSplashScreen`, Header, Sidebar e Inicio (configurable por usuario en `/configuracion`).
- **Temas disponibles:** *Clásico*, *Turquesa*, *Monocromo*, *Oscuro*, *Petróleo Noche*, *Navidad* y *Personalizado*.

---

## Requisitos Previos

- **Node.js** `>= 20.x` (recomendado `20.19.0`)
- **pnpm** `9.x` (`npm install -g pnpm@9.15.4`)
- **Docker Desktop** (para levantar PostgreSQL 16 local)

---

## Guía Rápida de Puesta en Marcha Local

### 1. Instalar dependencias
```bash
pnpm install
```

### 2. Configurar variables de entorno
- **API** (`apps/api/.env`): `DATABASE_URL`, `DIRECT_URL`, `JWT_SECRET`, `JWT_REFRESH_SECRET`, `ENCRYPTION_MASTER_KEY`, `GOOGLE_CLIENT_ID`, `WEB_APP_URL`, `CORS_ORIGIN`, `BREVO_API_KEY`, `SMTP_FROM`, `SUPABASE_STORAGE_LIMIT_MB`, `SUPABASE_STORAGE_BUCKETS`.
- **Web** (`apps/web/.env.local`): `NEXT_PUBLIC_API_BASE_URL=http://localhost:3001/api/v1`, `NEXT_PUBLIC_APP_URL=http://localhost:3000`, `NEXT_PUBLIC_GOOGLE_CLIENT_ID`, `NEXT_PUBLIC_SAAC_URL=http://localhost:3002`.
- **SAAC** (`apps/saac/.env.local`): `VITE_API_BASE_URL=http://localhost:3001/api/v1`, `VITE_SAMI_WEB_URL=http://localhost:3000`, `VITE_GOOGLE_CLIENT_ID`.
- **Mobile** (`apps/mobile/.env`): `EXPO_PUBLIC_API_URL=http://localhost:3001/api/v1`.

### 3. Levantar PostgreSQL, aplicar migraciones y poblar datos iniciales
```bash
docker compose up -d postgres
pnpm --filter @sami/api prisma:deploy
pnpm --filter @sami/api prisma:seed
```

### 4. Ejecutar API, Portal Web y App Móvil
```bash
# Compilar paquetes compartidos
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
pnpm test        # Vitest (domain, application, api + E2E Supertest)
```

---

## Documentación Técnica y Funcional

| Documento | Descripción |
| :--- | :--- |
| [01-Vision-y-Roles.md](./docs/01-Vision-y-Roles.md) | Visión, reglas RN-01 a RN-06 y matriz RBAC + `Super-Admin` + ACL |
| [01-contexto-sistema.md](./docs/01-contexto-sistema.md) | Diagrama Mermaid de contexto incluyendo SAAC |
| [02-Arquitectura-y-Stack.md](./docs/02-Arquitectura-y-Stack.md) | Clean Architecture, Variante C.1, SSO interno, PWA, UX Mobile y stack |
| [02-der-modelo-datos.md](./docs/02-der-modelo-datos.md) | Diagrama entidad-relación actualizado al esquema Prisma `v2.5.0` |
| [03-Backlog-y-Features.md](./docs/03-Backlog-y-Features.md) | Mapa de versiones y estado de fases hasta `v2.5.0` |
| [04-reglas-de-seguridad.md](./docs/04-reglas-de-seguridad.md) | Seguridad, RN-06, Rollback Super-Admin, `CampamentoAccesoGuard` y Storage |
| [05-reglas-de-logueo.md](./docs/05-reglas-de-logueo.md) | Login, OAuth Google, OTP, SSO hacia SAAC y sesiones |
| [06-reglas-de-datos.md](./docs/06-reglas-de-datos.md) | Inventario de datos, DNI y sincronización no destructiva |
| [07-manual-de-usuario.md](./docs/07-manual-de-usuario.md) | Manual operativo (+30 UX) web y mobile |
| [08-guia-despliegue-produccion.md](./docs/08-guia-despliegue-produccion.md) | Despliegue en Supabase + Render + Vercel |
| [CHANGELOG.md](./CHANGELOG.md) | Historial completo de cambios hasta `v1.7.0` |
