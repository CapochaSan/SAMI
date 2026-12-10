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
- [x] **Infraestructura móvil compartida (`apps/mobile/src/shared`):**
  - Cliente HTTP tipado con interceptor JWT automático (`expo-secure-store`), manejo centralizado de errores `{ statusCode, message, detail }` y redirección suave al Login ante `401` (*"Tu sesión venció. Por favor, volvé a ingresar."*).
  - Tokens visuales accesibles RN-05 (`16px` mínimo, `18px` labels/inputs, `20px` nombres, `22px` encabezados, altura táctil `>= 52px`, bordes `1.5px`, paleta `#F8FAFC` / `#FFFFFF` / `#0F172A` / `#1D4ED8` / `#15803D`).
  - Contratos Zod importados directamente desde `@sami/contracts`.
- [x] **Autenticación y Navegación RBAC (`features/auth` + `navigation/AppShell`):**
  - `AuthProvider`, `LoginScreen`, `PerfilScreen` y pestañas con ícono + etiqueta visible condicionadas por rol (`SERVIDOR`: Recepción y Perfil; `LIDER_MINISTERIO` / `ADMIN_PASTOR`: Recepción, Bandeja y Perfil).
- [x] **Flujo 1 — Recepción Rápida (`RecepcionScreen` - RN-01):**
  - Formulario progresivo con 3 campos visibles por defecto (Nombre, Apellido, Teléfono `phone-pad`), bloque opcional desplegable (*"+ Agregar correo o quién lo invitó (opcional)"*), tarjeta de confirmación diferenciando alta nueva vs reingreso (`esReingresoOExistente`) y botón *"Registrar otro visitante"* con auto-foco.
- [x] **Flujo 2 — Bandeja de Seguimiento (`BandejaSeguimientoScreen` + `RegistrarContactoModal` - RN-04):**
  - Pull-to-Refresh, estado vacío amigable, tarjetas con badge de días transcurridos, acciones directas **Llamar** (`tel:`) y **WhatsApp** (`https://wa.me/...`), y formulario modal de contacto con transición opcional a `ASISTENTE_RECURRENTE`.
- [x] **Pruebas unitarias/componentes (Jest + React Native Testing Library):** Validación Zod de recepción rápida, flujos de confirmación y visibilidad condicional de pestañas por rol.

---

## Fase 3: Portal Web Administrativo y Consejería Confidencial — **LISTA PARA INICIAR**
- [ ] **F3-W1:** Autenticación web, layout accesible (+30 UX) y navegación RBAC en `apps/web` (Next.js App Router + Tailwind CSS).
- [ ] **F3-W2:** Directorio de Personas, ficha pastoral, promoción a `MIEMBRO_BAUTIZADO` (RN-02) y gestión de Ministerios / excepciones (RN-03).
- [ ] **F3-W3:** Bóveda de Consejería Confidencial (RN-06) para pastores/ancianos (`esAncianoOPastor = true`): creación cifrada, compartición individual con motivo, revocación inmediata y consulta silenciosa.
