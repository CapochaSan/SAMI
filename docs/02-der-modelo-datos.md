erDiagram
    PERSONA ||--o| USUARIO : "puede_tener_cuenta"
    PERSONA ||--o{ SEGUIMIENTO_OPERATIVO : "tiene_historial"
    PERSONA ||--o{ ASIGNACION_MINISTERIO : "sirve_en"
    MINISTERIO ||--o{ ASIGNACION_MINISTERIO : "integra"
    PERSONA ||--o{ NOTA_PASTORAL_CONFIDENCIAL : "es_sujeto_de"

    USUARIO ||--o{ SEGUIMIENTO_OPERATIVO : "registra"
    USUARIO ||--o{ NOTA_PASTORAL_CONFIDENCIAL : "es_autor_exclusivo"
    NOTA_PASTORAL_CONFIDENCIAL ||--o{ ACCESO_COMPARTIDO_NOTA : "otorga_acl"
    USUARIO ||--o{ ACCESO_COMPARTIDO_NOTA : "recibe_lectura"
    NOTA_PASTORAL_CONFIDENCIAL ||--o{ AUDITORIA_ACCESO_CONFIDENCIAL : "registra_evento"
    USUARIO ||--o{ AUDITORIA_ACCESO_CONFIDENCIAL : "ejecuta_accion"

    PERSONA {
        uuid id PK
        string nombre
        string apellido
        string telefono UK "Normalizado VO"
        string email "Opcional RN-01"
        date fecha_nacimiento
        enum estado_actual "VISITANTE_NUEVO..INACTIVO"
        enum estado_previo_inactivo "Nullable"
        date fecha_primera_visita
        date fecha_bautismo "Nullable RN-02"
        enum tipo_incorporacion "LOCAL | TRASLADO"
        string iglesia_origen "Nullable"
        uuid aprobado_por_usuario_id FK "Nullable RN-02"
        timestamp created_at
        timestamp updated_at
    }

    USUARIO {
        uuid id PK
        uuid persona_id FK "Nullable 1:1"
        string email UK
        string password_hash
        enum rol "ADMIN_PASTOR | LIDER_MINISTERIO | SERVIDOR | MIEMBRO"
        boolean es_anciano_o_pastor "Habilita RN-06"
        boolean activo
        timestamp created_at
    }

    MINISTERIO {
        uuid id PK
        string nombre UK
        string descripcion
        boolean es_sensible "True = Sin excepciones RN-03"
        boolean activo
    }

    ASIGNACION_MINISTERIO {
        uuid id PK
        uuid persona_id FK
        uuid ministerio_id FK
        enum rol_en_ministerio "Siervo Encargado (TITULAR_LIDER) | Siervo (SERVIDOR_COLABORADOR) | ASISTENTE_MINISTERIO"
        boolean es_encargado "Derivado en dominio/API: true si rol_en_ministerio = TITULAR_LIDER"
        boolean es_excepcion_autorizada "RN-03"
        string justificacion_excepcion "Nullable"
        uuid autorizado_por_usuario_id FK
        date fecha_alta
        date fecha_baja "Nullable"
        boolean activa
    }

    SEGUIMIENTO_OPERATIVO {
        uuid id PK
        uuid persona_id FK
        uuid autor_usuario_id FK
        enum tipo_evento "VISITA | LLAMADA | CAMBIO_ESTADO | ASIGNACION"
        enum estado_tarea "PENDIENTE | CONTACTADO | CERRADO"
        text nota_operativa "Visible por RBAC RN-04"
        timestamp fecha_registro
    }

    NOTA_PASTORAL_CONFIDENCIAL {
        uuid id PK
        uuid persona_id FK
        uuid autor_usuario_id FK "Propietario exclusivo RN-06"
        string titulo_resumen "Etiqueta neutra"
        text contenido_cifrado "AES-256-GCM en reposo"
        timestamp created_at
        timestamp updated_at
    }

    ACCESO_COMPARTIDO_NOTA {
        uuid id PK
        uuid nota_id FK
        uuid usuario_destinatario_id FK
        uuid otorgado_por_usuario_id FK
        string motivo_compartido
        boolean activo "False al revocar"
        timestamp fecha_otorgamiento
        timestamp fecha_revocacion "Nullable"
    }

    AUDITORIA_ACCESO_CONFIDENCIAL {
        uuid id PK
        uuid nota_id FK
        uuid actor_usuario_id FK
        enum accion "CREACION | LECTURA | ACCESO_OTORGADO | ACCESO_REVOCADO"
        timestamp fecha_evento "Auditoria ciega sin contenido"
    }
