# ADR-001: Estructura del Monorepo y Núcleo de la Capa de Dominio

- **Estado:** Aceptado
- **Fecha:** 2026-12-10
- **Fase:** Fase 1 (Hitos 1, 2 y 3)
- **Alcance:** Arquitectura del monorepo, reglas de dependencia Clean Architecture / Hexagonal y diseño del núcleo de dominio de SAMI.

---

## 1. Contexto

SAMI (*Software de Administración de Miembros para Iglesias*) requiere soportar múltiples interfaces cliente (web administrativa y aplicación móvil para líderes y servidores) conectadas a un backend robusto con persistencia relacional en PostgreSQL. Al mismo tiempo, las reglas pastorales del ciclo de vida de las personas (alta rápida de visitantes, requisitos de bautismo, titularidad de ministerios y trazabilidad de cada cambio) son el activo más crítico del sistema y deben permanecer inmunes a cambios de frameworks, ORMs o interfaces.

Adicionalmente, el público principal de la aplicación incluye usuarios de 30+ años con distintos niveles de familiaridad técnica, por lo que las validaciones de dominio y de frontera deben expresarse en español claro, natural y libre de tecnicismos.

---

## 2. Decisión Arquitectónica

Se adopta un **monorepo gestionado con Turborepo + pnpm workspaces**, organizado bajo **Clean Architecture / Arquitectura Hexagonal**, donde **todas las dependencias apuntan estrictamente hacia adentro**, convergiendo en `@sami/domain`.

### 2.1 Estructura de Paquetes y Aplicaciones

```text
SAMI/
├── apps/
│   ├── api/                 # Backend NestJS + Prisma ORM (adaptadores HTTP y PostgreSQL)
│   ├── web/                 # Frontend Next.js (App Router + Tailwind CSS)
│   └── mobile/              # App móvil React Native + Expo
├── packages/
│   ├── domain/              # Núcleo de dominio puro (CERO dependencias externas)
│   ├── contracts/           # Esquemas Zod y DTOs de frontera compartidos
│   └── application/         # Casos de uso que orquestan entidades y puertos
├── docs/
│   └── adr/                 # Registros de decisiones de arquitectura (ADRs)
├── docker-compose.yml       # PostgreSQL 16 local para desarrollo
├── pnpm-workspace.yaml
├── turbo.json
└── tsconfig.base.json       # Configuración TypeScript compartida (strict: true)
```

### 2.2 Grafo de Dependencias Permitidas

```mermaid
flowchart LR
    API["apps/api\n(NestJS + Prisma)"] --> APP["packages/application\n(Casos de Uso)"]
    API --> DOM["packages/domain\n(Núcleo Puro - 0 deps)"]
    API --> CTR["packages/contracts\n(Zod + DTOs)"]
    APP --> DOM
    WEB["apps/web\n(Next.js + Tailwind)"] --> CTR
    MOB["apps/mobile\n(React Native + Expo)"] --> CTR
```

**Reglas invariantes:**
1. `packages/domain` tiene `dependencies: {}` (cero librerías externas: ni Prisma, ni NestJS, ni Zod).
2. Los modelos de persistencia de Prisma en `apps/api/prisma/schema.prisma` (`PersonaRecord`, `MinisterioRecord`, `SeguimientoRecord`) permanecen completamente desacoplados de las entidades de `packages/domain`.
3. Todo el monorepo hereda `strict: true` desde `tsconfig.base.json`.

---

## 3. Patrones de Diseño en la Capa de Dominio

| Patrón | Implementación en `@sami/domain` | Responsabilidad |
| :--- | :--- | :--- |
| **State** | `IEstadoPersonaState` + 6 estados concretos (`VisitanteNuevoState`, `AsistenteRecurrenteState`, `EnDiscipuladoState`, `MiembroBautizadoState`, `LiderActivoState`, `InactivoState`) | Gobierna las transiciones válidas, valida RN-02 y determina la elegibilidad para titularidad de ministerios (RN-03). |
| **Factory** | `PersonaFactory` y `MinisterioFactory` | Garantiza la instanciación consistente de entidades complejas, como el alta rápida de un `VISITANTE_NUEVO` (RN-01) junto con su `Seguimiento` inicial pendiente, y la reconstrucción limpia desde persistencia. |
| **Repository (Puertos)** | `IPersonaRepository`, `IMinisterioRepository`, `ISeguimientoRepository` | Define contratos abstractos en el dominio que serán implementados por adaptadores Prisma en `apps/api`. |
| **Value Objects** | `Telefono`, `Email`, `RangoEtario` | Encapsulan normalización, invariantes de formato/rango y mensajes de error claros en español. |

---

## 4. Reglas de Negocio Protegidas en Dominio

- **RN-01 (Alta rápida de visitante nuevo):** `PersonaFactory.crearVisitanteNuevo` requiere únicamente `nombre`, `apellido`, `telefono` y `fechaVisita`. `email` y `fechaNacimiento` son opcionales. Automáticamente adjunta un registro `Seguimiento` inicial pendiente (`SEGUIMIENTO_INICIAL`, `completado: false`).
- **RN-02 (Bautismo verificado):** Toda transición hacia `MIEMBRO_BAUTIZADO` es bloqueada si no se provee `fechaBautismo` válida (no futura) y `bautismoAprobadoPorId` (ID del Líder o Pastor aprobador).
- **RN-03 (Titularidad de Ministerios):** `Ministerio.asignarTitular` solo permite personas en estado `MIEMBRO_BAUTIZADO` o `LIDER_ACTIVO`, salvo bandera explícita `excepcionAprobadaPorAdmin: true` acompañada de `adminId` y `motivoExcepcion`. Las personas en estado `INACTIVO` nunca pueden ser titulares.
- **RN-04 (Auditoría obligatoria):** Toda transición de estado exige `autorId` y `nota` no vacía, generando y adjuntando un `Seguimiento` auditado (`CAMBIO_ESTADO` o `REACTIVACION`) con fecha, autor, nota y estados involucrados.
- **Inactivación y reactivación pastoral:** Cualquier estado activo puede pasar a `INACTIVO`, almacenando el `estadoPrevio` en la entidad `Persona` para que `reactivar()` restaure exactamente la etapa previa.

---

## 5. Diagrama de Estados de la Entidad `Persona`

```mermaid
stateDiagram-v2
    [*] --> VISITANTE_NUEVO : Alta rápida RN-01\n(Nombre, Apellido, Teléfono, Fecha visita)\n+ Seguimiento inicial pendiente

    VISITANTE_NUEVO --> ASISTENTE_RECURRENTE : RN-04 (autorId + nota)
    ASISTENTE_RECURRENTE --> EN_DISCIPULADO : RN-04 (autorId + nota)
    ASISTENTE_RECURRENTE --> MIEMBRO_BAUTIZADO : RN-02 (fechaBautismo + aprobador)\n+ RN-04 (autorId + nota)
    EN_DISCIPULADO --> MIEMBRO_BAUTIZADO : RN-02 (fechaBautismo + aprobador)\n+ RN-04 (autorId + nota)

    MIEMBRO_BAUTIZADO --> LIDER_ACTIVO : RN-04 (autorId + nota)
    LIDER_ACTIVO --> MIEMBRO_BAUTIZADO : RN-04 (autorId + nota)\n(baja de liderazgo)

    VISITANTE_NUEVO --> INACTIVO : Guarda estadoPrevio\n+ RN-04
    ASISTENTE_RECURRENTE --> INACTIVO : Guarda estadoPrevio\n+ RN-04
    EN_DISCIPULADO --> INACTIVO : Guarda estadoPrevio\n+ RN-04
    MIEMBRO_BAUTIZADO --> INACTIVO : Guarda estadoPrevio\n+ RN-04
    LIDER_ACTIVO --> INACTIVO : Guarda estadoPrevio\n+ RN-04

    INACTIVO --> VISITANTE_NUEVO : Reactivación pastoral\n(si estadoPrevio = VISITANTE_NUEVO)\n+ RN-04
    INACTIVO --> ASISTENTE_RECURRENTE : Reactivación pastoral\n(si estadoPrevio = ASISTENTE_RECURRENTE)\n+ RN-04
    INACTIVO --> EN_DISCIPULADO : Reactivación pastoral\n(si estadoPrevio = EN_DISCIPULADO)\n+ RN-04
    INACTIVO --> MIEMBRO_BAUTIZADO : Reactivación pastoral\n(si estadoPrevio = MIEMBRO_BAUTIZADO)\n+ RN-04
    INACTIVO --> LIDER_ACTIVO : Reactivación pastoral\n(si estadoPrevio = LIDER_ACTIVO)\n+ RN-04

    note right of MIEMBRO_BAUTIZADO
        Elegible como titular
        de Ministerio (RN-03)
    end note

    note right of LIDER_ACTIVO
        Elegible como titular
        de Ministerio (RN-03)
    end note
```

---

## 6. Consecuencias

### Positivas
- El núcleo de reglas pastorales se prueba en milisegundos con Vitest sin levantar base de datos ni contenedores.
- Los mensajes de error del dominio y de `@sami/contracts` mantienen consistencia de lenguaje claro (+30 años) entre API, Web y Mobile.
- Agregar adaptadores de persistencia o nuevos canales en fases posteriores no requiere modificar `@sami/domain`.

### Compromisos asumidos
- Se requiere escribir mappers explícitos entre los modelos de Prisma (`apps/api`) y las entidades puras de `@sami/domain` (por diseño, para preservar el desacoplamiento).
