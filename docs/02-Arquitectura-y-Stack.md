# 02 - Arquitectura y Stack Tecnológico de SAMI

## 1. Estilo Arquitectónico
SAMI adopta **Clean Architecture / Arquitectura Hexagonal** dentro de un **monorepo Turborepo + pnpm workspaces**, con `strict: true` heredado desde `tsconfig.base.json`.

### Regla Invariante de Dependencias
Todas las dependencias apuntan estrictamente hacia adentro:
- `packages/domain`: **0 dependencias externas** (ni Prisma, ni NestJS, ni Zod). Contiene entidades, agregados, Value Objects, máquina de estados (Patrón State), fábricas (Patrón Factory), excepciones y puertos de repositorio.
- `packages/contracts`: Esquemas Zod y DTOs de frontera con mensajes claros en español (+30 UX).
- `packages/application`: Casos de uso y puertos de aplicación (`IUnitOfWork`, `IUsuarioRepository`, `IPasswordHasher`, `ITokenService`, `ICipherService`). Solo importa desde `@sami/domain` y `@sami/contracts`.
- `apps/api`: Adaptadores HTTP (NestJS + Swagger + Passport JWT + Guards RBAC) y persistencia (Prisma ORM + PostgreSQL desacoplado del dominio).
- `apps/web`: Frontend administrativo Next.js (App Router + Tailwind CSS).
- `apps/mobile`: Aplicación móvil React Native + Expo.

---

## 2. Modelo Híbrido de Seguridad: RBAC + ACL (RN-06)

```mermaid
flowchart TB
    REQ["Solicitud Autenticada (JWT)"] --> RBAC["Capa 1: RBAC\n(JwtAuthGuard + RolesGuard)"]
    RBAC -->|Operación Pastoral Regular| OPS["Casos de Uso Operativos\n(RN-01, RN-02, RN-03, RN-04)"]
    RBAC -->|Bóveda Confidencial RN-06| ACL["Capa 2: Propiedad + ACL Individual\n(NotaPastoralConfidencial.puedeLeer / compartirCon / revocarAcceso)"]
    OPS --> UOW["IUnitOfWork (Transacción Atómica)"]
    ACL --> CIPHER["ICipherService\n(Cifrado/Descifrado en reposo)"]
    CIPHER --> UOW
    UOW --> PUB[("Tabla Seguimiento\n(Auditoría operativa RN-04)")]
    UOW --> VAULT[("Repositorio Notas Confidenciales\n+ Auditoría Ciega RN-06")]
```

### Aislamiento Estricto entre RN-04 y RN-06
1. **Seguimiento Operativo (`Seguimiento` — RN-04):** Visible para el equipo pastoral autorizado por RBAC (visitas en puerta, cambios de estado, bautismos, asignaciones ministeriales).
2. **Bóveda Pastoral (`NotaPastoralConfidencial` — RN-06):**
   - Contenido cifrado a través del puerto `ICipherService` **antes** de instanciar o persistir la entidad.
   - Aislada de `ISeguimientoRepository`: crear, compartir, revocar o leer notas confidenciales **nunca** escribe en la tabla pública de seguimientos.
   - **Auditoría Ciega (`AuditoriaAccesoConfidencial`):** Registra exclusivamente metadatos (`notaId`, `personaId`, `actorUsuarioId`, `destinatarioUsuarioId`, `tipoEvento`, `fecha`, `motivoOperacion`), prohibiendo almacenar contenido desencriptado.
   - **Filtrado Silencioso:** Las consultas retornan únicamente las notas donde `puedeLeer(solicitanteId) === true`, entregando `[]` a usuarios no autorizados (incluso `ADMIN_PASTOR` técnicos) sin filtrar si existen notas ocultas.

---

## 3. Patrones de Diseño Aplicados
- **State (`IEstadoPersonaState`):** Ciclo de vida de `Persona` y validación RN-02.
- **Factory (`PersonaFactory`, `MinisterioFactory`):** Creación consistente con seguimiento inicial pendiente (RN-01).
- **Repository (Puertos):** `IPersonaRepository`, `IMinisterioRepository`, `ISeguimientoRepository`, `INotaPastoralRepository`, `IUsuarioRepository`.
- **Unit of Work (`IUnitOfWork`):** Garantiza atomicidad entre entidades principales y trazas de auditoría (RN-04 y RN-06).
- **Dependency Inversion:** Casos de uso desacoplados de bcrypt, JWT, cifrado criptográfico y Prisma.

---

## 4. Stack Tecnológico
- **Monorepo:** Turborepo + pnpm workspaces + TypeScript 5 (`strict: true`) + ESLint.
- **Testing:** Vitest (pruebas unitarias rápidas en `domain`, `application` y `api` con repositorios `InMemory`, `FakeUnitOfWork` y `FakeCipherService`).
- **Backend:** NestJS 10, Passport JWT, bcryptjs, Swagger/OpenAPI, Prisma ORM 5, PostgreSQL 16 (Docker Compose).
- **Frontend:** Next.js 14 (App Router) + Tailwind CSS (`apps/web`) y React Native + Expo (`apps/mobile`).
- **ADRs publicados:**
  - `docs/adr/001-estructura-monorepo-y-dominio.md`
  - `docs/adr/002-autenticacion-y-rbac.md`
  - `docs/adr/003-confidencialidad-pastoral-acl.md`
