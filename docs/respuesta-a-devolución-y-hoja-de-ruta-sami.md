# Evaluación de Propuestas y Hoja de Ruta — SAMI

**Contexto:** Congregación activa de 400–500 personas · Prioridad en baja fricción operativa, practicidad pastoral y escalabilidad real.

---

## Parte 1: Matriz de Resolución sobre la Devolución de Uso

Este cuadro clasifica cada propuesta recibida según su impacto pastoral real, costo de mantenimiento y coherencia con la arquitectura de **SAMI** (y su futuro ecosistema junto a **SAAC**).

| Módulo / Propuesta | Decisión | Justificación Técnica y Pastoral |
| :--- | :---: | :--- |
| **Unificación de roles ministeriales en "Siervos" + distintivo "Encargado"** | **ACEPTADO (En curso)** | Elimina la dicotomía jerárquica "Líder / Colaborador", reflejando la visión bíblica del servicio y manteniendo un único listado limpio donde los encargados responsables ante los ancianos se distinguen visualmente. |
| **Registro de actividad en Ministerios (lugar, horario, asistentes, tema y pasajes)** | **ACEPTADO** | Completa lo que ya existe en Células bajo el mismo patrón liviano, permitiendo llevar memoria de qué se enseña y quién participa sin agregar burocracia. |
| **Validación de superposición de espacios y filtro en Agenda** | **ACEPTADO** | Diferencia visualmente la rutina semanal de los eventos especiales y advierte sobre conflictos de salón/horario sin duplicar calendarios. |
| **Revisión de Estados de Persona y transiciones** | **ACEPTADO** | Clarifica el recorrido real de cada persona (*Visitante, Recurrente, Discipulado, Miembro, Inactivo/Trasladado*) evitando ambigüedades en reportes. |
| **Alertas por ausencia reiterada** | **ACEPTADO (Solo Células y Ministerios)** | En grupos pequeños con vínculo directo (células/equipos), detectar 3 ausencias seguidas dispara un acompañamiento humano real. En reuniones generales de 400+ personas resulta inviable e impreciso. |
| **Asistencia nominal en reuniones generales (miércoles/domingos) y geolocalización** | **RECHAZADO** | Tomar asistencia a 400–500 personas en puerta genera cuellos de botella, sensación de control laboral ("marcar tarjeta") y alto margen de error en reportes. Pedir GPS en celulares de toda la congregación es inviable en la práctica. |
| **Fecha de aniversario de boda y fecha de conversión** | **RECHAZADO** | Alta tasa de abandono y desactualización; no modifica decisiones pastorales cotidianas. En casos puntuales puede anotarse en observaciones libres. |
| **Coordenadas GPS / pin en mapa, perfil sociolaboral, oficios y vehículo propio** | **RECHAZADO** | Sobreingeniería difícil de mantener vigente y cercana a una invasión de privacidad. Alcanza con registrar el barrio/zona para organizar visitas o células. |
| **Semáforo de estado de ánimo del líder en informes** | **RECHAZADO** | Suma fricción al cierre de cada encuentro y produce datos poco objetivos (presión por marcar "verde"). El cuidado al que cuida se ejerce mediante encuentros reales con los ancianos, no con emojis semanales. |
| **Datos de Salud, grupo sanguíneo, alergias y emergencias** | **FUERA DE SAMI (Resuelto en SAAC)** | Ya forma parte nativa de **SAAC** (donde existe responsabilidad directa en campamentos, salidas y menores). Se integrará mediante base compartida con SAMI. |
| **Transcripción de audio a texto con IA en Consejería** | **A FUTURO (Fase Ecosistema)** | Funcionalidad de alto valor para reducir carga post-visita, postergada hasta contar con presupuesto aprobado para consumo de APIs de IA. |
| **Integración SAMI + SAAC (Base unificada de personas)** | **A FUTURO (Prioridad Retiro)** | Compartir la base de personas entre SAMI y SAAC evitará doble carga de datos de cara al próximo retiro de la iglesia. |
| **Módulo de Finanzas / Caja y Biblioteca de Enseñanza (LMS)** | **A FUTURO (Módulos separados)** | Pertenecen a otro perfil de usuario (tesorería/diáconos o repositorio documental) y deben desarrollarse como módulos desacoplados para no sobrecargar SAMI. |

---

## Parte 2: Organización de Próximas Features (Backlog Priorizado de SAMI)

Para mantener el desarrollo ordenado, incremental y sin romper funcionalidades actuales, las próximas mejoras se estructuran en **3 bloques**:

### Bloque 1 — Escalabilidad y Consistencia UI (Impacto inmediato)

1. **Administración de Usuarios (Web y Móvil):**
   * Unificar el botón desplegable **`Gestionar ▾`** en la vista web (replicando la limpieza de móvil) agrupando *Rol, Permisos, Clave y Desactivar*.
   * Mantener buscador rápido en la asignación de permisos por ministerio.
2. **Importación desde Excel (Escalabilidad):**
   * Incorporar **buscador en tiempo real** en el selector de asignación de ministerios durante la importación.
   * Incorporar **paginación** en la tabla de previsualización de registros importados para soportar lotes grandes (300–500 filas) sin degradar rendimiento ni scroll.

### Bloque 2 — Reestructuración de Ficha de Persona y Estados

1. **Sub-seccionado en Pestañas dentro de la Ficha de Persona:**
   * **Información general:** Datos personales básicos, contacto, barrio/zona y estado de vinculación.
   * **Vínculos y Participación:** Grupo familiar + Ministerios (Siervos/Encargados) + Célula asignada.
   * **Consejería confidencial:** Notas pastorales aisladas (solo visible según permisos RBAC).
   * **Perfil y Seguimiento:** Sub-dividido en *Configuraciones de usuario* (si tiene cuenta de acceso) e *Historial de Seguimiento Operativo*.
2. **Estados de Persona y Transiciones:**
   * Revisar el catálogo de estados activos/históricos (*Visitante Nuevo, Recurrente, En Discipulado, Miembro Bautizado, Inactivo, Trasladado*) y definir reglas claras de transición con registro automático en el *Historial de Seguimiento Operativo*.

### Bloque 3 — Evolución del Módulo de Consejería Confidencial

1. **Filtros Avanzados de Notas:**
   * Filtrar notas por **Persona**, **Ministerio**, **Rango de edad**, **Sexo**, **Fecha de emisión** y **Categoría de nota**.
2. **Control Granular de Acceso (Compartir / Revocar por Lote o Persona):**
   * Sub-sección de gestión de permisos que permita compartir o revocar acceso a otro pastor/anciano tanto de **las notas de una persona específica** como de **todas las notas vinculadas a un ministerio o filtro activo**, manteniendo trazabilidad de confidencialidad.
3. **Sub-sección de Archivo:**
   * Permitir archivar notas que perdieron vigencia o corresponden a ministerios en los que el usuario ya no sirve, despejando la bandeja activa sin perder historial ni auditabilidad.