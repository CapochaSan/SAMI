# 01 - Visión, Reglas de Negocio y Matriz de Roles de SAMI

## 1. Visión del Producto
**SAMI** (*Software de Administración de Miembros para Iglesias*) es una plataforma multiplataforma (Web + Mobile) diseñada para acompañar el ciclo de vida pastoral de cada persona que llega a la iglesia — desde su primera visita en recepción hasta su discipulado, bautismo, servicio en ministerios y cuidado pastoral confidencial.

### Principios de Diseño UX (+30 años · RN-05)
- **Lenguaje humano y respetuoso:** Todos los mensajes de validación, confirmación y error están escritos en español natural, empático y sin tecnicismos en inglés.
- **Legibilidad y ergonomía táctil:** Tipografía base `>= 16px` en textos principales y campos de formulario (evitando auto-zoom en Safari iOS), objetivos táctiles `>= 44x44px`, etiquetas explícitas junto a cada ícono y prevención de zoom accidental en PWA móvil (`maximum-scale=1.0`, `touch-action: manipulation`).
- **Cero fricción operativa:** Alta rápida en recepción (RN-01), sub-seccionado por pestañas/acordeones en móvil y flujos claros para usuarios con distintos niveles de familiaridad digital.
- **Privacidad por diseño:** El secreto pastoral está protegido criptográficamente y por propiedad individual (RN-06), separado de la operación diaria.

---

## 2. Matriz de Roles (Modelo Híbrido RBAC + ACL)

SAMI combina **RBAC** (*Role-Based Access Control*) para la operación general de la iglesia con **ACL individual revocable** (*Access Control List*) para el secreto pastoral (RN-06).

| Rol del Sistema (`RolSistema`) | Acceso MVP | Alcance Operativo (RBAC) | Acceso a Notas Confidenciales (RN-06 / ACL) |
| :--- | :---: | :--- | :--- |
| **`ADMIN_PASTOR`** (Pastor / Anciano con `esAncianoOPastor = true`) | Sí | Control total de usuarios, personas, membresías, ministerios y excepciones RN-03. | Puede crear notas confidenciales propias y leer únicamente las propias o aquellas compartidas explícitamente con él. |
| **`ADMIN_PASTOR`** (Administrador Técnico con `esAncianoOPastor = false`) | Sí | Gestión técnica de usuarios, configuración, ministerios y excepciones administrativas. | **Sin acceso implícito.** No puede crear notas confidenciales ni ver notas ajenas (recibe lista vacía al consultar). |
| **`LIDER_MINISTERIO`** | Sí | Seguimiento pastoral, promoción a membresía (RN-02) y gestión regular de equipos ministeriales (sin excepciones RN-03). | Solo puede leer notas confidenciales si el autor le otorgó un `AccesoCompartido` activo; no puede re-compartirlas. |
| **`SERVIDOR`** | Sí | Alta rápida de visitantes en recepción (RN-01) y registro de visitas/reingresos. | Solo puede leer notas confidenciales si el autor le otorgó un `AccesoCompartido` activo; no puede re-compartirlas. |
| **`MIEMBRO`** | Bloqueado en login MVP | Modelado para futuro portal de miembros. | Puede ser destinatario explícito en ACL si un pastor/anciano autor le comparte una nota por consejería/acompañamiento, sujeto a revocación inmediata. |

---

## 3. Reglas de Negocio Maestras

- **RN-01 (Alta rápida de visitante nuevo):** Para registrar un `VISITANTE_NUEVO` en recepción solo son obligatorios `Nombre`, `Apellido`, `Teléfono` y `Fecha de visita`. El `Email` y la `Fecha de nacimiento` son opcionales. Si el teléfono normalizado ya existe, no se duplica la persona: se agrega una nota de visita/reingreso al historial.
- **RN-02 (Bautismo y membresía verificada):** Toda promoción a `MIEMBRO_BAUTIZADO` (habilitada desde `VISITANTE_NUEVO`, `ASISTENTE_RECURRENTE` o `EN_DISCIPULADO`) o alta directa de miembro ya bautizado (`RegistrarMiembroDirectoUseCase` desde el botón `+ Nuevo`) permite dejar la `fechaBautismo` vacía cuando la persona no recuerda la fecha exacta (si se informa, nunca puede ser futura), exige tipo de incorporación (`BAUTISMO_LOCAL` o `TRASLADO_CERTIFICADO` con `iglesiaOrigen` obligatoria), nota pastoral (RN-04) y aprobación de un usuario activo con rol `ADMIN_PASTOR` o `LIDER_MINISTERIO`. Bloquea personas ya miembros o en estado `INACTIVO`.
- **RN-03 (Equipos de Ministerio — Modelo Unificado de Siervos, Encargados y Asistentes):**
  - Se elimina la separación jerárquica entre "Líderes" y "Colaboradores" dentro de un ministerio: todos los integrantes que sirven conforman un único grupo de **Siervos**.
  - **Siervos (requieren bautismo):** exige estado `MIEMBRO_BAUTIZADO` o `LIDER_ACTIVO` en todos los ministerios. Uno o varios siervos pueden portar el indicador de responsabilidad **`esEncargado: true`** (*Encargado*, quienes rinden cuenta ante los ancianos por la marcha del ministerio), manteniéndose en el mismo listado único con marca identitaria distintiva (en persistencia retrocompatible se representa como `TITULAR_LIDER` para `esEncargado = true` y `SERVIDOR_COLABORADOR` para `esEncargado = false`). En áreas de apoyo se conserva la compatibilidad de excepción explícita aprobada por `ADMIN_PASTOR` para `ASISTENTE_RECURRENTE` o `EN_DISCIPULADO` con justificación registrada. Bloquea siempre `VISITANTE_NUEVO`.
  - **Asistentes del Ministerio (`ASISTENTE_MINISTERIO`):** personas a las que sirve el ministerio; **no requiere bautismo** y admite cualquier estado activo (incluyendo `VISITANTE_NUEVO`), bloqueando únicamente personas en estado `INACTIVO` y duplicados activos en el mismo ministerio.
- **RN-04 (Auditoría operativa de historial y borrado lógico por error):** Toda edición de datos personales (`ACTUALIZACION_DATOS`), transición de estado, reingreso en recepción, asignación ministerial o eliminación por error de carga genera y adjunta un registro auditado en `Seguimiento` con fecha, usuario autor y nota obligatoria dentro de la misma transacción (`IUnitOfWork`). La eliminación de una `Persona` por error es exclusiva de `ADMIN_PASTOR`, aplica borrado lógico (`eliminado = true`), retira asignaciones activas/vínculos familiares y oculta el registro de directorios, búsquedas y reportes preservando su trazabilidad.
- **RN-06 (Confidencialidad y Secreto Pastoral mediante ACL individual revocable):**
  - Las notas pastorales sensibles (`NotaPastoralConfidencial`) se almacenan cifradas (`ICipherService`) y aisladas completamente de la tabla pública de `Seguimiento` (RN-04).
  - Son propiedad exclusiva del pastor o anciano autor (`esAncianoOPastor === true`).
  - El acceso de lectura (`puedeLeer(usuarioId)`) se concede únicamente al autor o a destinatarios con un `AccesoCompartido` con `activo === true`.
  - **Sin re-compartición transitiva:** solo el autor puede compartir o revocar accesos. La revocación es inmediata (`activo = false`, sello `fechaRevocacion`) y el re-otorgamiento conserva el historial previo.
  - **Filtrado silencioso y auditoría ciega:** los usuarios sin permiso (incluidos administradores técnicos) reciben lista vacía sin revelar la existencia de notas ocultas. Los eventos `CREACION`, `ACCESO_OTORGADO`, `ACCESO_REVOCADO` y `LECTURA_CONSULTADA` se registran en `AuditoriaAccesoConfidencial` sin almacenar jamás texto plano ni fragmentos de la nota.
