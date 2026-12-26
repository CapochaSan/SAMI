# 02 - Diagrama Entidad-Relación (DER) — SAMI `v1.7.0`

Refleja el modelo real persistido en `SAMI/apps/api/prisma/schema.prisma`. Las tablas confidenciales (**RN-06**) están aisladas de `SeguimientoOperativo`, `AuditoriaSistemaRecord` y de toda integración S2S con SAAC.

```mermaid
erDiagram
    IGLESIA ||--o{ PERSONA : "congrega"
    IGLESIA ||--o{ USUARIO : "administra"
    IGLESIA ||--o{ MINISTERIO : "posee"
    IGLESIA ||--o{ CELULA : "organiza"
    IGLESIA ||--o{ ESPACIO_COMUN : "gestiona"
    IGLESIA ||--o{ PERIODO_RECESO : "calendario"
    IGLESIA ||--o{ CODIGO_UNION_IGLESIA : "emite"
    IGLESIA ||--o{ INVITACION_IGLESIA : "invita"

    PERSONA ||--o| USUARIO : "puede_tener_cuenta"
    PERSONA ||--o{ SEGUIMIENTO_OPERATIVO : "historial_rn04"
    PERSONA ||--o{ ASIGNACION_MINISTERIO : "sirve_o_asiste"
    PERSONA ||--o{ INTEGRANTE_FAMILIA : "vinculo_familiar"
    GRUPO_FAMILIAR ||--o{ INTEGRANTE_FAMILIA : "agrupa"
    PERSONA ||--o{ INTEGRANTE_CELULA : "participa"
    PERSONA ||--o{ NOTA_PASTORAL_CONFIDENCIAL : "sujeto_rn06"

    MINISTERIO ||--o{ ASIGNACION_MINISTERIO : "integra"
    MINISTERIO ||--o{ SUBGRUPO_MINISTERIO : "clases"
    MINISTERIO ||--o{ CRONOGRAMA_ACTIVIDAD : "horarios"
    MINISTERIO ||--o{ ASIGNACION_TAREA_MINISTERIO : "tareas"
    SUBGRUPO_MINISTERIO ||--o{ ASIGNACION_SUBGRUPO : "miembros_clase"
    SUBGRUPO_MINISTERIO ||--o{ ENCUENTRO_SUBGRUPO : "encuentros_clase"
    ENCUENTRO_SUBGRUPO ||--o{ ASISTENCIA_SUBGRUPO : "asistencia"

    CELULA ||--o{ INTEGRANTE_CELULA : "integra"
    CELULA ||--o{ ENCUENTRO_CELULA : "reuniones"
    CELULA ||--o{ SEGUIMIENTO_CELULA : "acompanamiento"
    CELULA ||--o{ MATERIAL_CELULA : "recursos"
    SERIE_MATERIAL ||--o{ MATERIAL : "agrupa"
    MATERIAL ||--o{ MATERIAL_CELULA : "asignado_a"
    MATERIAL ||--o{ MATERIAL_BIBLIOTECA_MINISTERIO : "vinculado_a"
    MINISTERIO ||--o{ MATERIAL_BIBLIOTECA_MINISTERIO : "comparte_material"
    ENCUENTRO_CELULA ||--o{ ASISTENCIA_ENCUENTRO_CELULA : "asistencia"

    USUARIO ||--o{ AUDITORIA_SISTEMA : "actor"
    USUARIO ||--o| PREFERENCIA_NOTIFICACION_ADMIN : "configura"
    USUARIO ||--o{ SUSCRIPCION_PUSH : "dispositivos"
    USUARIO ||--o{ LOG_NOTIFICACION : "cooldown"
    USUARIO ||--o{ NOTA_PASTORAL_CONFIDENCIAL : "autor_rn06"
    NOTA_PASTORAL_CONFIDENCIAL ||--o{ ACCESO_COMPARTIDO_NOTA : "acl"
    NOTA_PASTORAL_CONFIDENCIAL ||--o{ AUDITORIA_ACCESO_CONFIDENCIAL : "auditoria_ciega"
    PROCESO_PASTORAL ||--o{ PROCESO_PASTORAL_PARTICIPANTE : "participantes"

    PERSONA {
        uuid id PK
        string dni UK "Normalizado sin puntos (nullable)"
        string nombre
        string apellido
        string telefono "Normalizado (nullable)"
        string email "Nullable"
        date fecha_nacimiento "Nullable"
        string barrio_zona "Nullable"
        string domicilio "Nullable (v1.7.0)"
        string tutor_nombre "Nullable (v1.7.0)"
        string telefono_emergencia "Nullable (v1.7.0)"
        enum estado_actual "7 estados RN-02"
        boolean en_disciplina "Exclusivo pastor/admin"
        boolean eliminado "Borrado logico RN-04"
    }

    USUARIO {
        uuid id PK
        uuid persona_id FK "Nullable 1:1"
        string email UK
        string password_hash
        enum rol "ADMIN_PASTOR | LIDER_MINISTERIO | SERVIDOR | MIEMBRO"
        boolean es_anciano_o_pastor "Habilita RN-06"
        boolean es_super_admin "Rollback auditoria"
        string avatar_url "Supabase Storage"
        json preferencias_notificaciones
        boolean activo
    }

    AUDITORIA_SISTEMA {
        uuid id PK
        string modulo "Personas | Ministerios | Celulas | Agenda | Usuarios | Config"
        string tipo_evento
        string entidad_tipo
        string entidad_id
        string resumen
        json metadata "snapshotAntes, snapshotDespues, diff"
        boolean reversible "Default false"
        boolean revertido "Default false"
        timestamp revertido_en "Nullable"
        string revertido_por_usuario_id "Nullable"
        string evento_reversion_id "Nullable"
    }

    PREFERENCIA_NOTIFICACION_ADMIN {
        uuid id PK
        uuid usuario_id FK UK
        json preferencias
    }

    CODIGO_UNION_IGLESIA {
        uuid id PK
        uuid iglesia_id FK
        string codigo UK "QR / Taller"
        timestamp expira_en
        boolean activo
    }

    NOTA_PASTORAL_CONFIDENCIAL {
        uuid id PK
        uuid persona_id FK
        uuid autor_usuario_id FK "Propietario exclusivo RN-06"
        string titulo_resumen "Etiqueta neutra"
        text contenido_cifrado "AES-256-GCM"
        boolean archivada
    }

    AUDITORIA_ACCESO_CONFIDENCIAL {
        uuid id PK
        uuid nota_id FK
        uuid actor_usuario_id FK
        enum accion "CREACION | LECTURA | OTORGADO | REVOCADO | ARCHIVADA"
        timestamp fecha_evento "Sin contenido plano"
    }

    CRONOGRAMA_ACTIVIDAD {
        uuid id PK
        uuid ministerio_id FK "Nullable"
        string hora_inicio
        string hora_fin "Nullable (default +2h efectivo)"
    }

    CELULA {
        uuid id PK
        string horario "HH:MM nullable"
        string hora_fin "HH:MM nullable"
    }

    ENCUENTRO_CELULA {
        uuid id PK
        timestamp fecha_hora
        timestamp fecha_hora_fin "Nullable"
    }

    MATERIAL {
        uuid id PK
        boolean es_publico_iglesia "Default false (Fase 8)"
        boolean solo_lideres "Default false (Fase 8)"
        string categoria "ESTUDIO_BIBLICO | GUIA_CELULA | DEVOCIONAL | CAPACITACION | RECURSO_MINISTERIAL | LIBRO_MEDIA"
        string autor_nombre "Nullable (Fase 8)"
    }

    MATERIAL_BIBLIOTECA_MINISTERIO {
        uuid id PK
        uuid material_id FK
        uuid ministerio_id FK
        uuid asignado_por_usuario_id
    }
```
