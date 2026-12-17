# 03 - Backlog y Features de SAMI

Seguimiento de estado de los hitos técnicos y funcionales de **SAMI** (*Software de Administración de Miembros para Iglesias*).

---

## Mapa de Versionado del Software (SemVer + Codenames)

SAMI adopta **Semantic Versioning (`vMAJOR.MINOR.PATCH`)** acompañado de un nombre clave por versión mayor/menor para mantener trazabilidad en `package.json`, Git Tags, pie de página de `/configuracion` y futura integración con **SAAC**.

| Versión | Nombre Clave | Alcance Técnico y Funcional | Estado |
| :--- | :--- | :--- | :---: |
| **`v1.0.0`** | **Fundación** | Fases 1 a 4: Dominio puro, Directorio, Ministerios, Seguimiento operativo, Consejería cifrada AES-256-GCM, Búsqueda difusa (`unaccent`/`pg_trgm`), Reportes PDF/CSV y Onboarding Google/OTP. | **Liberada** |
| **`v1.1.0`** | **Comunidad** | Fases 5 y 6: Portales ministeriales con identidad propia, Agenda recurrente, Familias, Importación Excel/CSV, Células con recordatorios automáticos, Tareas con íconos y Permisos granulares. | **Liberada** |
| **`v1.2.0`** | **Pastoral** | Ciclo de vida de 7 estados, Disciplina con suspensión temporal de servicios, Loader fluido de marca (`SamiFluidLoader`), Procesos Pastorales multi-participante, Suscripción de seguimiento y Combobox en Consejería. | **En cierre** |
| **`v1.3.0`** | **Congregación** | Aislamiento de reuniones internas en Calendario, Espacios comunes con control de superposición, Períodos de vacaciones/receso, Separación de rol `ADMIN_SISTEMA` vs `PASTOR_ANCIANO`, Código de unión temporal para talleres y Manual visual por rol. | **Planificada** |
| **`v2.0.0`** | **Ecosistema** | Base compartida de identidad y personas entre **SAMI** y **SAAC** (Sistema de Administración de Campamentos). | **Backlog** |

---

## Fase 1: Fundaciones, Dominio y Seguridad — **COMPLETADA**

| ID | Feature / Hito | Capa | Estado | Referencia |
| :--- | :--- | :--- | :---: | :--- |
| **F1-H1** | Estructura Monorepo (Turborepo + pnpm + `strict: true`) | Infra / Workspace | **Completado** | `docs/adr/001-estructura-monorepo-y-dominio.md` |
| **F1-H2** | Núcleo de Dominio puro (`Persona`, `Ministerio`, `Seguimiento`, Value Objects, Patrón State + Factory + Repository) | `packages/domain` | **Completado** | `packages/domain/src` |
| **F1-H3** | PostgreSQL local (Docker Compose, puerto `5433`) + esquema Prisma desacoplado + migraciones aplicadas | `apps/api` | **Completado** | `docker-compose.yml`, `apps/api/prisma/schema.prisma` |
| **F1-H4** | Módulo de Autenticación JWT + RBAC (`ADMIN_PASTOR`, `LIDER_MINISTERIO`, `SERVIDOR`, `MIEMBRO`), seed idempotente y Swagger | `domain`, `contracts`, `application`, `apps/api` | **Completado** | `docs/adr/002-autenticacion-y-rbac.md` |

---

## Fase 2: Casos de Uso, Backend REST + RN-06 y App Móvil Operativa — **COMPLETADA**

### Bloque 2A: Casos de Uso, Secreto Pastoral (RN-06) y Backend REST (`packages/*` + `apps/api`)
- [x] **Patrón Unit of Work (`IUnitOfWork` / `PrismaUnitOfWork`)** y puerto criptográfico **`ICipherService` (`Aes256GcmCipherService`)**.
- [x] **Contratos Zod compartidos (+30 UX en español)** en `packages/contracts`.
- [x] **Casos de uso pastorales y de seguimiento operativo (RN-01 a RN-04):** `RegistrarVisitanteUseCase`, `PromoverAMiembroUseCase`, `AsignarAMinisterioUseCase`, `ListarBandejaSeguimientoUseCase`, `RegistrarContactoOperativoUseCase`.
- [x] **Confidencialidad y Secreto Pastoral (RN-06 — RBAC + ACL):** `NotaPastoralConfidencial`, `AccesoCompartido`, `AuditoriaAccesoConfidencial`, los 4 casos de uso confidenciales y `docs/adr/003-confidencialidad-pastoral-acl.md`.
- [x] **Diagramas Docs-as-Code:** `docs/diagrams/01-contexto-sistema.md` y `docs/diagrams/02-der-modelo-datos.md`.
- [x] **API REST `/api/v1` + Swagger `/api/docs` + Seed + Tests E2E Supertest:** `/auth`, `/personas`, `/ministerios`, `/seguimientos` y `/notas-confidenciales`.

### Bloque 2B: Aplicación Móvil Operativa (`apps/mobile` — React Native + Expo + UX +30 RN-05)
- [x] **Infraestructura móvil compartida:** Cliente HTTP con interceptor JWT (`expo-secure-store`), manejo de 401 y tokens accesibles RN-05 (`>= 52px`, `>= 16px`, contraste AAA).
- [x] **Autenticación y Navegación RBAC:** `SERVIDOR` (Recepción y Perfil) vs `LIDER_MINISTERIO` / `ADMIN_PASTOR` (Recepción, Bandeja y Perfil).
- [x] **Recepción Rápida (`RecepcionScreen` - RN-01)** y **Bandeja de Seguimiento (`BandejaSeguimientoScreen` + `RegistrarContactoModal` - RN-04)**.
- [x] **Suite Jest + React Native Testing Library.**

---

## Fase 3: Portal Web Administrativo, Automatización y Consejería Confidencial — **COMPLETADA (MVP FUNCIONAL CERRADO)**

### Bloque 3A: Identidad Iglesia Río de Vida, Tablero Pastoral y Directorio (`apps/web` + `apps/api`) — **COMPLETADO**
- [x] **Endpoint de Tablero (`GET /api/v1/dashboard/resumen`):** Contrato `DashboardResumenOutput`, caso de uso `ObtenerResumenDashboardUseCase` y `DashboardController` (KPIs del embudo espiritual, seguimientos pendientes y cumpleaños del mes).
- [x] **Identidad Institucional "Iglesia Río de Vida (Río II)":** Tokens Tailwind (`brand-petrol: #005A70`, `brand-teal: #33A1A6`, `brand-amber: #F28C1B`), carpeta `apps/web/public/images/` y componente `BrandLogo` con fallback tipográfico.
- [x] **Autenticación Web y Layout Accesible (+30 UX - RN-05):** `AuthProvider`, cliente HTTP con interceptor 401 -> `/login`, sidebar desktop y barra inferior móvil con ícono + etiqueta visible obligatoria (`Inicio`, `Personas`, `Ministerios`, `Consejería`).
- [x] **Tablero Pastoral (`/dashboard`):** 5 contadores del embudo espiritual, alerta rápida de seguimientos pendientes y widget **Cumpleaños del Mes** ordenado por día con badge naranja (`#F28C1B`) para hoy y botón directo **"Saludar por WhatsApp"**.
- [x] **Directorio (`/personas`) y Ficha Individual (`/personas/[id]`):** Buscador + filtros por estado con botones grandes, línea de tiempo operativa (RN-04), asignaciones a ministerios y modal guiado **"Promover a Miembro Bautizado"** (RN-02) exclusivo para `ADMIN_PASTOR` y `LIDER_MINISTERIO`.
- [x] **Documentación raíz (`README.md`):** Guía completa de arquitectura, instalación, seed, ejecución y roadmap.

### Bloque 3B: Automatización de Cumpleaños, Ministerios y Consejería Confidencial — **COMPLETADO**
- [x] **Automatización diaria de cumpleaños (Patrón Strategy + `@nestjs/schedule`):**
  - Puerto `INotificationStrategy` y caso de uso `ProcesarRecordatoriosCumpleanosUseCase` (finaliza silenciosamente si no hay cumpleaños hoy).
  - `SmtpEmailNotificationStrategy` (Nodemailer con modo consola/preview automático cuando `SMTP_HOST` no está definido), `CumpleanosDailyCron` (`@Cron('0 8 * * *')`) y endpoint manual `POST /api/v1/dashboard/cumpleanos/notificar-ahora` (`ADMIN_PASTOR`).
- [x] **Gestión Web de Ministerios (`/ministerios` - RN-03):**
  - Listado con badges **Ministerio Sensible** vs **Área de Apoyo**, integrantes actuales, creación de ministerios (`ADMIN_PASTOR`) y flujo guiado **Asignar Integrante** con panel de excepción autorizada exclusivo para `ADMIN_PASTOR` y explicaciones claras en español ante bloqueos RN-03.
- [x] **Consejería Confidencial Web (`/consejeria` y pestaña en `/personas/[id]` - RN-06):**
  - Enlace "Consejería" visible solo si `esAncianoOPastor === true` o si posee notas compartidas habilitadas; contenido desencriptado únicamente en memoria React (nunca en `localStorage`).
  - Indicador permanente *"Cifrado de extremo a reposo activo (Solo vos y tus autorizados pueden leer esto)"*, vista dividida **Mis Notas Cifradas** vs **Compartidas Conmigo** (solo lectura), Panel ACL con buscador de usuarios activos, motivo obligatorio, revocación inmediata y visor desplegable de **Auditoría Ciega**.

---

## Fase 4: Refinamiento Estético, Identidad Visual Río de Vida, PWA, Búsqueda, Reportes y Onboarding Multi-Acceso — **COMPLETADA (100%)**

### Bloque 4A: Sistema Visual Editorial "Río de Vida", PWA e Interacciones Modernas (`apps/web`) — **COMPLETADO**
- [x] **Tokens de Diseño "Río de Vida" (Tema Claro Marfil `#F9F7F3` + Tema Oscuro Carbón `#141615` sin FOUC):** Tarjetas sólidas `#FFFFFF` / `#1E2120` con bordes sutiles `#E7E5E0` / `#2E3331`, acentos `#005A70`, `#33A1A6` y `#F28C1B`, y regla estricta de glassmorphism (`backdrop-blur-md`) reservada únicamente para capas flotantes (Bottom Tab Bar, barra superior fija y backdrop de modales/BottomSheet).
- [x] **Biblioteca UI reutilizable (`apps/web/src/shared/ui`):** `BentoCard`, `BottomSheet` (hoja deslizable en móvil / modal centrado en desktop), `UndoSnackbar` (5s con progreso temporal y botón "Deshacer"), `CelebrationFeedback` (confeti sutil no bloqueante con soporte `prefers-reduced-motion`) e `InstallPwaBanner`.
- [x] **PWA Instalable (PC / Android / iOS):** `manifest.webmanifest`, íconos `192x192` y `512x512`, Service Worker ligero `sw.js` con exclusión explícita de rutas confidenciales (`/consejeria`, `/api/v1/notas-confidenciales`, `/api/v1/auth` — RN-06) y botón discreto de instalación (`beforeinstallprompt`).
- [x] **Navegación Adaptativa y Acciones Rápidas:** Sidebar editorial en desktop (`>= 1024px`), `BottomTabBar` flotante móvil (máx. 4 ítems según rol con ícono + etiqueta visible) y botón **FAB** (`Nuevo`) con `BottomSheet` de acciones rápidas por rol (alta rápida RN-01, contactos, consejería).
- [x] **Tablero Pastoral Bento Grid (`/dashboard`) y Configuración (`/configuracion`):** Grilla Bento asimétrica (Embudo Congregacional con barra proporcional, Seguimientos Pendientes con `BottomSheet` + `UndoSnackbar` de 5s, Cumpleaños del Mes con badge `#F28C1B` y Resumen Ministerial) más página `/configuracion` con selector visual de tema, guía de instalación PWA y perfil activo.

### Bloque 4B: Motor de Búsqueda Difusa (`unaccent` + `pg_trgm`) y Buscador Global `Ctrl+K` — **COMPLETADO**
- [x] **Contratos Zod y Caso de Uso (`packages/contracts`, `packages/domain`, `packages/application`):** `BusquedaGlobalQuerySchema` (`q` min 2, `limite` max 20), `BusquedaGlobalResponseSchema`, extensión de puertos `IPersonaRepository.buscarDifuso(...)` / `IMinisterioRepository.buscarDifuso(...)` y `BuscarGlobalUseCase` con visibilidad RBAC (`SERVIDOR` solo datos básicos autorizados; cero fugas RN-06).
- [x] **Migración PostgreSQL e Infraestructura API (`apps/api`):** Migración `20261210211000_busqueda_difusa_unaccent_pg_trgm` con extensiones `unaccent` y `pg_trgm`, función `public.immutable_unaccent(text)` e índices GIN `gin_trgm_ops` sobre `personas` (`nombre`, `apellido`, nombre completo, `telefono_normalizado`) y `ministerios` (`nombre`), consultas `$queryRaw` parametrizadas con normalización de dígitos telefónicos y endpoint `GET /api/v1/busqueda`.
- [x] **Buscador Global `Ctrl+K / Cmd+K` y Directorio Debounced (`apps/web`):** Modal instantáneo con atajo global `Ctrl+K`/`Cmd+K`, botón visible en barra superior, debounce `300ms` (`useDebounce`), cancelación con `AbortController`, botón explícito **"✕ Limpiar"**, navegación completa por teclado (`↑`/`↓`/`Enter`/`Esc`), sugerencias inteligentes (últimas 5 personas consultadas + accesos rápidos) y reutilización en `/personas`.
- [x] **Suite de Tests Unitarios y E2E:** Cobertura de tolerancia a acentos (`"Jose"` -> `"José"`), errores tipográficos (`"Vani"` -> `"Vagni"`), teléfonos con espacios/guiones (`"3572 15-44"`), filtros RBAC y aislamiento estricto RN-06.

### Bloque 4C: Tablero Drag & Drop de Ministerios (RN-03) y Módulo de Reportes Estadísticos + Exportación — **COMPLETADO**
- [x] **Tablero Interactivo de Ministerios (`@dnd-kit/core` + Respaldo 1 clic - RN-03):** Columna *Personas Disponibles* (buscador debounced `300ms`, botón **"✕ Limpiar"** y filtros por estado), tarjetas de ministerios con zonas diferenciadas (*Titular / Líder* y *Servidores de Equipo*), validación RN-03 en tiempo real, `BottomSheet` de justificación de excepción para `ADMIN_PASTOR`, botón accesible **"Asignar a..."** / **"Quitar"** y `UndoSnackbar` (5s) conectado a baja lógica (`DELETE /api/v1/ministerios/:id/asignaciones/:personaId`).
- [x] **Backend de Reportes y Exportación (`packages/contracts`, `packages/application`, `apps/api`):** `ObtenerReportesCongregacionalesUseCase` y `ExportarReporteUseCase` con filtrado automático por rol (`ADMIN_PASTOR` completo, `LIDER_MINISTERIO` acotado a sus ministerios, `SERVIDOR` bloqueado) y **cero fugas RN-06**; endpoints `GET /api/v1/reportes/resumen` y `GET /api/v1/reportes/exportar` con CSV UTF-8 BOM (Excel) y PDF institucional (`pdfkit`) con encabezado de Iglesia Río de Vida.
- [x] **Pantalla `/reportes` (`apps/web` + `recharts`):** Centro de Exportación Oficial en 1 clic (`Directorio General CSV`, `Nómina de Ministerios PDF`, `Seguimiento y Retención CSV`, `Cumpleaños del Mes PDF`), 4 tarjetas KPI sólidas y 4 gráficos responsivos con leyendas de cifras exactas y porcentajes visibles (Embudo horizontal, Evolución 6 meses, Distribución etaria en dona y Capacidad por ministerio en barras apiladas).

### Bloque 4D: Onboarding Multi-Acceso (Google + OTP Email), Invitaciones, `IglesiaActivaGuard` y Modo Demostración Guiado — **COMPLETADO**
- [x] **Modelo Multi-Contexto (`packages/domain`, `packages/contracts`, `apps/api/prisma`):** Entidades `Iglesia`, `InvitacionIglesia` y `CodigoVerificacionEmail`, extensión de `Usuario` (`iglesiaId`, `proveedorAuth`, `googleSub`, `estadoVinculacion`), migración SQL `20261210214500_onboarding_iglesia_invitaciones_otp` y `seed.ts` vinculado a `"Iglesia Cristiana Evangélica Río de Vida (Río II)"`.
- [x] **Casos de Uso y Frontera de Seguridad (`packages/application`, `apps/api`):** `SolicitarCodigoRegistroUseCase` (6 dígitos, 15 min, máx. 3/15m), `CompletarRegistroConCodigoUseCase` (máx. 5 intentos + auto-vinculación de invitación), `AutenticarConGoogleUseCase` (`IGoogleTokenVerifier`), `InvitarUsuarioAIglesiaUseCase`, `AceptarInvitacionUseCase`, `RevocarInvitacionUseCase`, `InicializarNuevaIglesiaUseCase` y guardia **`IglesiaActivaGuard`** (`403 Forbidden` en todos los endpoints operativos para cuentas `SIN_IGLESIA`).
- [x] **Portal Web Multi-Acceso y Tutorial (`apps/web`):** Rediseño de `/login` con botón *"Iniciar Sesión"*, *"Crear usuario con correo"* (6 casillas OTP `48x56px` con auto-avance y `Ctrl+V`) y *"Continuar con Google"*; gestión de invitaciones y revocación en `/usuarios` (`ADMIN_PASTOR`); y **`DemoModeProvider`** con datos ficticios locales (8 personas, 3 ministerios, cumpleaños y reportes), recorrido guiado en 4 pasos y acciones *"Tengo una invitación"* / *"Registrar una nueva iglesia"*.
- [x] **Documentación de Cierre:** Creación de `docs/adr/004-onboarding-multi-acceso-e-invitaciones.md` y actualización completa de `README.md`.

---

## Evolución Post-MVP — Personas Editables, Grupos Familiares y Ministerios 3 Niveles — **COMPLETADA**
- [x] **Rediseño Estético Editorial estilo SAAC (`apps/web`):** Tipografía `Plus Jakarta Sans` con `tabular-nums`, paleta monocromática cálida (`#F7F5F0`, `#FFFFFF`, `#E6E3DC`, `#F2EFE9`) y acento institucional único `#005A70` con logos oficiales de Iglesia Río de Vida.
- [x] **Ficha de Persona Editable + Grupos Familiares (`domain`, `contracts`, `application`, `api`, `web`):** Nuevos campos `sexo` y `estadoCivil`, edición auditada (`PATCH /api/v1/personas/:id`), avance de etapas intermedias (`PATCH /api/v1/personas/:id/etapa`), desbloqueo de promoción directa `VISITANTE_NUEVO -> MIEMBRO_BAUTIZADO` (RN-02) y gestión completa de `GrupoFamiliar` (`PADRE`, `MADRE`, `HIJO`, `INTEGRANTE`) en `/personas/[id]`.
- [x] **Ministerios con 3 Niveles, Multi-selección y Portal Dedicado (`/ministerios/[id]`):** Soporte para múltiples `TITULAR_LIDER`, `SERVIDOR_COLABORADOR` (con excepción RN-03 en áreas de apoyo) y `ASISTENTE_MINISTERIO` (sin bautismo); asignación masiva (`POST /api/v1/ministerios/:id/asignaciones-masivas`) con filtros combinables por edad, sexo y estado espiritual; y portal `/ministerios/[id]` con KPIs, cumpleaños del mes del equipo y tablas separadas por rol.
- [x] **Alta Directa de Miembros y Fecha de Bautismo Opcional (RN-02):** `fechaBautismo` opcional al promover o cargar miembros bautizados de larga data; nuevo caso de uso `RegistrarMiembroDirectoUseCase` (`POST /api/v1/personas/miembros`) integrado en el menú rápido `+ Nuevo`.
- [x] **Reportes Avanzados y Exportación PDF Visual Exacta (`/reportes`):** Nuevo gráfico comparativo **"Cobertura por Ministerio: Equipo (Líderes + Colaboradores) vs. Asistentes"** con cálculo automático de proporción promedio (*"Un líder/colaborador abarca en promedio X asistentes"*), corrección de etiqueta `Adultos Jóvenes (30–44)` en Distribución Etaria y botón **"Exportar Vista Actual (PDF)"** con `@media print` optimizado para conservar el aspecto exacto del tablero.
- [x] **Filtros Completos en Directorio y Ordenamiento en Todas las Tablas:** Filtros por **Sexo** y **Edad (desde/hasta)** en `/personas`, más encabezados ordenables (`SortableHeader` con flechas ascendente/descendente) en `/personas`, `/usuarios` y `/ministerios/[id]`.
- [x] **Personalización de Portales Ministeriales y Switcher Multi-Portal:** Persistencia de `colorAcento` y `logoUrl` en `Ministerio`, editor visual de identidad en `/ministerios/[id]`, reflejo en tarjetas del tablero y selector rápido para alternar entre portales ministeriales.
- [x] **Administración Completa de Usuarios y Borrado Auditado por Error:** Reset de contraseña (`POST /api/v1/iglesias/usuarios/:id/reset-password`), activación/desactivación (`PATCH .../estado`), cambio de rol y habilitación pastoral RN-06 (`PATCH .../rol`) en `/usuarios`; y eliminación lógica auditada de `Persona` por error con nota obligatoria (`DELETE /api/v1/personas/:id`, exclusivo `ADMIN_PASTOR`).

---

## Fase 5: Portales Colaborativos, Agenda, Familias, Importación Masiva y Producción — **COMPLETADA**
- [x] **Espacios de Trabajo por Ministerio (`/ministerios/[id]`):** Vistas dedicadas con branding personalizado (color acento y carga de logo local almacenado en `TEXT`, migración `20261211110000_logo_url_text`), selector multi-portal e integración en vivo de cronogramas, calendario y reuniones de equipo.
- [x] **Programación y Cronogramas Recurrentes + Reuniones Generales (`/agenda` y `/ministerios/[id]`, migración `20261211120000`):** Soporte para múltiples horarios fijos semanales (ej. viernes 21h, ensayos martes) y mensuales ordinales (ej. 3er viernes de cada mes), Reuniones Generales de la Iglesia (ej. Domingo 10h, Miércoles 20h) con suscripción de ministerios (Música, Ujieres, etc.), reprogramaciones puntuales por excepción y suspensiones globales (ej. Finde Aniversario), con manejo consistente de zona horaria de Argentina.
- [x] **Reuniones de Equipo y Actas/Notas (`notas_reunion`):** Calendario interactivo mensual para agendar reuniones de equipo, mover fecha/horario, cancelar, y crear, editar o eliminar notas/actas (aisladas del secreto pastoral RN-06).
- [x] **Personalización por Usuario (`/configuracion`):** Preferencias individuales por cuenta (sin afectar globalmente a otros usuarios): selector de temas (*Clásico*, *Turquesa*, *Monocromo*, *Oscuro*, *Petróleo Noche*, *Navideño* con easter eggs y *Personalizado*) y selección de logos institucionales precargados para login y barra lateral.
- [x] **Grupos Familiares Completos (`/familias` y `/personas/[id]`, migración `20261211130000`):** Incorporación de roles `ESPOSO` y `ESPOSA` (además de `PADRE`, `MADRE`, `HIJO`, `INTEGRANTE`), vista dedicada con tarjetas compactas desplegables, resaltado de coincidencias en búsqueda, renombrado/edición de familia y vinculación multi-selección sin recargar la página.
- [x] **Flexibilidad de Carga e Importación por Lote (Excel / CSV / Google Sheets):** Teléfono opcional para niños y adolescentes (`20261211154500_telefono_opcional`), `fechaPrimeraVisita`, `fechaBautismo` e `iglesiaBautismo` opcionales, corrección de desfase de fechas en tarjetas e importación masiva (`POST /api/v1/personas/importar-lote`) con mapeo dinámico de columnas independiente del formato de origen.
- [x] **Seguimiento Pastoral por Suscripción (`20261211143000_suscripciones_seguimiento`):** Modelo de suscripción voluntaria para evitar sobrecargar la bandeja con personas no asignadas a cada líder.
- [x] **Endurecimiento de Seguridad, Legal, SEO, UX y Despliegue en Producción (Vercel + Render + Supabase):**
  - Auditoría y hardening ante IDOR por `iglesiaId`, escalamiento de privilegios en registro, fuerza bruta en login/OTP (rate limiting), validación estricta de imágenes subidas, consultas parametrizadas anti-SQLi, extensión de vigencia JWT, cabeceras HTTPS/HSTS y `Cross-Origin-Opener-Policy: same-origin-allow-popups`.
  - Páginas legales (`/privacidad`, `/terminos`), aviso de cookies, metadatos SEO, `robots.txt`, `sitemap.xml`, texto alternativo en imágenes y navegación con indicador deslizante + skeletons de transición.
  - Documentación completa: `docs/04-reglas-de-seguridad.md`, `docs/05-reglas-de-logueo.md`, `docs/06-reglas-de-datos.md`, `docs/07-manual-de-usuario.md` y `docs/08-guia-despliegue-produccion.md`.

---

## Fase 6: Células, Tareas Ministeriales, Permisos Granulares, UX Mobile-First y Reportes Avanzados — **COMPLETADA**
- [x] **Rediseño Mobile-First y Sub-secciones en Web y Móvil (`SubSectionTabs`):**
  - Barra inferior móvil renovada (`Inicio · Minist. · Agenda · Células · Más`), menú `"Más"` con acceso completo a todas las secciones de la app (incluyendo Personas, Familias, Reportes, Usuarios y Configuración), barra superior contextual con logo del ministerio y selector rápido `⌃⌄`, tarjetas compactas y paginación variable en tablas/listados.
  - **Calendario Móvil estilo Apple / Google Calendar:** Vista exclusiva para celular (`Mes` con grilla compacta con indicadores + timeline del día seleccionado, y vista `Agenda`) aplicada en `/agenda`, portales de ministerio y `Tareas`.
- [x] **Evolución de Portales Ministeriales (`/ministerios/[id]`):**
  - Reorganización en **6 sub-secciones**: `Inicio`, `Cumpleaños`, `Integrantes` (buscador y filtros exclusivos de integrantes del ministerio, importación Excel y alta de integrantes), `Tareas`, `Células` (solo células propias del ministerio) y `Agenda`.
  - Unificación de la política de membresía en ministerios: eliminación de la distinción/etiqueta `"Ministerio Sensible"` (todos los ministerios requieren bautismo para titulares y colaboradores, manteniendo asistentes abiertos).
  - Vinculación directa de usuarios desde la ficha de persona y listado de correos pendientes sin iglesia al enviar invitaciones en `/usuarios`.
- [x] **Tareas de Equipo por Ministerio (`20261212183000_tareas_ministerio_y_recordatorios_celula`):**
  - Catálogo personalizable de tipos de tarea por ministerio (`tipos_tarea_ministerio`) con nombre, descripción, color y **selector buscable de +40 íconos uniformes** en español (guitarra, proyector, enseñanza/biblia, consola, transmisión, cocina, cobro, recepción, manos, etc.).
  - Asignaciones por fecha (`asignaciones_tarea_ministerio`) con visualización general en **Calendario** y **Listado diario**, filtros por **Persona** (con atajo *"Mis tareas"*) y por **Tipo de tarea**, más exportación a PDF (con gráfico) y Excel.
- [x] **Módulo Completo de Células / Grupos Pequeños (`/celulas` y `/celulas/[id]`, migraciones `20261212000000` y `20261212163000`):**
  - Acceso exclusivo para encargados de célula, `ADMIN_PASTOR` o usuarios con permiso de solo lectura (`verTodasCelulas`); vínculo opcional con un ministerio y filtro por célula en el directorio.
  - **4 sub-secciones**: `Inicio` (resumen y KPIs globales de las células visibles), `Células` (tarjetas de gestión), `Encuentros` (búsqueda, filtros por célula y rango de fechas, paginación, exportación PDF/Excel, notas generales y toma de asistencia integrante por integrante) y `Seguimiento Personal` (notas privadas cifradas con AES-256-GCM y compartición revocable con el mismo estándar de seguridad que Consejería).
  - **Recordatorios de Asistencia por Correo (Automáticos y Manuales):** Cron diario (`CelulaAsistenciaRecordatorioService`, `@Cron('0 9 * * *')`) adaptado a la frecuencia de cada célula (`SEMANAL` / `QUINCENAL` / `MENSUAL`) sin envíos duplicados, más botón y endpoints de envío manual para `ADMIN_PASTOR` (`POST /api/v1/celulas/:id/recordatorio-asistencia` y `POST /api/v1/celulas/recordatorio-asistencia/enviar`).
- [x] **Permisos Granulares por Usuario (`PermisosMinisterioService`):**
  - Niveles por ministerio `GESTION` vs `SOLO_LECTURA` (los perfiles de solo lectura quedan bloqueados en backend y UI para editar horarios, reuniones, actas, tareas o integrantes).
  - Permiso `puedeModificarPersonas`: solo `ADMIN_PASTOR` o líderes expresamente habilitados pueden modificar datos de personas, avanzar etapas o editar familias; el resto únicamente puede registrar altas.
  - Permisos de supervisión de solo lectura `verTodosMinisterios` y `verTodasCelulas` configurables desde `/usuarios`, con consistencia estricta en `/dashboard` y `/reportes`.
- [x] **Reportes Multi-Pestaña y Exportación Filtrada con Gráficos Vectoriales (`/reportes` y vistas operativas):**
  - Pestañas dinámicas según rol: **`General`** (exclusivo `ADMIN_PASTOR`, incluye PDF Ejecutivo con gráficos vectoriales), **`Ministerios`** (1 o todos los ministerios autorizados, comparativa Líderes+Colaboradores vs Asistentes y reporte de **Tareas por Ministerio** con distribución de carga por persona) y **`Células`** (filtro por ministerio, buscador y **multi-selección de células**, `% de Asistencia por Célula`, evolución temporal, `% de Asistencia por Miembro` con filtro de baja asistencia `< 50%` y registro de temas tratados).
  - Generador nativo de gráficos vectoriales y KPIs en PDF (`SamiReporteFormatter` sobre `pdfkit`) + endpoint genérico `POST /api/v1/reportes/exportar-tabla` para exportar en 1 clic a **PDF (con gráfico)** y **Excel (CSV UTF-8 BOM)** respetando los filtros activos desde **Personas**, **Encuentros**, **Tareas** y todas las pestañas de **Reportes**.
- [x] **Unificación Conceptual Ministerial ("Siervos" + `esEncargado`) y Refinamiento Integral UI/UX Web y PWA Móvil:**
  - Unificación de *Líderes* y *Colaboradores* en una única categoría **Siervos** con indicador booleano **`esEncargado`** (marca identitaria con badge petróleo + estrella y cambio en 1 clic vía `PATCH /api/v1/ministerios/:id/asignaciones/:personaId/encargado`), manteniendo 100% retrocompatibilidad en PostgreSQL.
  - **Inicio y Personas:** Eliminación de CTA redundante en móvil, grilla simétrica 2x2 de recorrido con indicador de Siervos/Encargados en cabecera, botones compactos `Saludar` en cumpleaños sin separador colgante, desplegable unificado `Exportar / Importar ▾`, filas móviles en 2 líneas sin truncamiento de apellidos y tabla escritorio de una línea en `Edad / Sexo`.
  - **Agenda Web y Móvil:** Diferenciación visual entre rutina fija (filas ligeras) y eventos especiales/con notas (tarjetas destacadas) + interruptor **`Ocultar rutina fija`**, sub-seccionado móvil (`Calendario` / `Horarios fijos`), ocultamiento del FAB en Agenda móvil y corrección de pluralización de días invariables y chips duplicados.
  - **Células, Usuarios, Configuración y Anti-Zoom PWA:** Tarjetas de integrantes en 2 filas con badges `whitespace-nowrap`, modal de Encuentro con 2 pestañas (`Datos del encuentro` / `Asistencia (X/Y)` con buscador) y barra de acciones sticky + corrección de desborde en input `Fecha`; menú flotante `Gestionar ▾` en Web y Móvil y buscador de ministerios en Permisos de `/usuarios`; escalabilidad de Importación Excel con buscador de ministerios y paginación en previsualización (`15/25/50`) + filtro rápido (`Todos / Válidos / Con problemas`); Configuración estilo iOS Settings en 4 acordeones colapsables con selector de logos unificado en 3 columnas; y `viewport` anti-zoom (`maximum-scale=1`, `user-scalable=no`, `touch-action: manipulation`, inputs `>= 16px` en móvil) + `safe-area` inferior.
- [x] **Evolución del Ciclo de Vida de Persona (7 Estados), Indicadores Derivados, Disciplina Pastoral y Ficha en 4 Pestañas (`20261213210000_estados_persona_7_disciplina_discipulador`):**
  - Catálogo cerrado de **7 estados** (`VISITANTE_NUEVO`, `ASISTENTE_RECURRENTE`, `EN_DISCIPULADO`, `MIEMBRO_BAUTIZADO`, `INACTIVO`, `TRASLADADO`, `FALLECIDO`), eliminando `LIDER_ACTIVO` (con migración automática a `MIEMBRO_BAUTIZADO` preservando asignaciones) e implementando cierre automático de asignaciones activas en Ministerios y Células al pasar a estados de salida (`CambiarEstadoPersonaUseCase` / `PATCH /api/v1/personas/:id/estado`).
  - Nuevos campos `barrioZona`, `discipuladorId` (auto-referencia) y bandera pastoral reservada de disciplina (`enDisciplina`, `fechaInicioDisciplina`, `motivoDisciplina` vía `PATCH /api/v1/personas/:id/disciplina`, exclusiva de `ADMIN_PASTOR` / Ancianos).
  - Indicadores derivados sin booleanos redundantes en BD (`estaSirviendo` y `tieneDiscipulador`) + filtros rápidos en `/personas` (*"Miembros sirviendo"*, *"Miembros sin servicio activo"*, *"Sin discipulador asignado"*).
  - **Reestructuración de la Ficha de Persona (`/personas/[id]`) en 4 pestañas (`SubSectionTabs`):** `Información General` (datos, estado con modal guiado, membresía + discipulador buscable y bloque reservado de Disciplina), `Vínculos` (Familia, Ministerios activos e históricos con badges `Siervo`/`Encargado`, Células), `Consejería Confidencial` (condicional RN-06) y `Perfil` (Historial operativo + formulario rápido `POST /api/v1/personas/:id/seguimientos` y Configuración de Usuario SAMI).
- [x] **Evolución del Módulo de Consejería Confidencial RN-06 en Web y Móvil (`20261213220000_consejeria_categorias_archivo_reglas_comparticion`):**
  - Catálogo cerrado de **5 categorías** (`ACOMPANAMIENTO`, `MATRIMONIAL_FAMILIAR`, `CRISIS_SALUD`, `DISCIPLINA`, `SEGUIMIENTO_PASTORAL`), estado de archivo lógico (`archivada`, `fecha_archivado`) excluido del listado activo y accesible desde acceso discreto en Ficha de Persona, y entidad `ReglaComparticionConsejeria` (`INDIVIDUAL`, `PERSONA` con propagación automática opcional de futuras notas, y `LOTE_FILTRO`).
  - Destinatarios restringidos a `ADMIN_PASTOR` y `LIDER_MINISTERIO` activos en solo lectura estricta, **compromiso de confidencialidad y secreto pastoral** auditado antes del primer descifrado (`CONFIDENCIALIDAD_ACEPTADA`), y revocación inmediata en 1 clic por autor o `ADMIN_PASTOR`.
  - Sub-seccionado en **3 vistas** (`Notas Activas`, `Compartidas y Accesos`, `Archivo`) con **6 filtros combinables (AND)** (Persona, Ministerio, Rango de edad, Sexo, Fecha de emisión y Categoría) en panel desktop y BottomSheet/modal móvil, políticas HTTP `Cache-Control: no-store` y exclusión total de almacenamiento local u offline en Web/PWA y Móvil (`apps/mobile`).

---

## Fase 7: Refinamiento de Dominio, Consejería Avanzada, Privacidad Operativa e Infraestructura de Agenda — **EN PROGRESO (`v1.2.0` -> `v1.3.0`)**

### Bloque 7A: Servicio Estricto, Disciplina con Suspensión Temporal y Loader de Marca (`v1.2.0`) — **COMPLETADO**
- [x] **Cálculo estricto de `estaSirviendo` (`20261213230000_disciplina_suspension_servicio`):** Evaluar exclusivamente asignaciones activas con rol `SIERVO` o `ENCARGADO` en Ministerios o `ENCARGADO` en Células, excluyendo a quienes participan únicamente como `ASISTENTE` (ej. adolescentes o niños en ministerios etarios).
- [x] **Elegibilidad y flujo completo de Disciplina Pastoral:** Restringir la disciplina exclusivamente a personas en estado `MIEMBRO_BAUTIZADO`; permitir elegir entre **suspender temporalmente asignaciones de servicio** (`SUSPENDIDA_POR_DISCIPLINA`, sin tocar roles de `ASISTENTE`) o **finalizarlas**; y habilitar **Levantar disciplina** con nota pastoral obligatoria y restauración opcional de los servicios suspendidos.
- [x] **Alta masiva filtrada en Células:** Filtros rápidos por Ministerio y Estado + acción `Seleccionar todos (N)` sobre los resultados visibles en el modal *"Sumar personas a la célula"*.
- [x] **Pantalla de carga fluida con identidad oficial (`SamiFluidLoader.tsx`):** Reemplazo del estado de carga inicial en `ProtectedShell.tsx` por animación SVG 2D con el logo oficial de *Iglesia Río de Vida* configurado en `ThemeProvider`, arcos fluidos en paleta petróleo/turquesa/naranja y soporte `prefers-reduced-motion`.

### Bloque 7B: Escalabilidad y Procesos Pastorales en Consejería + Ministerios de Servicio Puro (`v1.2.0`) — **PENDIENTE (Prioridad Inmediata)**
- [ ] **Combobox unificado con autocompletado real:** Reemplazar el patrón duplicado (`input` + `<select>` nativo) en Consejería y sus filtros (Persona, Ministerio, Célula) por un único Combobox insensible a tildes con lista flotante compacta y chip removible (`×`).
- [ ] **Suscripción de seguimiento en Consejería + Paginación:** Gestionar la lista personal de personas suscriptas a acompañamiento (con buscador, filtros por ministerio/célula/estado y multiselección), priorizarlas en el selector de notas (con toggle discreto *"Incluir toda la congregación"*) y paginar los listados de notas (`10 / 20` por página).
- [ ] **Procesos Pastorales (`ProcesoPastoral`) + CRUD y compactación de notas:**
  - Agrupar notas bajo un proceso con `titulo`, `estado` (`EN_CURSO` | `CONCLUIDO`), `conclusion` opcional y **1 o más `participantes`** (resuelve matrimonios, noviazgos, restauración entre hermanos o familias) sin mezclar etapas históricas distintas de una misma persona.
  - Habilitar **edición y eliminación** de notas propias (con confirmación), tarjetas compactas (extracto de 2 líneas + expandir) y coherencia de compartición/revocación RN-06 a nivel de proceso o nota.
- [ ] **Ministerios de Servicio Exclusivo (`soloSiervos: boolean`):** Interruptor en creación/configuración de ministerio para áreas técnicas o de apoyo (Música, Multimedia y Sonido, Recepción) que oculta la gestión de `Asistentes` y restringe las asignaciones exclusivamente a `Siervo` / `Encargado`.
- [ ] **Deuda Técnica — Estandarización de Zona Horaria Argentina (`America/Argentina/Cordoba` / UTC-3):**
  - **Problema detectado:** En distintos módulos se usa `getUTCDate()` / `getUTCFullYear()` / `toISOString()` sobre la **fecha actual o de referencia** (`ahora`, `fechaRef`, `fechaReferencia`), lo que provoca que a partir de las **21:00 hs de Argentina (UTC-3)** el sistema considere que ya es el día siguiente en UTC (ej. cumpleaños del 17/12 marcados como *"Hoy"* el 16/12 a las 21:36 hs).
  - **Solución técnica:**
    - Centralizar un único helper en `packages/domain` (o utilidad compartida) usando `Intl.DateTimeFormat` fijado a `timeZone: "America/Argentina/Cordoba"` para obtener `{ anio, mes, dia }` de la fecha actual.
    - Reemplazar únicamente los usos de `getUTC*` aplicados a **"hoy" / `fechaReferencia`** en `obtener-resumen-dashboard`, `obtener-detalle-ministerio`, `procesar-recordatorios-cumpleanos`, `exportar-reporte`, `rango-etario.vo.ts`, `agenda.service.ts` y `seed.ts`.
    - **Regla de no regresión:** Mantener intacto el parseo UTC (`getUTC*`) al leer fechas calendario sin hora desde PostgreSQL o Excel (`fechaNacimiento`, `excel-mapper.ts`), evitando desfases al día anterior.
    - Configurar `TZ=America/Argentina/Cordoba` en el entorno de `apps/api` (local y Render) como respaldo para cron jobs (`@Cron`) y logs.



### Bloque 7C: Privacidad Operativa de Células, Reuniones Internas y UX de Encuentros (`v1.3.0`) — **PENDIENTE (Prioridad Alta)**
- [ ] **Matriz de alcance sobre Células según rol ministerial:**
  - *Encargado de ministerio:* visibilidad y gestión completa de todas las células de su ministerio.
  - *Encargado de célula:* gestión completa únicamente de su célula asignada.
  - *Siervo del ministerio padre:* acceso únicamente a `Integrantes` (sumar/quitar participantes), bloqueando por API y UI la visualización de `Encuentros`.
- [ ] **Cierre automático y privacidad de "Observación breve" en Encuentros:** Al guardar asistencia/encuentro, cerrar el modal automáticamente tras confirmar respuesta del servidor y mostrar toast; aclarar bajo el campo que la observación breve es visible solo para encargados de la célula, encargado del ministerio padre y ancianos.
- [ ] **Integración de notas privadas de Célula con Consejería (RN-06):** Unificar las notas tomadas sobre integrantes desde una célula como un acceso directo que crea registros en **Consejería Confidencial** etiquetados con `origen: "CELULA"` y `celulaId`, heredando cifrado AES-256-GCM y compartición revocable.
- [ ] **Bloqueo de edición de horarios fijos ajenos y privacidad de reuniones internas en Calendario:**
  - Impedir en Backend y UI que un encargado de ministerio modifique o elimine horarios fijos de otros ministerios.
  - Agregar visibilidad `PUBLICO_CONGREGACION` vs `SOLO_MINISTERIO` en eventos/horarios para que las reuniones internas de equipo (ej. equipo de Adolescentes o ensayo de Música) no aparezcan en el calendario de otros ministerios.
- [ ] **Accesibilidad rápida de estados de tareas:** Píldoras semánticas claras y transición de estado en 1 clic sin abrir formulario completo.

### Bloque 7D: Calendario Inteligente, Roles Separados, Onboarding por Código Temporal y Manual Visual (`v1.3.0`) — **PENDIENTE**
- [ ] **Espacios Comunes y Control de Superposición (`EspacioComun`):** Catálogo configurable por ancianos/administradores (`Templo`, `Salón`, `Escuela`, etc.) con detección de conflictos de horario al agendar, más opción `"Otro (lugar libre)"` sin validación de superposición (ej. playón).
- [ ] **Excepciones Recurrentes y Períodos de Vacaciones/Receso (`PeriodoReceso`):**
  - Regla de exclusión ordinal opcional en horarios fijos (ej. *"Todos los viernes excepto el 3er viernes del mes"*) + excepciones puntuales por fecha (cancelar, mover fecha/hora o cambiar lugar solo ese día).
  - Rango de vacaciones/receso configurable por Ministerio o Célula que suspende las ocurrencias fijas automáticas manteniendo habilitada la creación de eventos especiales puntuales.
- [ ] **Separación de rol `ADMIN_SISTEMA` vs `PASTOR_ANCIANO` y visibilidad del Historial Operativo:** Desacoplar la administración técnica (usuarios, logos, espacios comunes, futuros tickets) del acceso pastoral sensible (`Consejería Confidencial` y `Disciplina Pastoral`), y acotar el historial de seguimiento operativo a `PASTOR_ANCIANO` y `Encargados` del ámbito de la persona.
- [ ] **Onboarding Masivo: Código / Link de Unión Temporal (`CodigoUnionIglesia`):**
  - Generador en `/usuarios` (exclusivo `ADMIN_PASTOR` / `ADMIN_SISTEMA`) de código corto legible + QR/enlace con vigencia configurable (`2 horas`, `24 horas`, `7 días`), límite opcional de usos, rol inicial seguro (`SERVIDOR` sin permisos especiales) y opción de aprobación manual antes de activar permisos.
  - Botón de **revocación / regeneración inmediata** en 1 clic para presentaciones y talleres congregacionales.
- [ ] **Manual de Usuario Visual por Rol (`/ayuda`):** Guía ilustrada integrada en la aplicación (servida desde `public/manual/`) segmentada por perfil (*Servidores/Recepción*, *Encargados de Ministerio/Células* y *Pastores/Ancianos*) con capturas anotadas y flujos paso a paso.

---

## Backlog Futuro / Próximas Iteraciones (`v2.0.0` y Evoluciones Estructurales)
- [ ] **Integración de Base Compartida SAMI + SAAC (`v2.0.0` — Ecosistema):** Unificación de identidad y padrón de personas entre SAMI y el Sistema de Administración de Campamentos (SAAC) preservando aislamiento de confidencialidad RN-06.
- [ ] **Subgrupos y Clases dentro de Ministerios (Caso de Uso: Escuela Bíblica):** Extensión del agregado `Ministerio` mediante `SubgrupoMinisterio` (`admiteSubgrupos: boolean`, incompatible con `soloSiervos: true`) con rangos etarios (`edadMinima`–`edadMaxima`), aula/lugar, roles `ENCARGADO_CLASE`, `MAESTRO` y `ALUMNO`, asistencia y tema bíblico por clase.
- [ ] **Widgets Personalizables en Inicio (`/dashboard`):** Configuración por usuario para elegir tarjetas visibles y orden en el tablero inicial (fijar ministerios frecuentes, ocultar widgets no utilizados o mostrar vista compacta de calendario).
- [ ] **Paridad de App Móvil Nativa (`apps/mobile` — Expo):** Incorporar en la app nativa los módulos de Agenda, Células (encuentros y toma de asistencia), Tareas de Ministerio y Familias.
- [ ] **Notificaciones Push (PWA Web Push / Expo Push) e Integración `.ics`:** Alertas nativas para tareas asignadas, reprogramaciones, recordatorios de células y suscripción de calendarios externos.
- [ ] **Pruebas E2E Automatizadas en Navegador (Playwright):** Cobertura automatizada de flujos críticos multi-rol en `apps/web`.
