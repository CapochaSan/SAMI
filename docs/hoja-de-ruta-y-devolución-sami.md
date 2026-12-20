# Evaluación de Propuestas y Hoja de Ruta — SAMI

**Contexto:** Congregación activa de 400–500 personas · Prioridad en baja fricción operativa, practicidad pastoral y escalabilidad real. **Versión actual en producción:** `v1.6.0` ("Atalaya")

---

## Parte 1: Matriz de Resolución sobre la Devolución de Uso

Este cuadro clasifica cada propuesta recibida según su impacto pastoral real, costo de mantenimiento y coherencia con la arquitectura de **SAMI** (y su futuro ecosistema junto a **SAAC**).

| Módulo / Propuesta | Decisión | Justificación Técnica y Pastoral |
| :--- | :---: | :--- |
| **Unificación de roles ministeriales en "Siervos" + distintivo "Encargado"** | **IMPLEMENTADO** | Elimina la dicotomía jerárquica "Líder / Colaborador", reflejando la visión bíblica del servicio y manteniendo un único listado limpio donde los encargados responsables ante los ancianos se distinguen visualmente. |
| **Registro de actividad en Ministerios (lugar, horario, asistentes, tema y pasajes)** | **IMPLEMENTADO** | Completa lo que ya existe en Células bajo el mismo patrón liviano, permitiendo llevar memoria de qué se enseña y quién participa sin agregar burocracia. |
| **Validación de superposición de espacios y filtro en Agenda** | **IMPLEMENTADO (En ajuste fino)** | Diferencia visualmente la rutina semanal de los eventos especiales y advierte sobre conflictos de salón/horario sin duplicar calendarios. *(Se está corrigiendo el filtro multiselección en la grilla mensual).* |
| **Revisión de Estados de Persona y transiciones** | **ACEPTADO** | Clarifica el recorrido real de cada persona (*Visitante, Recurrente, Discipulado, Miembro, Inactivo/Trasladado*) evitando ambigüedades en reportes. |
| **Alertas por ausencia reiterada** | **ACEPTADO (Solo Células y Ministerios)** | En grupos pequeños con vínculo directo (células/equipos), detectar 3 ausencias seguidas dispara un acompañamiento humano real. En reuniones generales de 400+ personas resulta inviable e impreciso. |
| **Asistencia nominal en reuniones generales (miércoles/domingos) y geolocalización** | **RECHAZADO** | Tomar asistencia a 400–500 personas en puerta genera cuellos de botella, sensación de control laboral ("marcar tarjeta") y alto margen de error en reportes. Pedir GPS en celulares de toda la congregación es inviable en la práctica. |
| **Fecha de aniversario de boda y fecha de conversión** | **RECHAZADO** | Alta tasa de abandono y desactualización; no modifica decisiones pastorales cotidianas. En casos puntuales puede anotarse en observaciones libres. |
| **Coordenadas GPS / pin en mapa, perfil sociolaboral, oficios y vehículo propio** | **RECHAZADO** | Sobreingeniería difícil de mantener vigente y cercana a una invasión de privacidad. Alcanza con registrar el barrio/zona para organizar visitas o células. |
| **Semáforo de estado de ánimo del líder en informes** | **RECHAZADO** | Suma fricción al cierre de cada encuentro y produce datos poco objetivos (presión por marcar "verde"). El cuidado al que cuida se ejerce mediante encuentros reales con los ancianos, no con emojis semanales. |
| **Datos de Salud, grupo sanguíneo, alergias y emergencias** | **FUERA DE SAMI (Resuelto en SAAC)** | Ya forma parte nativa de **SAAC** (donde existe responsabilidad directa en campamentos, salidas y menores). Se integrará mediante base compartida con SAMI. |
| **Transcripción de audio a texto con IA en Consejería** | **A FUTURO (Fase Ecosistema)** | Funcionalidad de alto valor para reducir carga post-visita, postergada hasta contar con presupuesto aprobado para consumo de APIs de IA. |
| **Integración SAMI + SAAC (Base unificada de personas)** | **A FUTURO (`v2.0.0` "Ecosistema")** | Compartir el padrón de personas entre SAMI y SAAC mediante arquitectura multi-schema evitará doble carga de datos de cara al próximo retiro, manteniendo aislamiento estricto de **RN-06**. |
| **Módulo de Finanzas / Caja y Biblioteca de Enseñanza (LMS)** | **A FUTURO (Módulos separados)** | Pertenecen a otro perfil de usuario (tesorería/diáconos o repositorio documental) y deben desarrollarse como módulos desacoplados para no sobrecargar SAMI. |

---

## Parte 2: Hitos Completados en `v1.6.0` ("Atalaya")

* **Paridad Mobile (M1–M3) y Push Notifications:** Expo Push validado en dispositivo físico iOS (`ExponentPushToken[...]`), cooldown de 24 hs con `LogNotificacion` y digest semanal.
* **Auditoría del Sistema:** Pantalla `/admin/auditoria` con `diff` legible (`Antes -> Después`), etiquetas visibles `Desde`/`Hasta` en mobile y ocultamiento de FAB superpuesto.
* **Refinamientos UX:**
  * `/agenda`: Calendario mensual arriba, menú `Configurar`, respeto estricto a `SOLO_MINISTERIO` y compactación mobile.
  * `/ministerios`: Tarjetas limpias, selección por clic con barra contextual sobre `BottomTabBar` en mobile y lista compacta de `Disponibles`.
* **Documentación e Infraestructura:** Actualización de DER, arquitectura y backlog; informe ejecutivo Word (`.docx`) para los ancianos; resolución de CORS/spin-down en Render y despliegue 2FA en GitHub.
* **Base de Pruebas E2E:** Instalación y primera configuración de Playwright en `apps/web` (`chromium` y `mobile-chrome`) con 4 specs iniciales (Auth/Roles, Aislamiento RN-06, Agenda/Ministerios y Células/Auditoría).

---

## Parte 3: Organización de Próximas Features (Backlog Priorizado)

### Bloque 1 — Estabilización y Pulido UX Inmediato (En curso)

1. **Filtros del Calendario en `/agenda`:**
   * Corregir el desacople en la grilla mensual para que **`Todas`**, **`Solo Iglesia`**, **`Limpiar`** y los checkboxes de ministerios filtren efectivamente junto al toggle de *Ocultar rutina fija*.
2. **Estabilización de Playwright E2E (`apps/web`):**
   * Configurar `workers: 1` en local y cerrar automáticamente el banner de cookies en `helpers/auth.ts` para eliminar tests *flaky* en `mobile-chrome`.
   * Ajustar rol de `servidor@sami.local` en el seed/BD local (de `MIEMBRO` a `SERVIDOR`) y ocultar el botón flotante `+ Nuevo` en `/consejeria` para usuarios sin permiso.
3. **Tema "Navidad" (ex "Belén") y Transiciones Globales:**
   * Renombrar a **`Navidad`** / **`¡Feliz Navidad!`** en configuración, badges y sidebar.
   * Rediseñar las luces (`pointer-events: none`, línea fina anclada al borde superior o inferior del header sin tapar botones).
   * Agregar easter eggs sutiles (rotación de versículos navideños al tocar la estrella en el sidebar).
   * Habilitar la transición circular (`View Transitions API`) en **todo cambio de tema** (claro↔claro, oscuro↔oscuro, claro↔oscuro y personalizado).
4. **Widgets de `Inicio` y `Personalizar Inicio`:**
   * Reemplazar miniaturas genéricas repetidas por **mini-wireframes diferenciados** por widget en `Personalizar Inicio`.
   * Resolver huecos blancos en desktop (`col-span-full` para `Accesos Rápidos` y layout masonry / `lg:columns-2` con `break-inside-avoid`).
   * **Bug mobile en `Cumpleaños`:** apilar el encabezado en `< sm` (`flex-col`) para evitar que `5 en este mes` pise el título, y sumar `pb-24` para que el FAB `+ Visitante` no tape `Saludar`.
5. **Logo `/login` y Flujo de Código de Invitación / QR:**
   * Cambiar el logo por defecto de `/login` a **`Escudo Circular Petróleo`**.
   * Quitar el campo de código de invitación del `/login` y moverlo al flujo post-login / `/configuracion` y a la ruta **`/unirse?codigo=...`** pensada para escanear con QR.
6. **Foto de Perfil de Usuario y Personalización de Fondo:**
   * Implementar subida de avatar del usuario (Supabase Storage + campo `avatarUrl` en `Usuario`) y soporte opcional de selector de color de fondo con ajuste automático de contraste.

### Bloque 2 — Escalabilidad, Ficha de Persona y Consejería

1. **Administración de Usuarios e Importación Excel:**
   * Unificar botón desplegable **`Gestionar ▾`** en web (replicando móvil) y sumar buscador en tiempo real + paginación (300–500 filas) en la importación Excel.
2. **Reestructuración de Ficha de Persona y Estados:**
   * Sub-seccionado en pestañas (*Información general, Vínculos y Participación, Consejería confidencial, Perfil y Seguimiento*) y reglas claras de transición de estados.
3. **Evolución del Módulo de Consejería Confidencial:**
   * Filtros avanzados (Persona, Ministerio, Edad, Sexo, Fecha, Categoría), control granular de acceso por lote/ministerio y sub-sección de **Archivo**.

### Bloque 3 — Biblioteca de Materiales y Ecosistema (`v2.0.0`)

1. **Biblioteca de Materiales para Células y Discipulado:**
   * Adjuntar guías de estudio, bosquejos y enlaces de referencia a los encuentros de célula.
2. **Integración SAMI + SAAC (`v2.0.0` "Ecosistema"):**
   * Diseño multi-schema para compartir el padrón de personas manteniendo aislamiento absoluto de **RN-06**.