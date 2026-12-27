# ADR-005: Convergencia al Ecosistema Unificado (SAMI v2.0.0 — Variante C.1)

- **Estado:** Aceptada — Fase 1 en implementación
- **Fecha:** 2026-12-26
- **Fase / Bloque:** SAMI `v2.0.0` ("Ecosistema Unificado") — Fase 1 (Cimientos)

---

## 1. Contexto y Problema

Hasta `SAMI v1.7.x` y `SAAC v1.0.0`, el ecosistema de Iglesia Río de Vida (Río II) operaba con dos sistemas completamente separados:
- **SAMI:** monorepo Turborepo (`NestJS + Prisma + PostgreSQL Supabase + Next.js + Expo`).
- **SAAC:** repositorio separado (`FastAPI + SQLAlchemy + PostgreSQL Render + React/Vite`).

Esta separación generó costos operativos y fuentes de error estructurales:
1. **Duplicación de identidad (`SAAC.persons` vs `SAMI.personas`):** riesgo de divergencia de DNI, nombres, teléfonos personales vs teléfonos de tutor/emergencia y fechas de nacimiento.
2. **Complejidad de sincronización S2S HTTP:** timeouts en lotes grandes, matching en cascada por nombre, conflictos de formato telefónico y necesidad de reintentos/diffs manuales.
3. **Doble gestión de cuentas y SSO:** tickets de un solo uso, verificación de emails por HTTP y mantenimiento de `ECOSISTEMA_API_KEY`.
4. **Riesgo de mantenimiento:** dos stacks backend (`TypeScript/NestJS` y `Python/FastAPI`) y dos bases de datos en producción.

---

## 2. Decisión Arquitectónica: Variante C.1

Se adopta la **convergencia total Variante C.1** dentro del monorepo `./SAMI`:
- **1 sola base de datos PostgreSQL (Supabase / Prisma ORM)** con prefijo `camp_` para las tablas del Bounded Context `campamentos`.
- **1 sola API NestJS (`apps/api`)** organizada por Bounded Contexts con Clean Architecture estricta (`packages/domain`, `packages/contracts`, `packages/application`, `apps/api`).
- **2 PWAs independientes dentro del mismo monorepo:**
  - `apps/web`: portal congregacional y pastoral (**SAMI**).
  - `apps/saac` *(planificada para Fase 4)*: interfaz operativa especializada de campamentos (**SAAC**).

### 2.1 Alternativas Evaluadas

| Alternativa | Descripción | Motivo de descarte / elección |
| :--- | :--- | :--- |
| **A. Mantener 2 repos + S2S HTTP** | Seguir sincronizando `SAAC.persons` ↔ `SAMI.personas` por API. | Descartada: mantiene duplicación de datos, latencia, riesgo de desincronización telefónica y doble stack backend. |
| **B. Monolito con 1 sola PWA** | Meter toda la operación de campamentos dentro de `apps/web`. | Descartada: sobrecarga la navegación pastoral diaria y mezcla la experiencia offline de predio/cocina/transporte con la administración congregacional. |
| **C.1. 1 BD + 1 API NestJS + 2 PWAs** | Unificar datos, dominio, contratos y auth; separar las experiencias de usuario en `apps/web` y `apps/saac`. | **Elegida:** elimina S2S HTTP y `SAAC.persons`, preserva simplicidad UX (+30 años) y habilita evolución modular por fases. |

---

## 3. Eliminación de `SAAC.persons` y S2S HTTP

- `PersonaRecord` (`personas`) pasa a ser la **única fuente de verdad** para miembros, visitantes, acampantes, profes y equipo de cocina.
- `InscripcionCampamento` (`camp_inscripciones`) referencia directamente a `PersonaRecord.id` con restricción única `(campamentoId, personaId)`.
- `UsuarioRecord` (`usuarios`) es la **única identidad de autenticación**, eliminando los tickets SSO, la verificación S2S de emails y el sync HTTP de agenda (`Campamento.reunionAgendaId` vincula 1:1 directamente con `ReunionAgendaRecord`).

---

## 4. Aislamiento de Colaboradores Externos (`SOLO_CAMPAMENTO`)

Colaboradores externos (ej. cocineros, profes invitados o tesoreros temporales que no pertenecen al Core congregacional) reciben un `Usuario` con:
- **`EstadoVinculacion.SOLO_CAMPAMENTO`**.
- Sin acceso al Core de SAMI: **`IglesiaActivaGuard` rechaza con `403 Forbidden`** cualquier solicitud cuyo `estadoVinculacion` sea `SOLO_CAMPAMENTO`.
- Acceso granular por campamento: **`CampamentoAccesoGuard` + `@RolesCampamento(...)`** valida que el usuario sea `ADMIN_PASTOR`/`esSuperAdmin` de la iglesia dueña **o** posea una fila activa en `camp_equipos_staff` para ese `:campamentoId` con el rol requerido.

---

## 5. Invariante Inviolable RN-06 (Secreto Pastoral)

- Ningún archivo dentro de `packages/domain/src/campamentos`, `packages/contracts/src/campamentos`, `packages/application/src/campamentos` ni los futuros módulos HTTP de campamentos puede importar `INotaPastoralRepository`, `NotaPastoralConfidencial`, `AccesoCompartidoNota` ni `AuditoriaAccesoConfidencial`.
- `ICampamentosUnitOfWork` expone únicamente repositorios del contexto `campamentos` + `IPersonaRepository`, sin acceso a la bóveda confidencial.

---

## 6. Estrategia `legacySaacId` para el ETL Idempotente (Fase 2)

Los modelos `camp_*` migrados desde SAAC incorporan `legacySaacId Int?` (`@unique` en `Campamento`) para garantizar que el script ETL de la **Fase 2** sea **100% idempotente y re-ejecutable**:
- Permite upserts seguros sin duplicar campamentos, inscripciones, pagos, movimientos de caja, grupos, vehículos ni actividades del cronograma.
- Facilita reconciliación de totales financieros (sumatorias en centavos vía `MontoMonetario`) antes de dar de baja la base PostgreSQL heredada de SAAC.

---

## 7. Diagrama de Arquitectura Objetivo (Variante C.1)

```mermaid
flowchart TD
    WEB["apps/web (PWA SAMI Core)"] --> API["apps/api (NestJS Único)"]
    SAAC["apps/saac (PWA Campamentos - Fase 4)"] --> API

    API --> JWT["JwtAuthGuard"]
    JWT -->|"Rutas SAMI Core"| IG["IglesiaActivaGuard (bloquea SOLO_CAMPAMENTO)"]
    JWT -->|"Rutas /campamentos/:campamentoId/*"| CG["CampamentoAccesoGuard + @RolesCampamento"]
    JWT -->|"Rutas RN-06"| ACL["Propiedad + ACL + AES-256-GCM"]

    IG --> CORE_DB[("PostgreSQL Único: personas, usuarios, ministerios, agenda")]
    CG --> CAMP_DB[("PostgreSQL Único: tablas camp_* (legacySaacId)")]
    ACL --> VAULT[("Bóveda Aislada RN-06: notas_pastorales_confidenciales")]
```

---

## 8. Consecuencias

- **Positivas:** Una sola fuente de verdad (`PersonaRecord` / `UsuarioRecord`), aritmética monetaria exacta en centavos (`MontoMonetario`), cero latencia/timeouts de sincronización S2S, autorización anti-IDOR por campamento y preservación intacta de RN-06.
- **Compromisos:** La migración se realiza en fases incrementales (Fase 1: cimientos; Fase 2: ETL idempotente y paridad de datos; Fase 3: módulos HTTP NestJS; Fase 4: PWA `apps/saac` y apagado definitivo del backend FastAPI heredado).
