# 03 - Backlog y Features de SAMI

Seguimiento de estado de los hitos técnicos y funcionales de **SAMI** (*Software de Administración de Miembros para Iglesias*).

---

## Fase 1: Fundaciones, Dominio y Seguridad — **COMPLETADA**

| ID | Feature / Hito | Capa | Estado | Referencia |
| :--- | :--- | :--- | :---: | :--- |
| **F1-H1** | Estructura Monorepo (Turborepo + pnpm + `strict: true`) | Infra / Workspace | **Completado** | `docs/adr/001-estructura-monorepo-y-dominio.md` |
| **F1-H2** | Núcleo de Dominio puro (`Persona`, `Ministerio`, `Seguimiento`, Value Objects, Patrón State + Factory + Repository) | `packages/domain` | **Completado** | `packages/domain/src` |
| **F1-H3** | PostgreSQL local (Docker Compose, puerto `5433`) + esquema Prisma desacoplado + migraciones aplicadas | `apps/api` | **Completado** | `docker-compose.yml`, `apps/api/prisma/schema.prisma` |
| **F1-H4** | Módulo de Autenticación JWT + RBAC (`ADMIN_PASTOR`, `LIDER_MINISTERIO`, `SERVIDOR`, `MIEMBRO`), seed idempotente y Swagger | `domain`, `contracts`, `application`, `apps/api` | **Completado** | `docs/adr/002-autenticacion-y-rbac.md` |

---

## Fase 2: Casos de Uso, Backend REST + RN-06 y App Móvil Operativa — **COMPLETADA**

### Bloque 2A: Casos de Uso, Secreto Pastoral (RN-06) y Backend REST (`packages/*` + `apps/api`)
- [x] **Patrón Unit of Work (`IUnitOfWork` / `PrismaUnitOfWork`)** y puerto criptográfico **`ICipherService` (`Aes256GcmCipherService`)**.
- [x] **Contratos Zod compartidos (+30 UX en español)** en `packages/contracts`.
- [x] **Casos de uso pastorales y de seguimiento operativo (RN-01 a RN-04):** `RegistrarVisitanteUseCase`, `PromoverAMiembroUseCase`, `AsignarAMinisterioUseCase`, `ListarBandejaSeguimientoUseCase`, `RegistrarContactoOperativoUseCase`.
- [x] **Confidencialidad y Secreto Pastoral (RN-06 — RBAC + ACL):** `NotaPastoralConfidencial`, `AccesoCompartido`, `AuditoriaAccesoConfidencial`, los 4 casos de uso confidenciales y `docs/adr/003-confidencialidad-pastoral-acl.md`.
- [x] **Diagramas Docs-as-Code:** `docs/diagrams/01-contexto-sistema.md` y `docs/diagrams/02-der-modelo-datos.md`.
- [x] **API REST `/api/v1` + Swagger `/api/docs` + Seed + Tests E2E Supertest:** `/auth`, `/personas`, `/ministerios`, `/seguimientos` y `/notas-confidenciales`.

### Bloque 2B: Aplicación Móvil Operativa (`apps/mobile` — React Native + Expo + UX +30 RN-05)
- [x] **Infraestructura móvil compartida:** Cliente HTTP con interceptor JWT (`expo-secure-store`), manejo de 401 y tokens accesibles RN-05 (`>= 52px`, `>= 16px`, contraste AAA).
- [x] **Autenticación y Navegación RBAC:** `SERVIDOR` (Recepción y Perfil) vs `LIDER_MINISTERIO` / `ADMIN_PASTOR` (Recepción, Bandeja y Perfil).
- [x] **Recepción Rápida (`RecepcionScreen` - RN-01)** y **Bandeja de Seguimiento (`BandejaSeguimientoScreen` + `RegistrarContactoModal` - RN-04)**.
- [x] **Suite Jest + React Native Testing Library.**

---

## Fase 3: Portal Web Administrativo y Consejería Confidencial

### Bloque 3A: Identidad Iglesia Río de Vida, Tablero Pastoral y Directorio (`apps/web` + `apps/api`) — **COMPLETADO**
- [x] **Endpoint de Tablero (`GET /api/v1/dashboard/resumen`):** Contrato `DashboardResumenOutput`, caso de uso `ObtenerResumenDashboardUseCase` y `DashboardController` (KPIs del embudo espiritual, seguimientos pendientes y cumpleaños del mes).
- [x] **Identidad Institucional "Iglesia Río de Vida (Río II)":** Tokens Tailwind (`brand-petrol: #005A70`, `brand-teal: #33A1A6`, `brand-amber: #F28C1B`), carpeta `apps/web/public/images/` y componente `BrandLogo` con fallback tipográfico.
- [x] **Autenticación Web y Layout Accesible (+30 UX - RN-05):** `AuthProvider`, cliente HTTP con interceptor 401 -> `/login`, sidebar desktop y barra inferior móvil con ícono + etiqueta visible obligatoria (`Inicio`, `Personas`, `Ministerios`, `Consejería`).
- [x] **Tablero Pastoral (`/dashboard`):** 5 contadores del embudo espiritual, alerta rápida de seguimientos pendientes y widget **Cumpleaños del Mes** ordenado por día con badge naranja (`#F28C1B`) para hoy y botón directo **"Saludar por WhatsApp"**.
- [x] **Directorio (`/personas`) y Ficha Individual (`/personas/[id]`):** Buscador + filtros por estado con botones grandes, línea de tiempo operativa (RN-04), asignaciones a ministerios y modal guiado **"Promover a Miembro Bautizado"** (RN-02) exclusivo para `ADMIN_PASTOR` y `LIDER_MINISTERIO`.
- [x] **Documentación raíz (`README.md`):** Guía completa de arquitectura, instalación, seed, ejecución y roadmap.

### Bloque 3B: Gestión de Ministerios y Bóveda Confidencial Web — **PENDIENTE**
- [ ] **F3-W2:** Interfaz web completa de `/ministerios` (alta de ministerios sensibles/apoyo y asignación de equipos con control de excepciones RN-03).
- [ ] **F3-W3:** Interfaz web de `/consejeria` (Bóveda Pastoral Confidencial RN-06: creación cifrada, compartición individual con motivo, revocación inmediata y consulta silenciosa).
