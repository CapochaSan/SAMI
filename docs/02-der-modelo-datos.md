# 02 - Diagrama Entidad-Relación (DER) — SAMI `v2.10.1` ("Ecosistema Unificado")

Refleja el modelo real persistido en `SAMI/apps/api/prisma/schema.prisma` (Variante C.1: Core Congregacional + Biblioteca + Bounded Context `campamentos` `camp_*`). Las tablas confidenciales (**RN-06**) están estrictamente aisladas de `SeguimientoOperativo`, `AuditoriaSistemaRecord` y del Bounded Context `campamentos` (`camp_*` y usuarios `SOLO_CAMPAMENTO`).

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
        enum rol "ADMIN_PASTOR | ADMIN_SISTEMA | PASTOR_ANCIANO | LIDER_MINISTERIO | SERVIDOR | MIEMBRO"
        enum estado_vinculacion "ACTIVO_EN_IGLESIA | SIN_IGLESIA | SOLO_CAMPAMENTO"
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

    SERIES_MATERIAL {
        uuid id PK
        uuid iglesia_id FK
        uuid ministerio_id FK "Nullable (Fase 10: General o por ministerio)"
        string titulo
        string descripcion "Nullable"
        int orden
        boolean activa
    }

    MATERIALES_SERIES {
        uuid id PK
        uuid material_id FK "UK(material_id, serie_id) — N:M (Fase 10)"
        uuid serie_id FK
        int orden_leccion "Nullable"
        datetime created_at
    }

    MATERIAL ||--o{ MATERIALES_SERIES : "pertenece_a_series"
    SERIES_MATERIAL ||--o{ MATERIALES_SERIES : "agrupa_materiales"
    MINISTERIO ||--o{ SERIES_MATERIAL : "series_propias_opcional"

    IGLESIA ||--o{ CAMP_CAMPAMENTOS : "organiza"
    MINISTERIO ||--o{ CAMP_CAMPAMENTOS : "vincula_opcional"
    CAMP_CAMPAMENTOS ||--o{ CAMP_EQUIPOS_STAFF : "equipo"
    CAMP_CAMPAMENTOS ||--o{ CAMP_INVITACIONES_EXTERNAS : "invitaciones"
    CAMP_CAMPAMENTOS ||--o{ CAMP_PLANES_CUOTAS : "planes"
    CAMP_CAMPAMENTOS ||--o{ CAMP_INSCRIPCIONES : "inscriptos"
    CAMP_CAMPAMENTOS ||--o{ CAMP_PAGOS : "pagos"
    CAMP_CAMPAMENTOS ||--o{ CAMP_MOVIMIENTOS_CAJA : "caja"
    CAMP_CAMPAMENTOS ||--o{ CAMP_GRUPOS : "grupos"
    CAMP_CAMPAMENTOS ||--o{ CAMP_VEHICULOS : "vehiculos"
    CAMP_CAMPAMENTOS ||--o{ CAMP_CRONOGRAMA_CATEGORIAS : "categorias"
    CAMP_CAMPAMENTOS ||--o{ CAMP_CRONOGRAMA_ACTIVIDADES : "actividades"
    CAMP_CAMPAMENTOS ||--o{ CAMP_MAPA_PINES : "pines_mapa"
    CAMP_CAMPAMENTOS ||--o{ CAMP_CAMPAMENTOS : "clonado_desde"
    CAMP_GRUPOS ||--o{ CAMP_MAPA_PINES : "ubicada_en_mapa"
    PERSONA ||--o{ CAMP_INSCRIPCIONES : "identidad_unica"
    USUARIO ||--o{ CAMP_EQUIPOS_STAFF : "participa_staff"
    CAMP_INSCRIPCIONES ||--o{ CAMP_PAGOS : "abona"
    CAMP_PLANES_CUOTAS ||--o{ CAMP_INSCRIPCIONES : "plan_opcional"
    CAMP_INSCRIPCIONES ||--o{ CAMP_INSCRIPCIONES_GRUPOS : "asignacion_nm"
    CAMP_GRUPOS ||--o{ CAMP_INSCRIPCIONES_GRUPOS : "incluye"
    CAMP_VEHICULOS ||--o{ CAMP_PASAJEROS_VEHICULOS : "transporta"
    CAMP_INSCRIPCIONES ||--o{ CAMP_PASAJEROS_VEHICULOS : "viaja"
    CAMP_CRONOGRAMA_CATEGORIAS ||--o{ CAMP_CRONOGRAMA_ACTIVIDADES : "clasifica"

    CAMP_CAMPAMENTOS {
        uuid id PK
        uuid iglesia_id FK
        uuid reunion_agenda_id FK UK "1:1 opcional"
        int legacy_saac_id UK "ETL idempotente"
        decimal costo_base "Decimal(12,2)"
        decimal costo_profe "Decimal(12,2)"
        enum estado "BORRADOR | ACTIVO | FINALIZADO | ARCHIVADO"
        boolean permitir_solapamiento_cronograma
        json hitos_cronograma_por_dia
        text mapa_predio_url "Nullable (v2.6.0)"
        text mapa_predio_path "Nullable (Storage bucket:path / local:...)"
        timestamp mapa_predio_actualizado_en "Nullable"
        uuid clonado_desde_campamento_id FK "Nullable autorrelación SetNull"
    }

    CAMP_MAPA_PINES {
        uuid id PK
        uuid campamento_id FK "Cascade"
        enum tipo "HABITACION | COMEDOR | BOTIQUIN | BANOS | PUNTO_ENCUENTRO | DEPORTES | ACTIVIDAD | RESTRINGIDA | OTRO"
        uuid grupo_id FK "Nullable SetNull; UK(campamento_id, grupo_id)"
        varchar titulo "Max 100"
        varchar nota "Nullable max 255"
        decimal x_pct "Decimal(5,2) 0..100"
        decimal y_pct "Decimal(5,2) 0..100"
    }

    CAMP_EQUIPOS_STAFF {
        uuid id PK
        uuid campamento_id FK
        uuid usuario_id FK
        enum rol_campamento "6 roles"
        boolean activo
    }

    CAMP_INSCRIPCIONES {
        uuid id PK
        uuid campamento_id FK
        uuid persona_id FK
        uuid plan_cuotas_id FK "Nullable por defecto"
        uuid tarifa_diferenciada_id FK "Nullable (catálogo)"
        enum rol "5 roles"
        decimal costo_personalizado "Nullable"
        varchar motivo_costo_personalizado "Obligatorio >=5 chars si manual"
        int legacy_saac_id
    }

    CAMP_TARIFAS_DIFERENCIADAS {
        uuid id PK
        uuid campamento_id FK
        varchar nombre
        varchar descripcion "Nullable"
        decimal monto "Decimal(12,2)"
        boolean activa
    }

    CAMP_VEHICULOS {
        uuid id PK
        uuid campamento_id FK
        uuid responsable_inscripcion_id FK "Nullable (inscripto)"
        varchar responsable_nombre "Nullable"
        varchar responsable_telefono "Nullable (sanitizado)"
    }

    CAMP_PAGOS {
        uuid id PK
        uuid campamento_id FK
        uuid inscripcion_id FK
        decimal monto "Decimal(12,2)"
        int legacy_saac_id
    }

    CAMP_MOVIMIENTOS_CAJA {
        uuid id PK
        uuid campamento_id FK
        enum tipo "VENTA | OFRENDA | EGRESO | AJUSTE"
        decimal monto "Decimal(12,2)"
        int legacy_saac_id
    }

    MATERIAL_USUARIO_ESTADO {
        uuid id PK
        uuid usuario_id FK "UNIQUE con material_id"
        uuid material_id FK "ON DELETE CASCADE"
        uuid ministerio_id FK "Nullable (ON DELETE SET NULL)"
        boolean es_favorito "Default false"
        boolean en_lectura "Default false"
        timestamp ultima_actividad_en "Indexado con (usuario_id, ...)"
        timestamp created_at
        timestamp updated_at
    }
```

> **Tabla `materiales_usuario_estado` (Fase 11 — migración `20261229120000_fase11_material_usuario_estado`):** almacena estado personal de lectura y favoritos por usuario sobre materiales de biblioteca. Posee restricción `UNIQUE (usuario_id, material_id)` e índices en `(usuario_id, es_favorito)`, `(usuario_id, en_lectura)`, `(usuario_id, ministerio_id)` y `(material_id)`.
>
> **Ampliación Mapa del Predio (Fase 13 — migración `20261230030000_fase13_mapa_lienzo_y_pines_custom`):**
> - Enum `TipoPinMapaPredio` ampliado de forma aditiva con `SUM`, `PILETA`, `CANCHA` y `PERSONALIZADO`.
> - `camp_campamentos` incorpora `mapa_modo` (`"IMAGEN" | "LIENZO"`, default `"IMAGEN"`), `mapa_elementos_json` (`Json?` con los elementos del constructor SVG 2D) y `mapa_config_json` (`Json?` con `gridSize`, `mostrarGrilla`, `colorFondo`).
> - `camp_mapa_pines` incorpora `icono_personalizado` (`varchar?`, whitelist explícita de 33 íconos Lucide) y `color_hex` (`varchar?`, formato `#RRGGBB`).
>
> **Ampliación Presencia en Tiempo Real (Fase 14 — migración `20261231120000_fase14_usuario_last_seen_at`):**
> - `usuarios` incorpora `last_seen_at` (`TIMESTAMP(3)`, nullable) e índice compuesto `usuarios_iglesia_id_last_seen_at_idx` en `(iglesia_id, last_seen_at)` para soportar consultas de presencia con escritura *throttled* (máx. 1 `UPDATE` cada 180 segundos por usuario) sin almacenar rutas ni URLs.
>
> **Ampliación Turnos de Servidores y Alertas por Ausencias (Fase 15 — migración `20261231160000_fase15_turnos_y_alertas_ausencias`):**
> - `iglesias` incorpora `umbral_ausencias_consecutivas` (`INT NOT NULL DEFAULT 3`).
> - `celulas` y `subgrupos_ministerio` incorporan `umbral_ausencias_consecutivas` (`INT NULL`, override opcional sobre el valor de la iglesia).
> - Nuevos enums: `EstadoAsignacionTurnoDb` (`PENDIENTE | CONFIRMADO | RECHAZADO`), `AmbitoAlertaAusenciaDb` (`CELULA | SUBGRUPO`) y `AccionAlertaAusenciaDb` (`CONTACTADO_WHATSAPP | SEGUIMIENTO_RN04 | ATENDIDA`).
> - Nueva tabla `asignaciones_turno_reunion`: `id`, `iglesia_id`, `reunion_agenda_id`, `persona_id`, `rol_turno`, `estado`, `notas`, `motivo_rechazo`, `confirmado_en`, `asignado_por_usuario_id`, `created_at`, `updated_at` (restricción `UNIQUE(reunion_agenda_id, persona_id, rol_turno)` e índices por `(iglesia_id, persona_id, estado)` y `(reunion_agenda_id)`).
> - Nueva tabla `alertas_ausencia_gestion`: `id`, `iglesia_id`, `ambito`, `ambito_id`, `persona_id`, `ultimo_encuentro_evaluado_id`, `accion`, `nota_breve`, `gestionada_por_usuario_id`, `gestionada_en` (restricción `UNIQUE(ambito, ambito_id, persona_id)`).
>
> **Ampliación Plantillas de Turnos, Lazy Materialization y Delegación (Fase 16 — migración `20261231200000_fase16_plantillas_turnos_y_delegacion`):**
> - `asignaciones_ministerio` incorpora `puede_gestionar_turnos` (`BOOLEAN NOT NULL DEFAULT false`) para delegación puntual desde un Líder hacia un siervo.
> - `reuniones_agenda` incorpora `solo_turnos` (`BOOLEAN NOT NULL DEFAULT false`) y restricción `UNIQUE(cronograma_origen_id, fecha_ocurrencia_original)` para *Lazy Materialization* idempotente.
> - Nuevas tablas:
>   - `grupos_tareas_turno`: `id`, `iglesia_id`, `ministerio_id?`, `nombre`, `descripcion?`, `color_hex?`, `orden`, `activo`.
>   - `tareas_turno_plantilla`: `id`, `grupo_tareas_id`, `nombre`, `cupo_maximo?` (`null` = ilimitado), `orden`, `activa`.
>   - `cronograma_grupos_tareas`: suscripciones por defecto `cronograma_actividad_id ↔ grupo_tareas_id`.
>   - `reunion_grupos_tareas`: grupos asociados a una reunión materializada o especial `reunion_agenda_id ↔ grupo_tareas_id`.
> - `asignaciones_turno_reunion` incorpora FKs opcionales `grupo_tareas_id` y `tarea_plantilla_id` (`ON DELETE SET NULL`, preservando intactas las filas históricas previas).
>
> **Ampliación Configuración de Tareas por Rutina Fija (Fase 16B — migración `20261231220000_fase16b_config_tareas_por_rutina`):**
> - Nueva tabla `cronograma_grupo_tareas_config` (`CRONOGRAMA_GRUPO_TAREA_CONFIG`): `id`, `cronograma_grupo_tareas_id`, `tarea_plantilla_id`, `habilitada` (`BOOLEAN NOT NULL DEFAULT true`), `cupo_maximo_override` (`INT NULL`), `created_at`, `updated_at` (restricción `UNIQUE(cronograma_grupo_tareas_id, tarea_plantilla_id)` con `ON DELETE CASCADE`).
> - Almacenamiento **esparcido**: la ausencia de fila equivale a herencia del default (`habilitada = true` y `cupoMaximo` base de `tareas_turno_plantilla`). Al volver una tarea al estado default se elimina la fila.
>
> **Ampliación Cancionero Congregacional y Setlists por Reunión (Fase 17 / `v2.12.0` — migración `20261231230000_fase17_cancionero_y_setlists`):**
> - Nueva tabla `canciones`: `id`, `iglesia_id`, `origen_externo_id?`, `titulo`, `titulo_normalizado`, `artista?`, `autor?`, `tonalidad_base?`, `bpm?`, `compas?`, `letra_limpia`, `letra_con_acordes?`, `formato_acordes` (`LINEAS | CHORDPRO`), `url_youtube?`, `url_spotify?`, `notas?`, `etiquetas` (`TEXT[]` + índice GIN), `activa`, `creado_por_id`, `creado_en`, `actualizado_en`. Índices por `(iglesia_id, activa, titulo_normalizado)`, `(iglesia_id, origen_externo_id)`, `(iglesia_id, tonalidad_base)` e índice trigrama opcional sobre `public.immutable_unaccent(lower("titulo"))`.
> - Nueva tabla `reunion_canciones`: `id`, `reunion_agenda_id` (`ON DELETE CASCADE`), `cancion_id` (`ON DELETE CASCADE`), `orden`, `tonalidad_fecha?`, `notas_equipo?`, `agregado_por_id`, `creado_en`, `actualizado_en`. Índices por `(reunion_agenda_id, orden)` y `(cancion_id)`.
> - Relaciones inversas aditivas en `iglesias`, `usuarios` y `reuniones_agenda`. Aislamiento total respecto a **RN-06**.
>
> **Ampliación Centro de Notificaciones Híbrido y Promoción de Portada (Fase 19 / `v2.14.0` — migración `20270101000000_fase19_notificaciones_y_portada`):**
> - Nuevo enum `TipoNotificacionUsuarioDb` (`MENSAJE_PASTORAL | TURNO_ASIGNADO | TURNO_RECHAZADO | REUNION_ACTUALIZADA | RECORDATORIO_SISTEMA`).
> - Nueva tabla `notificaciones_usuario` (`NOTIFICACION_USUARIO`): `id`, `iglesia_id` (`ON DELETE CASCADE`), `destinatario_usuario_id` (`ON DELETE CASCADE`), `emisor_usuario_id?` (`ON DELETE SET NULL`), `tipo`, `titulo` (`VARCHAR(120)`), `cuerpo` (`VARCHAR(500)`), `enlace_ruta?` (`VARCHAR(255)`), `clave_dedupe?` (`VARCHAR(120)`), `leida_en?`, `archivada_en?`, `created_at`.
> - Índices compuestos en `(destinatario_usuario_id, archivada_en, created_at)` e `(iglesia_id, destinatario_usuario_id, leida_en)`.
> - Backfill SQL idempotente sobre `usuarios.configuracion_dashboard` para ubicar `PORTADA_IGLESIA` en el índice `0` (visible) por única vez y estampar `portadaPromovidaV214: true` sin pisar preferencias futuras ni el orden de los demás widgets.
>
> **Ampliación Plan de Lectura Anual Personal (Fase 20 / `v2.15.0` — migración `20270102000000_fase20_plan_lectura_anual`):**
> - Nueva tabla `plan_lectura_dias` (`PLAN_LECTURA_DIA`): `dia_del_anio` (`INT PK`, `1..365`), `mes` (`INT`), `dia` (`INT`), `pasaje_nt`, `pasaje_at`, `pasaje_complementario` (índice único `(mes, dia)`). Poblada por `prisma/seeds/reading-plan-seed.ts` (365 días idempotentes).
> - Nueva tabla `plan_lectura_progreso` (`PLAN_LECTURA_PROGRESO`): `id`, `usuario_id` (`ON DELETE CASCADE`), `anio` (`INT`), `dia_del_anio` (`INT`), `nt_leido` (`BOOLEAN`), `at_leido` (`BOOLEAN`), `complementario_leido` (`BOOLEAN`), `actualizado_en`. Restricción `UNIQUE(usuario_id, anio, dia_del_anio)` e índice `(usuario_id, anio)`. Sin filas cuando los 3 pasajes quedan en `false`.
> - Nueva tabla `plan_lectura_preferencias` (`PLAN_LECTURA_PREFERENCIA`): `usuario_id` (`PK`, `ON DELETE CASCADE`), `recordatorio_activo` (`BOOLEAN DEFAULT false`), `hora_recordatorio` (`VARCHAR(5) DEFAULT '08:00'`), `ultimo_envio_fecha` (`VARCHAR(10)` nullable), `actualizado_en`. Índice `(recordatorio_activo, hora_recordatorio)`.
> - Relación inversa aditiva en `usuarios`. Sin referencias a `iglesias`, `AuditoriaSistema` ni **RN-06**.
>
> **Ampliación Fecha de Inicio Desacoplada en Plan de Lectura (`v2.16.0` — migración `20270103000000_fase21_plan_lectura_modo_inicio`):**
> - `plan_lectura_preferencias` incorpora de forma 100% aditiva `modo_inicio` (`VARCHAR(20) NOT NULL DEFAULT 'calendar'`, valores `"calendar" | "from_day_1"`) y `fecha_inicio_personalizada` (`VARCHAR(10)` nullable, formato `"YYYY-MM-DD"`).
> - En modo `"from_day_1"`, `ciclo_anio` corresponde al año de `fecha_inicio_personalizada` para preservar progreso intacto al cruzar de año.
>
> **Ampliación Portal de Miembros (`v2.17.0` — Fase 21 — migración `20270104000000_fase21_portal_miembros`):**
> - Columna aditiva nullable `info_portal_json` (`JSONB`) en `iglesias`: `{ direccion?, mapaUrl? (solo https://), horariosHabituales: [{ dia, horario, titulo, lugar? }] }`.
> - Nueva tabla `anuncios_iglesia` (`AnuncioIglesiaRecord`): `id`, `iglesia_id` (`ON DELETE CASCADE`), `titulo` (`VARCHAR(140)`), `cuerpo` (`VARCHAR(1000)`), `fijado` (`BOOLEAN DEFAULT false`), `visible` (`BOOLEAN DEFAULT true`), `expira_en` (`TIMESTAMP(3)` nullable), `enlace_ruta` (`VARCHAR(255)` nullable), `creado_por_usuario_id` (`ON DELETE SET NULL`), `created_at`, `updated_at`. Índice `(iglesia_id, visible, fijado, created_at)`.
> - Nueva tabla `contactos_iglesia` (`ContactoIglesiaRecord`): `id`, `iglesia_id` (`ON DELETE CASCADE`), `area` (`VARCHAR(80)`), `nombre` (`VARCHAR(100)` nullable), `telefono` (`VARCHAR(40)` nullable), `whatsapp` (`VARCHAR(40)` nullable), `email` (`VARCHAR(120)` nullable), `descripcion` (`VARCHAR(200)` nullable), `orden` (`INT DEFAULT 0`), `visible` (`BOOLEAN DEFAULT true`), `created_at`, `updated_at`. Índice `(iglesia_id, visible, orden)`.
> - Sin referencias a `NotaPastoralConfidencial`, `AccesoCompartidoNota` ni **RN-06**.
>
> **Ampliación Portal Avanzado, Carrusel de Anuncios y Solicitudes Pastorales RN-06 (`v2.18.0` — Fase 22 — migración `20270105000000_fase22_portal_carrusel_y_rn06`):**
> - Nuevos enums: `CtaTipoAnuncioDb` (`NINGUNO | LINK_EXTERNO | WHATSAPP | RUTA_INTERNA`), `TipoObjetivoSuscripcionPortalDb` (`REUNIONES_GENERALES | MINISTERIO | CRONOGRAMA`), `TipoSolicitudAcompanamientoDb` (`ORACION | CHARLA_PERSONAL | CONSEJERIA | VISITA | OTRO`), `PreferenciaContactoAcompanamientoDb` (`WHATSAPP | LLAMADA | PRESENCIAL`) y `EstadoSolicitudAcompanamientoDb` (`PENDIENTE | EN_CONTACTO | ATENDIDA | ARCHIVADA`).
> - `anuncios_iglesia` incorpora columnas aditivas: `ministerio_id?` (`ON DELETE SET NULL`), `mostrar_en_portal_miembros` (`BOOLEAN DEFAULT true`), `imagen_web_url?`, `imagen_web_storage_path?`, `imagen_mobile_url?`, `imagen_mobile_storage_path?`, `cta_tipo` (`CtaTipoAnuncioDb DEFAULT 'NINGUNO'`), `cta_texto?`, `cta_url?`.
> - `contactos_iglesia` incorpora columnas aditivas: `persona_id?` (`ON DELETE SET NULL`) y `sincronizar_con_persona` (`BOOLEAN DEFAULT true`).
> - `iglesias.info_portal_json` suma `cronogramasPortalIds: string[]` (opcional, default `[]`).
> - Nueva tabla `suscripciones_agenda_portal` (`SuscripcionAgendaPortalRecord`): `id`, `iglesia_id`, `usuario_id`, `tipo_objetivo`, `objetivo_id?`, `clave_objetivo` (`VARCHAR(80)`), `recibir_push` (`BOOLEAN DEFAULT true`), `created_at`, `updated_at` (`UNIQUE(usuario_id, clave_objetivo)`).
> - Nueva tabla aislada **RN-06** `solicitudes_acompanamiento_pastoral` (`SolicitudAcompanamientoRecord`): `id`, `iglesia_id`, `usuario_id`, `persona_id?`, `tipo`, `mensaje_cifrado?` (`TEXT`, cifrado `AES-256-GCM`), `preferencia_contacto`, `disponibilidad_horaria?`, `estado`, `atendida_por_usuario_id?`, `atendida_en?`, `created_at`, `updated_at`. Jamás se expone en `AuditoriaSistema`, SWR ni Service Worker.
>
> **Nota post-cutover (`v2.18.0` — Fase 22):** Las columnas `legacy_saac_id` y `legacy_tabla` en las tablas `camp_*` se preservan intactas para trazabilidad histórica e idempotencia. Todas las migraciones de Fases 13–22 son 100% aditivas.
