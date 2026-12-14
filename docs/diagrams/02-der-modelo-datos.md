# 02 - Diagrama Entidad-Relación (DER) y Diccionario de Datos

Modelo relacional completo de **SAMI** correspondiente a las **Fases 1 y 2**, implementado en `apps/api/prisma/schema.prisma` (desacoplado de las entidades puras de `packages/domain`).

---

## 1. Diagrama Entidad-Relación (Mermaid.js)

```mermaid
erDiagram
    PERSONA ||--o{ PERSONA : "discipula_a"
    PERSONA ||--o| USUARIO : "vinculo_opcional_1_a_1"
    PERSONA ||--o{ SEGUIMIENTO_OPERATIVO : "posee_historial_rn04"
    PERSONA ||--o{ INTEGRANTE_FAMILIA : "pertenece_a"
    GRUPO_FAMILIAR ||--o{ INTEGRANTE_FAMILIA : "agrupa_vinculos"
    PERSONA ||--o{ MINISTERIO : "es_titular_de"
    PERSONA ||--o{ ASIGNACION_MINISTERIO : "participa_en"
    MINISTERIO ||--o{ ASIGNACION_MINISTERIO : "integra_equipo"

    PERSONA ||--o{ NOTA_PASTORAL_CONFIDENCIAL : "referida_en_rn06"
    USUARIO ||--o{ NOTA_PASTORAL_CONFIDENCIAL : "es_autor_exclusivo"
    NOTA_PASTORAL_CONFIDENCIAL ||--o{ ACCESO_COMPARTIDO_NOTA : "acl_revocable"
    USUARIO ||--o{ ACCESO_COMPARTIDO_NOTA : "recibe_acceso"
    USUARIO ||--o{ ACCESO_COMPARTIDO_NOTA : "otorga_acceso"

    NOTA_PASTORAL_CONFIDENCIAL ||--o{ AUDITORIA_ACCESO_CONFIDENCIAL : "traza_ciega"
    USUARIO ||--o{ AUDITORIA_ACCESO_CONFIDENCIAL : "ejecuta_evento"
    USUARIO ||--o{ AUDITORIA_ACCESO_CONFIDENCIAL : "destinatario_evento"

    PERSONA {
        uuid id PK
        varchar nombre
        varchar apellido
        varchar telefono_normalizado
        varchar email UK
        timestamp fecha_visita
        date fecha_nacimiento
        enum sexo
        enum estado_civil
        varchar barrio_zona
        uuid discipulador_id FK
        enum estado "VISITANTE_NUEVO | ASISTENTE_RECURRENTE | EN_DISCIPULADO | MIEMBRO_BAUTIZADO | INACTIVO | TRASLADADO | FALLECIDO"
        enum estado_previo
        date fecha_bautismo
        varchar bautismo_aprobado_por_id
        enum tipo_incorporacion
        varchar iglesia_origen
        boolean en_disciplina "Exclusivo ADMIN_PASTOR / Ancianos"
        date fecha_inicio_disciplina
        text motivo_disciplina
        boolean eliminado
        text motivo_eliminacion
        varchar eliminado_por_id
        timestamp fecha_eliminacion
        timestamp creado_en
        timestamp actualizado_en
    }

    USUARIO {
        uuid id PK
        varchar email UK
        varchar password_hash
        enum rol
        boolean activo
        boolean es_anciano_o_pastor
        uuid persona_id FK
        timestamp creado_en
        timestamp actualizado_en
    }

    MINISTERIO {
        uuid id PK
        varchar nombre UK
        text descripcion
        boolean activo
        boolean es_sensible
        varchar color_acento
        varchar logo_url
        uuid titular_id FK
        boolean titular_es_excepcion_admin
        varchar excepcion_aprobada_por_admin_id
        text excepcion_motivo
        timestamp creado_en
        timestamp actualizado_en
    }

    ASIGNACION_MINISTERIO {
        uuid id PK
        uuid persona_id FK
        uuid ministerio_id FK
        enum rol_en_ministerio "TITULAR_LIDER (Siervo Encargado) | SERVIDOR_COLABORADOR (Siervo) | ASISTENTE_MINISTERIO"
        boolean es_encargado "Proyeccion dominio/DTO (rol == TITULAR_LIDER)"
        boolean activa
        timestamp fecha_asignacion
        varchar asignado_por_id
        boolean es_excepcion_autorizada
        varchar autorizado_por_admin_id
        text justificacion_excepcion
        timestamp fecha_baja
    }

    SEGUIMIENTO_OPERATIVO {
        uuid id PK
        uuid persona_id FK
        enum tipo
        enum estado_tarea
        timestamp fecha
        varchar autor_id
        text nota
        enum estado_anterior
        enum estado_nuevo
        timestamp fecha_completado
        timestamp creado_en
    }

    NOTA_PASTORAL_CONFIDENCIAL {
        uuid id PK
        uuid persona_id FK
        uuid autor_usuario_id FK
        enum categoria
        text contenido_cifrado
        timestamp fecha_creacion
        timestamp actualizado_en
    }

    ACCESO_COMPARTIDO_NOTA {
        uuid id PK
        uuid nota_id FK
        uuid usuario_destinatario_id FK
        uuid otorgado_por_usuario_id FK
        text motivo
        boolean activo
        timestamp fecha_otorgamiento
        timestamp fecha_revocacion
        text motivo_revocacion
    }

    AUDITORIA_ACCESO_CONFIDENCIAL {
        uuid id PK
        uuid nota_id FK
        uuid persona_id
        uuid actor_usuario_id FK
        uuid destinatario_usuario_id FK
        enum tipo_evento
        timestamp fecha_evento
        text motivo_operacion
    }

    GRUPO_FAMILIAR {
        uuid id PK
        varchar apellido_familia
        text notas
        timestamp creado_en
        timestamp actualizado_en
    }

    INTEGRANTE_FAMILIA {
        uuid id PK
        uuid grupo_familiar_id FK
        uuid persona_id FK
        enum rol_familiar
        timestamp fecha_vinculacion
    }
```

---

## 2. Diccionario de Tablas

| Tabla PostgreSQL | Modelo Prisma | Propósito e Índices Clave |
| :--- | :--- | :--- |
| `personas` | `PersonaRecord` | Ficha pastoral y ciclo de vida (`estado`, `estado_previo`, `sexo`, `estado_civil`, bautismo/traslado RN-02). Índices en `estado`, `sexo` y `telefono_normalizado` (detección de reingreso RN-01). |
| `grupos_familiares` | `GrupoFamiliarRecord` | Núcleos familiares identificados por `apellido_familia` y notas pastorales de hogar. |
| `integrantes_familia` | `IntegranteFamiliaRecord` | Vínculos de personas dentro de un grupo familiar con `rol_familiar` (`PADRE`, `MADRE`, `HIJO`, `INTEGRANTE`) y restricción única `(grupo_familiar_id, persona_id)`. |
| `usuarios` | `UsuarioRecord` | Identidad de autenticación JWT + RBAC (`rol`, `activo`, `es_anciano_o_pastor`) con relación 1:1 opcional a `personas` (`persona_id` único y nullable). |
| `ministerios` | `MinisterioRecord` | Equipos ministeriales, marca de sensibilidad (`es_sensible`), titularidad y metadatos de excepción administrativa (RN-03). |
| `asignaciones_ministerio` | `AsignacionMinisterioRecord` | Participación histórica y activa de personas en ministerios con 3 niveles (`TITULAR_LIDER` múltiple / `SERVIDOR_COLABORADOR` / `ASISTENTE_MINISTERIO`), soporte de excepciones autorizadas y baja lógica (`activa`). |
| `seguimientos_operativos` | `SeguimientoOperativo` | **Auditoría y tareas operativas públicas (RN-04).** Registra bienvenidas pendientes, reingresos en puerta, cambios de estado y asignaciones ministeriales. Indexada por `persona_id`, `estado_tarea` y `fecha`. |
| `notas_pastorales_confidenciales` | `NotaPastoralConfidencial` | **Bóveda de secreto pastoral (RN-06).** Almacena únicamente `contenido_cifrado` (cifrado vía `ICipherService` antes de persistir). Indexada por `persona_id` y `autor_usuario_id`. |
| `accesos_compartidos_nota` | `AccesoCompartidoNota` | **ACL individual revocable por nota (RN-06).** Controla quién puede leer además del autor. Nunca se elimina físicamente: la revocación marca `activo = false` y sella `fecha_revocacion`. Índice compuesto `[nota_id, usuario_destinatario_id, activo]`. |
| `auditoria_accesos_confidenciales` | `AuditoriaAccesoConfidencial` | **Auditoría ciega e inmutable (RN-06).** Registra eventos `CREACION`, `ACCESO_OTORGADO`, `ACCESO_REVOCADO` y `LECTURA_CONSULTADA` sin almacenar jamás texto plano ni fragmentos de la nota. `ON DELETE RESTRICT` e índices en `nota_id` y `fecha_evento`. |

---

## 3. Separación Estructural: `SEGUIMIENTO_OPERATIVO` (RN-04) vs `NOTA_PASTORAL_CONFIDENCIAL` (RN-06)

| Dimensión | `SEGUIMIENTO_OPERATIVO` (RN-04) | `NOTA_PASTORAL_CONFIDENCIAL` (RN-06) |
| :--- | :--- | :--- |
| **Control de acceso** | **RBAC** (Pastores, Líderes y Servidores según rol). | **Propiedad exclusiva + ACL individual revocable** (`puedeLeer(usuarioId)`). Administradores técnicos no autores no tienen visibilidad. |
| **Almacenamiento del texto** | Texto operativo en claro (`nota`) para consultas y seguimiento diario. | Texto cifrado en reposo (`contenido_cifrado`) mediante `ICipherService`. |
| **Aislamiento de escritura** | Se alimenta desde recepción, cambios de estado y asignaciones a ministerios. | Los casos de uso RN-06 **nunca** escriben en `seguimientos_operativos`. |
| **Trazabilidad y borrado** | Historial operativo del ciclo de vida de la persona. | Auditoría ciega separada en `auditoria_accesos_confidenciales`; integridad referencial con `ON DELETE RESTRICT` y borrado lógico en ACL (`activo = false`). |
