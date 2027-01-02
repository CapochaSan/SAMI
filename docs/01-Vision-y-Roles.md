# 01 - Visión, Reglas de Negocio y Matriz de Roles de SAMI

> **Versión:** `v2.9.0` · **"Ecosistema Unificado"**

## 1. Visión del Producto
**SAMI** (*Software de Administración de Miembros para Iglesias*) es la plataforma central del **Ecosistema RDV** para acompañar el ciclo de vida pastoral de cada persona en **Iglesia Cristiana Evangélica Río de Vida (Río II)** — desde su primera visita en recepción hasta su discipulado, bautismo, servicio en ministerios, células, participación en campamentos (**SAAC**) y cuidado pastoral confidencial.

### Principios de Diseño UX (+30 años · RN-05)
- **Lenguaje humano y respetuoso:** Validaciones, confirmaciones y mensajes en español claro y directo.
- **Legibilidad y ergonomía táctil:** Tipografía base `>= 15px–16px` en textos y campos (evitando auto-zoom en Safari iOS), áreas táctiles `>= 44px`, cifras en `tabular-nums`, íconos Lucide con etiqueta clara y bordes sobrios de `1px`.
- **Navegación mobile nativa:** `SwipeableTabPager` con arrastre 1:1 estilo iOS, menú lateral derecho `UnifiedSideMenu` (`useEdgeSwipeDrawer`), `PullToRefresh` y `AppSplashScreen`.
- **Privacidad por diseño:** El secreto pastoral (**RN-06**) está aislado criptográficamente y por propiedad individual de la operación diaria, auditoría del sistema e integración con SAAC.

---

## 2. Matriz de Roles (Modelo Híbrido RBAC + Super-Admin + ACL)

SAMI combina **RBAC** (*Role-Based Access Control*), la facultad técnica **`esSuperAdmin`** para reversión segura de auditoría, y **ACL individual revocable** para el secreto pastoral (**RN-06**).

| Rol / Flag (`RolSistema`) | Acceso App | Alcance Operativo (RBAC) | Rollback Auditoría | Acceso a Notas Confidenciales (RN-06 / ACL) |
| :--- | :---: | :--- | :---: | :--- |
| **`ADMIN_PASTOR`** + `esSuperAdmin = true` | Sí | Control total congregacional, usuarios, invitaciones, configuración e integración S2S. | **Sí** (`SuperAdminGuard`) | Solo si también tiene `esAncianoOPastor = true` (crea propias y lee propias/compartidas). |
| **`ADMIN_PASTOR`** (`esAncianoOPastor = true`) | Sí | Control total de usuarios, personas, membresías, ministerios, células, agenda y excepciones RN-03. | No | Puede crear notas propias y leer propias o compartidas por ACL. |
| **`ADMIN_PASTOR`** (`esAncianoOPastor = false`) | Sí | Gestión técnica de usuarios, configuración, ministerios, auditoría de lectura y excepciones administrativas. | No | **Sin acceso implícito.** Recibe lista vacía al consultar. |
| **`LIDER_MINISTERIO`** | Sí | Seguimiento pastoral, promoción a membresía (RN-02), células y gestión de equipos ministeriales autorizados. | No | Solo lectura si el autor le otorgó un `AccesoCompartidoNota` activo (sin re-compartir). |
| **`SERVIDOR`** | Sí | Alta rápida de visitantes en recepción (RN-01) y registro de visitas/reingresos. | No | Solo lectura si recibió acceso explícito por ACL. |
| **`MIEMBRO`** | Portal de Miembros (`/portal`, solo cuentas activas con `ACTIVO_EN_IGLESIA`) | Ve tablero congregacional, agenda general pública, biblioteca pública + cancionero en solo lectura, su plan de lectura personal, info útil/contactos y sus propios turnos. Sin acceso a rutas administrativas ni módulos internos (`403 Forbidden`). | No | Sin acceso a notas confidenciales ni disciplina (`RN-06`). |

> **Nota sobre `Super-Admin`:** `esSuperAdmin` se garantiza de forma idempotente en el arranque (`SuperAdminBootstrapService`) y seed para la cuenta principal (`santyvagnich@gmail.com`) con `rol = ADMIN_PASTOR`, `esAncianoOPastor = true`, `activo = true` y vinculación a Iglesia Río de Vida (Río II). **`esSuperAdmin` no otorga acceso implícito a notas confidenciales ajenas (RN-06)**: incluso con todos los privilegios técnicos, ninguna consulta ni rollback puede leer, exponer ni revertir `NotaPastoralConfidencial`, `AccesoCompartidoNota` ni `AuditoriaAccesoConfidencial`.

---

## 3. Reglas de Negocio Maestras

- **RN-01 (Alta rápida de visitante nuevo):** Requiere `Nombre`, `Apellido` y `Fecha de visita`. `Teléfono`, `Email`, `DNI`, `domicilio`, `tutorNombre` y `telefonoEmergencia` son opcionales. Si el teléfono normalizado o DNI ya existe, no se duplica la persona: se registra un seguimiento/reingreso.
- **RN-02 (Ciclo de vida de 7 estados):**
  - *Estados activos (4):* `VISITANTE_NUEVO`, `ASISTENTE_RECURRENTE`, `EN_DISCIPULADO`, `MIEMBRO_BAUTIZADO`.
  - *Estados de salida / baja (3):* `INACTIVO`, `TRASLADADO`, `FALLECIDO` (terminal irreversible).
  - La promoción/alta a `MIEMBRO_BAUTIZADO` exige tipo de incorporación (`BAUTISMO_LOCAL` o `TRASLADO_CERTIFICADO`), nota pastoral (RN-04) y aprobación de `ADMIN_PASTOR` o `LIDER_MINISTERIO`. `fechaBautismo` e `iglesiaOrigen` son opcionales si se desconocen.
  - Pasar a `INACTIVO`, `TRASLADADO` o `FALLECIDO` guarda `estadoPrevio`, exige nota RN-04 y cierra automáticamente asignaciones activas en Ministerios y Células.
  - Indicadores derivados: `estaSirviendo` y `tieneDiscipulador`. La bandera de **disciplina pastoral** es exclusiva de `ADMIN_PASTOR` / Ancianos.
- **RN-03 (Equipos de Ministerio — Siervos, Encargados, Asistentes y Subgrupos):**
  - Todos quienes sirven conforman un grupo único de **Siervos** (`MIEMBRO_BAUTIZADO`, salvo excepción autorizada por `ADMIN_PASTOR` en áreas no sensibles). Quienes rinden cuentas portan `esEncargado: true` (`TITULAR_LIDER`).
  - Los **Asistentes del Ministerio** (`ASISTENTE_MINISTERIO`) no requieren bautismo.
  - Los ministerios con `admiteSubgrupos = true` (ej. Escuela Bíblica) organizan clases internas con roles `ENCARGADO_CLASE`, `MAESTRO` y `ALUMNO`, asistencia y `temaBiblico`.
- **RN-04 (Auditoría operativa e historial):** Toda edición de datos personales (`domicilio`, `tutorNombre`, `telefonoEmergencia`, `dni`, etc.), cambio de estado, reingreso, asignación o borrado lógico queda trazado en `SeguimientoOperativo` y, para módulos auditables, en `AuditoriaSistema` (reversible vía `SuperAdminGuard` según whitelist).
- **RN-06 (Secreto Pastoral cifrado con ACL individual):**
  - Notas en `NotaPastoralConfidencial` cifradas con **AES-256-GCM**, aisladas de `SeguimientoOperativo`, `AuditoriaSistema`, reportes, búsqueda global, PWA cache y APIs S2S hacia SAAC.
  - Propiedad exclusiva del autor (`esAncianoOPastor === true`), lectura por ACL revocable sin re-compartición transitiva, compromiso de confidencialidad obligatorio y auditoría ciega en `AuditoriaAccesoConfidencial`.

---

## 4. Rol de SAMI en el Ecosistema RDV

SAMI es la **fuente de verdad pastoral y congregacional** del ecosistema. Se integra servidor-a-servidor (S2S) con **SAAC** (campamentos y retiros) usando `ECOSISTEMA_API_KEY`:
- Proveé candidatos filtrables hacia SAAC sin omitir personas sin DNI.
- Recibe nuevos visitantes y vinculaciones por matching en cascada sin degradar estados eclesiásticos.
- Registra participaciones históricas de eventos/campamentos en la ficha de cada persona.
- Emite tickets SSO de un solo uso (TTL 60s) para abrir SAAC sin duplicar contraseñas.
- Verifica existencia de emails de usuario para el equipo de SAAC sin exponer hashes ni datos RN-06.

---

## 5. Convergencia v2.0.0 — Estado `SOLO_CAMPAMENTO` y Roles de Campamento (ADR-005)

Como parte de los cimientos de **SAMI v2.0.0 ("Ecosistema Unificado" — Variante C.1)**, el enum `EstadoVinculacion` incorpora **`SOLO_CAMPAMENTO`** para colaboradores externos que operan exclusivamente dentro de un campamento asignado (sin acceso al Core de SAMI ni a RN-06).

| Rol (`RolEquipoCampamento`) | Alcance en el Campamento Asignado | Acceso a SAMI Core | Acceso a RN-06 |
| :--- | :--- | :---: | :---: |
| **`ADMIN_CAMPAMENTO`** | Gestión integral del campamento, equipo, inscripciones, cronograma, logística y finanzas. | Solo si también es `ACTIVO_EN_IGLESIA` | No implícito |
| **`TESORERO`** | Pagos, planes de cuotas, movimientos de caja (`VENTA`, `OFRENDA`, `EGRESO`, `AJUSTE`) y balances. | No (si es `SOLO_CAMPAMENTO`) | No |
| **`PROFE`** | Listado de acampantes, grupos, asistencia, transporte y cronograma. | No (si es `SOLO_CAMPAMENTO`) | No |
| **`COCINA`** | Fichas alimentarias, alergias, restricciones médicas y conteo de comensales. | No (si es `SOLO_CAMPAMENTO`) | No |
| **`LOGISTICA`** | Grupos, habitaciones, vehículos, asientos y pase de lista IDA/VUELTA. | No (si es `SOLO_CAMPAMENTO`) | No |
| **`SOLO_LECTURA`** | Consulta del campamento asignado sin permisos de escritura. | No (si es `SOLO_CAMPAMENTO`) | No |

---

## 6. Permisos de Turnos de Servidores y Alertas por Ausencias Consecutivas (`v2.9.0`)

| Capacidad | `ADMIN_PASTOR` / `ADMIN_SISTEMA` / `PASTOR_ANCIANO` | `LIDER_MINISTERIO` | `SERVIDOR` (con `personaId` vinculado) | `SOLO_CAMPAMENTO` |
| :--- | :---: | :---: | :---: | :---: |
| **Asignar / quitar / copiar turnos en Agenda** | Todas las reuniones | Solo ministerios con permiso `GESTION` | No | No (`403`) |
| **Ver turnos de una reunión** | Sí | Sí | Sí | No (`403`) |
| **Confirmar / rechazar turno propio (`mis-turnos`)** | Solo propios (anti-IDOR) | Solo propios (anti-IDOR) | Solo propios (anti-IDOR) | No (`403`) |
| **Configurar umbral global de ausencias (`2..10`)** | Solo `ADMIN_PASTOR` | No (`403`) | No (`403`) | No (`403`) |
| **Configurar override de umbral en Célula / Clase** | Sí | Según permiso de gestión de la célula/clase | Solo si es encargado de la célula | No (`403`) |
| **Ver y gestionar alertas de acompañamiento** | Toda la iglesia | Células y clases de sus ministerios | Solo células donde es `ENCARGADO` | No (`403`) |

> **Criterio pastoral:** Las alertas por ausencias consecutivas **nunca** evalúan cultos generales, excluyen silenciosamente personas en disciplina pastoral o inactivas, y usan lenguaje cálido (*"Acompañamiento sugerido"*), jamás punitivo.
