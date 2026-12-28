# Reglas de Datos: Qué se Guarda y Cómo se Procesa

> **Ámbito:** Modelo de Datos, Privacidad, Trazabilidad (RN-04) y Secreto Pastoral (RN-06)  
> **Última actualización:** Diciembre 2026

Este documento detalla con transparencia qué datos almacena SAMI, con qué finalidad pastoral se procesan, qué campos son opcionales, cómo se separan los datos operativos de los confidenciales y cómo se gestionan las bajas y exportaciones.

---

## 1. Inventario de Datos Almacenados

### 1.1 Personas (`personas`)
Representa a cada visitante, asistente, miembro o líder vinculado a la congregación.

| Dato | Obligatorio | Procesamiento / Normalización | Finalidad |
| :--- | :---: | :--- | :--- |
| **Nombre y Apellido** | Sí | Limpieza de espacios; indexado con `unaccent` + `pg_trgm` para búsqueda tolerante a tildes | Identificación y directorio congregacional |
| **Teléfono celular** | **No** (opcional) | Si se ingresa, se normaliza a formato estándar (`Telefono`); si no posee (niños/adolescentes), se guarda `NULL` | Contacto de bienvenida, seguimiento y saludos por WhatsApp |
| **Correo electrónico** | No | Normalizado en minúsculas y validado cuando existe | Comunicación institucional |
| **Fecha de nacimiento** | No | Almacenada como fecha pura (UTC sin desfase horario) | Cumpleaños del mes, recordatorios y estadísticas por rango etario |
| **Sexo y Estado civil** | No | Catálogo controlado (`MASCULINO`/`FEMENINO`; `SOLTERO`/`CASADO`/etc.) | Organización de ministerios (ej. matrimonios, varones, mujeres) y filtros |
| **DNI (`dni`)** | No | Solo dígitos (sin puntos ni espacios), único cuando existe; visible y editable en la Ficha de Persona | Identificación unívoca y matching con SAAC (campamentos y seguro) |
| **Barrio / Zona (`barrioZona`)** | No | Texto libre normalizado (hasta 120 caracteres) | Ubicación pastoral, visitas y organización de células por cercanía |
| **Domicilio (`domicilio`)** | No | Texto libre opcional (hasta 255 caracteres); sincronizado no destructivamente con SAAC | Ficha operativa, visitas y planillas de campamento |
| **Padre / Madre / Tutor (`tutorNombre`)** | No | Texto libre opcional (hasta 200 caracteres) | Contacto de referencia para niños y adolescentes |
| **Teléfono de emergencia (`telefonoEmergencia`)** | No | Teléfono normalizado opcional (hasta 50 caracteres); distinto del celular personal cuando corresponde | Emergencias, campamentos y cuidado pastoral |
| **Discipulador asignado (`discipulador_id`)** | No | Relación auto-referencial a otra `Persona` (impide auto-asignación) | Acompañamiento 1 a 1 y cálculo del indicador derivado `tieneDiscipulador` |
| **Situación congregacional (7 estados)** | Sí | Máquina de estados cerrada: `VISITANTE_NUEVO`, `ASISTENTE_RECURRENTE`, `EN_DISCIPULADO`, `MIEMBRO_BAUTIZADO`, `INACTIVO`, `TRASLADADO`, `FALLECIDO` (terminal). El liderazgo/servicio no es un estado sino un indicador derivado (`estaSirviendo`) de ministerios y células activos | Acompañamiento pastoral, reglas de servicio (RN-03) y cierre automático de asignaciones activas en bajas/salidas |
| **Disciplina pastoral (`en_disciplina`, `fecha_inicio_disciplina`, `motivo_disciplina`)** | No | **Exclusivo de `ADMIN_PASTOR` y Ancianos (`esAncianoOPastor`)**; nunca se expone a otros roles ni se escribe en el seguimiento operativo público | Cuidado y restauración pastoral reservada |
| **Primera visita** | No | Puede quedar vacía para miembros antiguos cuya fecha inicial se desconoce | Antigüedad y seguimiento de nuevos visitantes |
| **Fecha de bautismo e Iglesia de origen** | No | Opcionales en registro inicial y editables luego; tipo de incorporación (`BAUTISMO_LOCAL` o `TRASLADO_CERTIFICADO`) | Registro de membresía (RN-02) |

### 1.2 Grupos Familiares (`grupos_familiares` e `integrantes_familia`)
- Almacena el nombre de la familia (ej. *"Familia Gómez"*) y los vínculos entre personas registradas con rol (`PADRE`, `MADRE`, `ESPOSO`, `ESPOSA`, `HIJO`, `INTEGRANTE`).
- Impide duplicar la misma persona dos veces en un mismo grupo familiar.

### 1.3 Ministerios y Asignaciones (`ministerios` y `asignaciones_ministerio`)
- Nombre, descripción, bandera `esSensible` (ej. Niños, Adolescentes, Consejería), color institucional y logo (imagen validada).
- Asignaciones unificadas en **Siervos** (con bandera booleana `esEncargado`) y **Asistentes del Ministerio**:
  - **`TITULAR_LIDER` (`Siervo · Encargado`)** y **`SERVIDOR_COLABORADOR` (`Siervo`)**: exigen `MIEMBRO_BAUTIZADO` (en áreas de apoyo admite excepción RN-03 justificada por `ADMIN_PASTOR`).
  - **`ASISTENTE_MINISTERIO`**: personas a las que sirve el ministerio; no exige bautismo (admite cualquier estado activo).

### 1.4 Seguimiento Operativo (`seguimientos_operativos` y `suscripciones_seguimiento`) — RN-04
- Registra el historial auditable de acciones administrativas y de bienvenida: fecha, tipo de contacto (`LLAMADA`, `WHATSAPP`, `VISITA_PERSONAL`, `NOTA_ADMINISTRATIVA`, etc.), usuario autor y nota breve **no confidencial**.
- Las suscripciones definen qué líderes hacen seguimiento activo a qué personas para evitar ruido en la bandeja compartida.

### 1.5 Consejería Confidencial (`notas_pastorales_confidenciales`, `reglas_comparticion_consejeria`, `accesos_compartidos_nota`, `auditoria_acceso_confidencial`) — RN-06
- **Aislamiento total:** Vive en tablas completamente separadas de `seguimientos_operativos`.
- **Contenido cifrado:** El texto se cifra con **AES-256-GCM** antes de persistirse en la base de datos.
- **Catálogo cerrado de 5 categorías:** Toda nota se clasifica únicamente en `ACOMPANAMIENTO` (valor por defecto), `MATRIMONIAL_FAMILIAR`, `CRISIS_SALUD`, `DISCIPLINA` o `SEGUIMIENTO_PASTORAL`.
- **Título resumen neutro y archivo:** Permite listar la nota sin exponer detalles íntimos y archivarla lógicamente (`archivada`, `fecha_archivado`) sin borrar el historial ni eliminar su cifrado.
- **Reglas de compartición y compromiso (`reglas_comparticion_consejeria`, `accesos_compartidos_nota`):** Registra el alcance (`INDIVIDUAL`, `PERSONA`, `LOTE_FILTRO`), la bandera opcional `incluir_futuras_notas`, el motivo pastoral, el estado de revocación lógica (`activa`, `fecha_revocacion`) y la marca de aceptación del compromiso de confidencialidad (`fecha_aceptacion_confidencialidad`).
- **Auditoría ciega:** Guarda quién creó, leyó, compartió, aceptó el compromiso, archivó/desarchivó o revocó acceso y cuándo (`CREACION`, `ACCESO_OTORGADO`, `ACCESO_REVOCADO`, `LECTURA_CONSULTADA`, `NOTA_ARCHIVADA`, `NOTA_DESARCHIVADA`, `CONFIDENCIALIDAD_ACEPTADA`), pero **jamás** registra el contenido de la nota.

### 1.6 Agenda y Reuniones (`cronogramas_reunion`, `reuniones_programadas`, `excepciones_cronograma`)
- Almacena horarios fijos semanales o mensuales (generales de la iglesia o por ministerio), excepciones/suspensiones, suscripciones de ministerios de apoyo (ej. Música o Ujieres en la Reunión General) y notas operativas de reuniones de equipo.

### 1.7 Usuarios, Invitaciones y Verificación (`usuarios`, `invitaciones_iglesia`, `codigos_verificacion_email`, `permisos_ministerio_usuario`)
- Correo, hash de contraseña (bcrypt), proveedor de acceso (`LOCAL`/`GOOGLE`), rol, estado activo, pertenencia a la iglesia y permisos de ministerios.
- Preferencias visuales (tema y logo preferido) se guardan **por usuario en el navegador**, sin alterar la apariencia de los demás miembros del equipo.

---

## 2. Cómo se Procesan los Datos

1. **Deduplicación inteligente:**
   - Al registrar visitantes en puerta o importar planillas Excel/CSV, SAMI busca coincidencias por **teléfono normalizado**, **correo electrónico** o **nombre y apellido (sin tildes ni mayúsculas)**.
   - En recepción rápida, si el teléfono ya existe, no duplica a la persona: suma una nueva nota de visita/reingreso.
   - En importación por lote, el usuario elige entre **Omitir existentes** o **Completar solo datos faltantes** (nunca sobrescribe datos ya cargados).
2. **Importación desde Excel / Google Sheets:**
   - El archivo `.xlsx`/`.xls`/`.csv` se lee localmente en el navegador del usuario; el archivo original **no se almacena** en ningún servidor.
   - Solo las filas confirmadas en la vista previa se envían como JSON validado a la API.
3. **Recordatorios automáticos de cumpleaños:**
   - Un proceso programado diario a las **08:00 AM** consulta qué personas activas cumplen años ese día y envía un resumen por correo únicamente a los líderes/pastores activos. Si no hay cumpleaños ese día, no se envía ningún correo.
4. **Búsqueda global (`Ctrl+K`):**
   - Indexa únicamente nombres/teléfonos de `personas` y nombres de `ministerios`.
   - **Nunca** indexa ni devuelve notas de consejería (RN-06).

---

## 3. Reglas de Exportación y Reportes

- Los reportes estadísticos y descargas (**PDF oficial** y **CSV compatible con Excel UTF-8 BOM**) aplican el alcance del rol:
  - `ADMIN_PASTOR`: congregación completa o filtrada por ministerio.
  - `LIDER_MINISTERIO`: únicamente los ministerios donde participa o tiene permiso explícito.
  - `SERVIDOR`: sin acceso a reportes estadísticos.
- **Cero fugas confidenciales:** Ningún gráfico, reporte PDF ni archivo CSV consulta, contabiliza ni exporta información de `notas_pastorales_confidenciales`.

---

## 4. Eliminación Auditada y Retención

- **Baja de personas por error de carga:** Un administrador puede eliminar un registro únicamente ingresando una **nota/motivo obligatorio**. La operación realiza un borrado seguro/auditado manteniendo la integridad del historial.
- **Personas que dejan de asistir, se trasladan o fallecen:** No se eliminan físicamente; pasan a **`INACTIVO`**, **`TRASLADADO`** o **`FALLECIDO`** (terminal irreversible) con nota obligatoria (RN-04), guardando `estadoPrevio` y cerrando automáticamente sus asignaciones activas en ministerios y células. Las personas en estado `FALLECIDO` quedan excluidas automáticamente de directorios operativos, cumpleaños y recordatorios.
- **Auditoría inmutable:** Los registros de `auditoria_acceso_confidencial` y revocaciones de `accesos_compartidos_nota` nunca se borran físicamente.
- **Transparencia legal:** El portal publica de forma accesible las páginas `/privacidad` (Política de Privacidad) y `/terminos` (Términos y Condiciones), junto con el aviso informativo de cookies técnicas de sesión.

---

## 5. Política No Destructiva de Sincronización SAMI ↔ SAAC (`v1.7.0`)

- **Nunca omitir personas sin DNI:** `GET /api/v1/integracion/saac/personas` devuelve también registros con `dni: null`.
- **Matching en cascada (`POST /api/v1/integracion/saac/visitantes`):**
  1. `samiPersonaId` (prioridad máxima).
  2. `dni` normalizado (solo dígitos).
  3. Nombre completo normalizado (sin tildes, minúsculas, tokenizado para tolerar orden `"Apellido Nombre"` vs `"Nombre Apellido"`).
- **No destructivo por defecto:** ni visitantes ni participaciones pueden pisar datos ya cargados en SAMI con `null`/vacío ni degradar el estado eclesiástico (`MIEMBRO_BAUTIZADO`, `EN_DISCIPULADO`, etc.). Solo se completan campos que estaban vacíos (`dni`, `telefono`, `fechaNacimiento`, `domicilio`, `tutorNombre`, `telefonoEmergencia`).
- **Trazabilidad:** las actualizaciones de `dni`, `domicilio`, `tutorNombre` y `telefonoEmergencia` se incluyen en el `diff` de `PERSONA_ACTUALIZADA` en `AuditoriaSistema`, compatibles con el rollback Super-Admin.
- **Sincronización selectiva y saneamiento de teléfonos:**
  - `sanitizePhone` y `formatWhatsAppUrl` viven centralizados en `@sami/contracts` (`packages/contracts/src/utils/phone.ts`). Limpian notación científica (`3.514595252e+9`), sufijos decimales `.0`/`.00` de Excel y separadores, preservando el `+` internacional explícito (`+55...`, `+1...`).
  - **Regla Córdoba (`351`):** cualquier número sin `+` explícito que comience en `351` (u otro código de área argentino) se normaliza a `549` + 10 dígitos para WhatsApp (nunca se trata como Portugal `+351`).
  - `POST /api/v1/integracion/saac/visitantes` acepta `fieldsToSync` (lista blanca de campos) y `allowOverwrite` (`false` por defecto: no sobrescribe datos existentes; solo en `true` actualiza campos con valor no vacío y registra `diff` auditable en `AuditoriaSistema`).

### Reglas de Datos de Fase 9 (v2.0.0)
- **Precedencia de Tarifas en Campamentos (`MontoMonetario` en centavos):** `MANUAL` (`costoPersonalizado != null && !tarifaDiferenciadaId`) > `CATALOGO` (`tarifaDiferenciadaId != null`) > `BASE` (`costoProfe` para `PROFE`, `costoBase` para el resto). Toda tarifa manual exige `motivoCostoPersonalizado` con al menos 5 caracteres (validado en dominio, Zod y UI).
- **Sincronización Biblioteca General ↔ Ministerio:** Un material con `esPublicoIglesia = true` y ministerio(s) vinculado(s) conserva su `ministerio_id` y filas en `materiales_biblioteca_ministerio` dentro de la misma transacción; `GET /materiales?contexto=ministerio` siempre contempla la tabla pivote.
- **Privacidad RN-06 y Vista Previa de Documentos:** La información de cifrado RN-06 en UI (`Cifrado RN-06`) no altera el aislamiento estricto ni agrega caché local. El visor `DocumentPreviewModal` carga `pdfjs-dist` únicamente de forma dinámica en cliente (`useEffect`) para evitar crashes SSR y nunca almacena notas confidenciales.

### Reglas de Datos de Fase 10 (Ecosistema Unificado)
- **Series N:M sin pérdida de datos:** Un `Material` puede pertenecer a múltiples `SerieMaterial` mediante `materiales_series` (`UNIQUE(material_id, serie_id)`, `orden_leccion` opcional). La migración `20261228120000_fase10_series_nm` realiza un backfill SQL idempotente desde `materiales.serie_id`. Al eliminar una serie solo se eliminan sus vínculos en `materiales_series` (y se limpia `serie_id` legacy si apuntaba a ella), preservando intactos los materiales y sus archivos.
- **Unicidad de vehículo por tramo (`409 CONFLICTO_TRAMO_VEHICULO`):** Una inscripción puede estar asignada como máximo a **1 vehículo en `IDA`** y **1 vehículo en `VUELTA`** dentro del mismo campamento. Intentar asignar un tramo ya ocupado en otro vehículo sin `reemplazarExistente: true` responde `409` con `{ code, message, conflictos }`. Con `reemplazarExistente: true`, la operación traslada únicamente el tramo en conflicto dentro de una transacción atómica.
- **Auto-asignación de responsable de vehículo:** Al definir `responsableInscripcionId` en crear/editar vehículo, se asegura su asignación como pasajero en el tramo del vehículo (trasladándolo de otro si hubiera conflicto y devolviendo `avisosAutoAsignacion[]` sin exceder capacidad silenciosamente).
