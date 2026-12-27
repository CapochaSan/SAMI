# 02 - Arquitectura y Stack Tecnológico de SAMI

> **Versión:** `v1.7.0` · **"Ecosistema"**

## 1. Estilo Arquitectónico
SAMI adopta **Clean Architecture / Arquitectura Hexagonal** dentro de un **monorepo Turborepo + pnpm workspaces**, con `strict: true` heredado desde `tsconfig.base.json`.

### Regla Invariante de Dependencias
Todas las dependencias apuntan hacia adentro:
- `packages/domain`: **0 dependencias externas**. Entidades, agregados, Value Objects, máquina de estados (`IEstadoPersonaState`), fábricas (`PersonaFactory`, `MinisterioFactory`), excepciones y puertos.
- `packages/contracts`: Esquemas Zod y DTOs de frontera compartidos entre API, Web y Mobile.
- `packages/application`: Casos de uso y puertos (`IUnitOfWork`, `IUsuarioRepository`, `IPasswordHasher`, `ITokenService`, `ICipherService`, `RevertirAuditoriaStrategy`).
- `apps/api`: Adaptadores HTTP NestJS 10 (JWT, RBAC, `SuperAdminGuard`, `IglesiaActivaGuard`, `EcosistemaKeyGuard`, Swagger, cron `@nestjs/schedule`) y persistencia Prisma ORM 5 sobre PostgreSQL 16 (Supabase).
- `apps/web`: Portal Web Next.js 14 (App Router + Tailwind CSS + PWA instalable con Service Worker y Web Push).
- `apps/mobile`: App móvil React Native + Expo con recepción rápida, células, clases, agenda `.ics`, tareas, familias y Expo Push.

---

## 2. Arquitectura General e Integración S2S / SSO

```mermaid
flowchart TD
    REQ["Solicitud Web / Mobile"] --> MW["Security Headers + Rate Limit"]
    MW --> AUTH["JwtAuthGuard + IglesiaActivaGuard"]
    AUTH --> RBAC["RolesGuard / PermisosMinisterioService"]
    RBAC -->|Operación Regular| OPS["Casos de Uso (@sami/application)"]
    RBAC -->|Rollback Auditoría| SA["SuperAdminGuard + RevertirAuditoriaService"]
    RBAC -->|Bóveda RN-06| ACL["Propiedad + ACL + Aes256GcmCipherService"]

    S2S["SAAC FastAPI Backend"] -->|"X-Ecosistema-Key"| EKEY["EcosistemaKeyGuard (integracion-saac)"]
    EKEY --> SYNC["Personas / Visitantes / Participaciones / SSO / Verificar Email"]

    OPS --> UOW["PrismaUnitOfWork ($transaction)"]
    SA --> UOW
    SYNC --> UOW
    ACL --> UOW

    UOW --> PUB[("Tablas Operativas + AuditoriaSistemaRecord")]
    UOW --> VAULT[("NotaPastoralConfidencial + AuditoriaAccesoConfidencial")]
```

---

## 3. Módulo de Integración S2S (`integracion-saac`) y SSO
- Autenticado por cabecera `X-Ecosistema-Key` (o sesión `ADMIN_PASTOR` / `esSuperAdmin` cuando corresponde).
- **Endpoints activos:**
  - `GET /api/v1/integracion/saac/personas`: listado enriquecido (`dni`, `sexo`, `edad`, `estadoEclesiastico`, `domicilio`, `tutorNombre`, `telefonoEmergencia`, `ministerios`, `celula`, `tieneDni` y `filtrosDisponibles`). Nunca omite personas sin DNI y excluye estrictamente datos RN-06.
  - `POST /api/v1/integracion/saac/visitantes`: carga en lote optimizada en memoria, matching en cascada (`samiPersonaId` → `dni` → nombre normalizado tokenizado), acciones explícitas `VINCULAR` / `CREAR` y política no destructiva.
  - `POST /api/v1/integracion/saac/participaciones`: registro idempotente de participación en eventos/campamentos, completando únicamente campos vacíos (`telefono`, `fechaNacimiento`, etc.).
  - `POST /api/v1/integracion/saac/sso-ticket` y `POST /api/v1/integracion/saac/sso-validate`: ticket de un solo uso con TTL de 60 segundos para acceder a SAAC sin compartir contraseñas.
  - `POST /api/v1/integracion/saac/agenda-sync` y `DELETE /api/v1/integracion/saac/agenda-sync/:saacEventId`: upsert/eliminación idempotente por `saacEventId` de campamentos como `ACTIVIDAD_ESPECIAL` multi-día en `reuniones_agenda` (Iglesia General o por ministerio), proyectada en cada día del rango con badge **`Campamento`**.
  - `GET /api/v1/integracion/saac/usuarios/verificar?email=...`: informa existencia y perfil básico (`id`, `email`, `nombre`, `avatarUrl`, `activo`) sin exponer `passwordHash` ni notas RN-06.

---

## 4. Capa Web Mobile-First y PWA (`apps/web`)
- **`SwipeableTabPager`:** pager horizontal con arrastre 1:1 estilo iOS (`scroll-snap-type: x mandatory`), indicador continuo por `requestAnimationFrame` y scroll vertical independiente por pestaña. Propagado a Ministerios (`[id]`), Ficha de Persona (construyendo tabs dinámicamente según RBAC/RN-06), Consejería y Ayuda.
- **`UnifiedSideMenu` + `useEdgeSwipeDrawer`:** drawer lateral derecho unificado con el de SAAC, activable tocando el botón de menú o deslizando desde el borde derecho.
- **`PullToRefresh`:** recarga nativa deslizando hacia abajo en `scrollTop === 0`.
- **`AppSplashScreen` (`SamiFluidLoader`):** pantalla de arranque editorial con logo **`Escudo Circular Petróleo`** por defecto y paleta petróleo.
- **Soporte Dark Mode iOS Safari / PWA:** `color-scheme: light/dark`, `background-color: var(--background)` en `html, body`, script inline pre-hidratación anti-FOUC en `layout.tsx` y deduplicación de `<meta name="theme-color">` y `<meta name="apple-mobile-web-app-status-bar-style">`.
- **Service Worker (`sw.js`):** excluye estrictamente rutas RN-06 y orígenes externos (como SAAC).

---

## 5. Stack Tecnológico
- **Monorepo:** Turborepo + pnpm 9 + TypeScript 5 (`strict: true`) + ESLint.
- **Testing:** Vitest (unitarios y E2E Supertest en `@sami/domain`, `@sami/application`, `@sami/api`) y Playwright (E2E navegador en `@sami/web`).
- **Backend:** NestJS 10, Passport JWT, bcryptjs, Swagger/OpenAPI (`1.7.0`), Prisma ORM 5, PostgreSQL 16 (Supabase), `pdfkit`, `nodemailer`/Brevo HTTPS, `web-push` (VAPID).
- **Frontend Web:** Next.js 14 (App Router), Tailwind CSS, Lucide React, `@dnd-kit/core`, `recharts`, `xlsx`, `qrcode.react`, `jsqr`.
- **Mobile:** React Native + Expo (`expo-secure-store`, `expo-notifications`).

---

## 6. Bounded Context `campamentos` (SAMI v2.0.0 Fase 1 — [ADR-005](./adr/005-convergencia-ecosistema-v2.md))

Siguiendo la **Variante C.1** (1 PostgreSQL + 1 NestJS/Prisma + 2 PWAs futuras: `apps/web` y `apps/saac`), el monorepo incorpora los cimientos del dominio de campamentos:
- **`packages/domain/src/campamentos/`:** 0 dependencias externas. Value Objects (`MontoMonetario` en centavos enteros, `RangoHorario`), State (`IEstadoCampamentoState`), Strategy (`IPoliticaSolapamientoStrategy`), Factories (`CampamentoFactory`, `InscripcionCampamentoFactory`), entidades y puertos de repositorio.
- **`packages/contracts/src/campamentos/`:** esquemas Zod + DTOs compartidos reutilizando `sanitizePhone` y mensajes en español (+30 UX).
- **`packages/application/src/campamentos/`:** `ICampamentosUnitOfWork` (aislado de `INotaPastoralRepository`) y casos de uso base (`CrearCampamentoUseCase`, `InscribirParticipanteCampamentoUseCase`, `CrearActividadCronogramaUseCase`).
- **`apps/api`:** 13 tablas `camp_*` con `legacySaacId` para el ETL idempotente de Fase 2, `EstadoVinculacion.SOLO_CAMPAMENTO`, `IglesiaActivaGuard` endurecido y `CampamentoAccesoGuard` + `@RolesCampamento(...)`.
