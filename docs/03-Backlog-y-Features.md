# 03 - Backlog y Features de SAMI

Seguimiento de estado de los hitos técnicos y funcionales de **SAMI** (*Software de Administración de Miembros para Iglesias*).

---

## Mapa de Versionado del Software (SemVer + Codenames)

SAMI adopta **Semantic Versioning (`vMAJOR.MINOR.PATCH`)** acompañado de un nombre clave por versión mayor/menor para mantener trazabilidad en `package.json`, Git Tags, pie de página de `/configuracion` y futura integración con **SAAC**.

| Versión | Nombre Clave | Alcance Técnico y Funcional | Estado |
| :--- | :--- | :--- | :---: |
| **`v1.0.0`** | **Fundación** | Fases 1 a 4: Dominio puro, Directorio, Ministerios, Seguimiento operativo, Consejería cifrada AES-256-GCM, Búsqueda difusa (`unaccent`/`pg_trgm`), Reportes PDF/CSV y Onboarding Google/OTP. | **Liberada** |
| **`v1.1.0`** | **Comunidad** | Fases 5 y 6: Portales ministeriales con identidad propia, Agenda recurrente, Familias, Importación Excel/CSV, Células con recordatorios automáticos, Tareas con íconos y Permisos granulares. | **Liberada** |
| **`v1.2.0`** | **Pastoral** | Ciclo de vida de 7 estados, Disciplina con suspensión temporal de servicios, Loader fluido de marca (`SamiFluidLoader`), Procesos Pastorales multi-participante, Suscripción de seguimiento, Combobox en Consejería, `soloSiervos` y estandarización de zona horaria Argentina (UTC-3). | **Liberada** |
| **`v1.3.0`** | **Congregación** | Rediseño UX de Consejería (Dashboard, privacidad visual, vista `/consejeria/procesos/[id]`), matriz de alcance en Células, aislamiento de reuniones internas en Calendario, Espacios comunes con control de superposición, Períodos de vacaciones/receso, Separación de rol `ADMIN_SISTEMA` vs `PASTOR_ANCIANO`, Código de unión temporal para talleres y Manual visual por rol. | **Liberada** |
| **`v1.4.0`** | **Escuela Bíblica / Subgrupos** | Fase 8: Subgrupos/clases dentro de ministerios (`admiteSubgrupos`), roles internos (`ENCARGADO_CLASE`, `MAESTRO`, `ALUMNO`), asistencia y tema bíblico por clase, e integridad del padrón ministerial. | **Liberada** |
| **`v1.5.0`** | **Pulso** | Fase 9: Pestañas personalizables por ministerio (`configuracionPestanas`), galería visual de 15 widgets en Inicio (`configuracionDashboard`), Web Push (PWA/VAPID), feed `.ics` (RFC 5545), `Dark Mode Wipe` y `OdometerNumber`. | **Liberada** |
| **`v1.6.0`** | **Operación & Paridad** | Fase 10 y 11: Paridad operativa completa en `apps/mobile` (M1, M2 y M3 con Expo Push), subdivisión de `/usuarios` con menú `Gestionar ▾` y eliminación segura, `AuditoriaSistema` con `diff` legible, notificaciones inteligentes, avatares WebP, QR reales y E2E Playwright. | **Liberada** |
| **`v1.7.0`** | **Ecosistema** | Fase 12: Integración bidireccional inicial **SAMI ↔ SAAC** (matching en cascada, participaciones, SSO de ticket único 60s), campos `domicilio`/`tutorNombre`/`telefonoEmergencia`, Auditoría avanzada con **Rollback exclusivo Super-Admin**, reforma mobile (`SwipeableTabPager` 1:1, `UnifiedSideMenu`, `PullToRefresh`, `EdgeSwipeDrawer`, fix Dark Mode iOS, `AppSplashScreen`) y logo por defecto **`Escudo Circular Petróleo`**. | **Liberada** |
| **`v2.0.0` – `v2.5.0`** | **Ecosistema Unificado** | Convergencia Variante C.1 (1 PostgreSQL/Prisma + 1 NestJS + 2 PWAs `apps/web` y `apps/saac`). **Completadas:** Fases 1–4, Fases 9–12 y **Fase 5B** (retiro del puente S2S legacy `integracion-saac`, suite en verde, higiene `.gitignore` y sincronización documental). | **Liberada** |
| **`v2.6.0`** | **Operación de Campo (Pasada A)** | **Mapa Interactivo del Predio** (`Grupos → Mapa del Predio` con pines porcentuales, ocupación en vivo, mini cuadrícula de camitas, modo edición táctil y caché offline `sw.js` + IndexedDB) y **Clonar Estructura de Campamento Anterior** (transacción atómica con copia independiente de mapa, remapeo de `grupoId`, tarifas, cronograma con desplazamiento de fechas y staff opcional; **0 inscriptos, 0 pagos y 0 movimientos clonados**). | **Liberada** |
| **`v2.7.0`** | **Ecosistema Unificado (Fase 13)** | SAAC `/mapa` independiente con **Constructor Visual 2D SVG puro** (19 elementos, 33 íconos Lucide, cola optimista) y SAMI Web con **caché SWR (`@tanstack/react-query`)** excluida de RN-06 y toggle optimista de Favorito / En lectura. | **Liberada** |
| **`v2.8.0`** | **Ecosistema Unificado (Fase 14)** | Mobile escalable en `Células → Biblioteca` (40+ células) y `Agenda → Reuniones de Equipo`, **Presencia en Tiempo Real Super-Admin** (`lastSeenAt` + heartbeat 45s) y **Modo Pantalla Completa** en `/mapa` con selección persistente. | **Liberada** |
| **`v2.9.0`** | **Ecosistema Unificado (Fase 15)** | **Turnos Livianos de Servidores sobre Agenda** (detector de solapamientos, copia de reunión anterior, Widget #17 optimista, push y `.ics`), **Alertas por Ausencias Consecutivas Configurables** (Células y Clases, Widget #18, WhatsApp/RN-04/Atendido) y versión unificada `v2.9.0` con docs sincronizados. | **Liberada** |
| **`v2.10.0`** | **Ecosistema Unificado (Fase 16)** | **Plantillas de Grupos de Tareas de Turnos** con cupo configurable, *Lazy Materialization* en `ReunionAgenda`, **delegación puntual** `puedeGestionarTurnos`, **pantalla dedicada de reunión/ocurrencia** (`/agenda/reuniones/[id]`, `/agenda/ocurrencia/[cronogramaId]/[fecha]`) con mutaciones optimistas `0 ms`, `/agenda/plantillas-turnos` y rediseño editorial de tarjetas en `/ministerios`. | **Liberada** |
| **`v2.10.1`** | **Ecosistema Unificado (Fase 16B)** | **Tareas y cupos diferenciados por rutina fija** (`cronograma_grupo_tareas_config`, almacenamiento esparcido, preservación histórica `fueraDeRutinaActual`) y **cola optimista FIFO serializada (`0 ms`)** (`OptimisticMutationQueue`) con reconciliación `tmpId -> realId`, carga rápida con `Enter` y asignación multi-cupo fluida sin saltos de layout. | **Liberada** |
| **`v2.11.0`** | **Ecosistema Unificado (Fase 17)** | **SAAC `/mapa`:** blindaje de selección persistente y **Floating Toolbar** compacta en desktop/fullscreen. **SAMI:** unificación `Agenda → Turnos y Tareas` en Portal de Ministerio (`Por Fecha / Evento` y `Carga por Persona` vía `GET /ministerios/:id/turnos-resumen`), retiro de la pestaña web `Tareas` (tablas legacy intactas) y **acordeones escalables** en `/agenda/plantillas-turnos`. | **Actual** |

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
- [x] **Endpoint de Tablero (`GET /api/v1/dashboard/resumen`):** Contrato `DashboardResumenOutput`, caso de uso `ObtenerResumenDashboardUseCase` y `DashboardController`.
- [x] **Identidad Institucional "Iglesia Río de Vida (Río II)":** Tokens Tailwind (`brand-petrol: #005A70`, `brand-teal: #33A1A6`, `brand-amber: #F28C1B`), carpeta `apps/web/public/images/` y componente `BrandLogo` con fallback tipográfico.
- [x] **Autenticación Web y Layout Accesible (+30 UX - RN-05):** `AuthProvider`, cliente HTTP con interceptor 401 -> `/login`, sidebar desktop y barra inferior móvil con ícono + etiqueta visible obligatoria.
- [x] **Tablero Pastoral (`/dashboard`), Directorio (`/personas`) y Ficha Individual (`/personas/[id]`).**
- [x] **Documentación raíz (`README.md`).**

### Bloque 3B: Automatización de Cumpleaños, Ministerios y Consejería Confidencial — **COMPLETADO**
- [x] **Automatización diaria de cumpleaños (Patrón Strategy + `@nestjs/schedule`).**
- [x] **Gestión Web de Ministerios (`/ministerios` - RN-03).**
- [x] **Consejería Confidencial Web (`/consejeria` y pestaña en `/personas/[id]` - RN-06).**

---

## Fase 4: Refinamiento Estético, PWA, Búsqueda, Reportes y Onboarding Multi-Acceso — **COMPLETADA (100%)**
- [x] **Bloque 4A:** Sistema Visual Editorial "Río de Vida" (Tema Claro Marfil / Tema Oscuro Carbón), Biblioteca UI (`BentoCard`, `BottomSheet`, `UndoSnackbar`, `CelebrationFeedback`, `InstallPwaBanner`), PWA instalable sin cachear RN-06 y Tablero Pastoral Bento Grid.
- [x] **Bloque 4B:** Motor de Búsqueda Difusa (`unaccent` + `pg_trgm`) y Buscador Global `Ctrl+K / Cmd+K`.
- [x] **Bloque 4C:** Tablero Drag & Drop de Ministerios (`@dnd-kit/core`) y Módulo de Reportes Estadísticos + Exportación CSV/PDF.
- [x] **Bloque 4D:** Onboarding Multi-Acceso (Google + OTP Email), Invitaciones, `IglesiaActivaGuard`, Modo Demostración Guiado y `docs/adr/004-onboarding-multi-acceso-e-invitaciones.md`.

---

## Evolución Post-MVP — Personas Editables, Grupos Familiares y Ministerios 3 Niveles — **COMPLETADA**
- [x] Rediseño Estético Editorial estilo SAAC, Ficha de Persona Editable + Grupos Familiares, Ministerios con 3 Niveles y Portal Dedicado (`/ministerios/[id]`), Alta Directa de Miembros y Fecha de Bautismo Opcional, Reportes Avanzados y Exportación PDF Visual, Filtros Completos y Ordenamiento en Tablas, Personalización de Portales Ministeriales y Administración Completa de Usuarios.

---

## Fase 5: Portales Colaborativos, Agenda, Familias, Importación Masiva y Producción — **COMPLETADA**
- [x] Espacios de Trabajo por Ministerio (`/ministerios/[id]`), Programación y Cronogramas Recurrentes + Reuniones Generales (`/agenda`), Reuniones de Equipo y Actas, Personalización por Usuario (`/configuracion`), Grupos Familiares Completos (`/familias`), Importación por Lote (Excel/CSV/Sheets), Seguimiento por Suscripción y Hardening de Seguridad + Despliegue en Producción (Vercel + Render + Supabase).

---

## Fase 6: Células, Tareas Ministeriales, Permisos Granulares, UX Mobile-First y Reportes Avanzados — **COMPLETADA**
- [x] Rediseño Mobile-First (`SubSectionTabs`, calendario móvil), 6 sub-secciones de ministerios, Tareas de Equipo con +40 íconos, Módulo Completo de Células con recordatorios de asistencia, Permisos Granulares (`PermisosMinisterioService`), Reportes Multi-Pestaña con PDF vectorial, Unificación Conceptual Ministerial ("Siervos" + `esEncargado`), Ciclo de Vida de 7 Estados con Disciplina Pastoral y Evolución de Consejería Confidencial RN-06 (categorías, archivo y reglas de compartición).

---

## Fase 7: Refinamiento de Dominio, Consejería Avanzada, Privacidad Operativa e Infraestructura de Agenda — **COMPLETADA (`v1.2.0` y `v1.3.0`)**
- [x] **Bloque 7A (`v1.2.0`):** Cálculo estricto de `estaSirviendo`, Disciplina Pastoral con suspensión temporal de servicios, alta masiva filtrada en Células y `SamiFluidLoader.tsx`.
- [x] **Bloque 7B (`v1.2.0`):** `SearchableCombobox`, suscripción de seguimiento en Consejería, `ProcesoPastoral` multi-participante (`/consejeria/procesos/[id]`), `soloSiervos: boolean` y estandarización de zona horaria `America/Argentina/Cordoba`.
- [x] **Bloque 7C (`v1.3.0`):** Rediseño UX de `/consejeria`, matriz de alcance sobre Células, unificación de notas privadas de célula con Consejería, bloqueo de edición de horarios fijos ajenos, visibilidad `PUBLICO_CONGREGACION` vs `SOLO_MINISTERIO` y transición de estados de tareas en 1 clic.
- [x] **Bloque 7D (`v1.3.0`):** `EspacioComun` con control de superposición, `PeriodoReceso` y excepciones recurrentes, separación `ADMIN_SISTEMA` vs `PASTOR_ANCIANO`, `CodigoUnionIglesia` y Manual de Usuario Visual por Rol (`/ayuda`).

---

## Fase 8 — v1.4.0 "Escuela Bíblica / Subgrupos" ✅

**Estado:** Completada y desplegada (`v1.4.0`)  
**Objetivo:** Habilitar la gestión de clases o comisiones internas dentro de un ministerio (como *Escuela Bíblica*), con roles diferenciados, control de asistencia, registro de tema bíblico y consistencia estricta del padrón ministerial.

- [x] **Subgrupos por Ministerio (`SubgrupoMinisterio`):** Flag `admiteSubgrupos` en `Ministerio` (excluyente con `soloSiervos`), roles internos `ENCARGADO_CLASE`, `MAESTRO` y `ALUMNO`.
- [x] **Control de asistencia y tema bíblico (`temaBiblico`).**
- [x] **Integridad del padrón al sumar integrantes:** Filtro `Solo integrantes de este ministerio` por defecto y auto-inscripción opcional en ministerio padre.
- [x] **Estabilidad y fixes de UI:** Persistencia de `admiteSubgrupos`, prevención de `TypeError: .map is not a function` y ajustes mobile en `/consejeria` (`Inicio`).

---

## Fase 9 — v1.5.0 "Pulso" (Personalización, Conectividad y Pulido Mobile-First) ✅

**Estado:** Completada y desplegada (`v1.5.0`)  
**Objetivo:** Personalización por ministerio y usuario, conectividad externa (Web Push y `.ics`) y micro-interacciones nativas sin librerías pesadas.

- [x] **Personalización (`Bloque 9A`):** `configuracionPestanas` en `Ministerio`, `configuracionDashboard` en `Usuario` y catálogo ampliado a **15 widgets** en `/dashboard`.
- [x] **Conectividad Externa (`Bloque 9B`):** Web Push PWA (`SuscripcionPush`, `PushNotificationService`, `web-push`, VAPID, `sw.js`) y feed `.ics` RFC 5545 (`tokenCalendarioIcs`, `TZID=America/Argentina/Cordoba`).
- [x] **Pulido Mobile (`Pasada 1`):** Limpieza de encabezados/FAB duplicados, Agenda compacta, Dashboard/Usuarios/Ministerios y `BottomTabBar`.
- [x] **Galería Visual de Widgets y Micro-interacciones (`Pasada 2`):** Galería visual en `/configuracion?tab=inicio`, `Dark Mode Wipe` (View Transitions API) y `OdometerNumber.tsx`.

---

## Fase 10 — v1.6.0 "Operación & Paridad" (Mobile M1–M3, Administración, Auditoría y Notificaciones Inteligentes) ✅

**Estado:** Completada (`v1.6.0`)  
**Objetivo:** Completar la paridad operativa de `apps/mobile` (Expo), robustecer la administración y trazabilidad del sistema (aislada de **RN-06**), incorporar notificaciones inteligentes con control anti-spam y refinar la UX de `/agenda` y `/ministerios`.

### 1. Paridad Operativa en `apps/mobile` (Expo)
- [x] **Bloque M1 — Células, Asistencia y Clases (Escuela Bíblica):** Listado y detalle de células, toma de asistencia rápida en fecha local (`America/Argentina/Cordoba`) con botón *"Marcar todos presentes"*, e integración de subgrupos/clases (`admiteSubgrupos`) con campo `temaBiblico`.
- [x] **Pulido UI Mobile (Células y Clases):** Etiqueta `"Datos"` sin truncar, pie de modal de `Encuentro` en 1 fila sin botones duplicados, ocultamiento de FAB `+ Nuevo` en `Encuentros` y `Notas`, cabecera compacta de célula, mayor altura en textarea de `Notas`, eliminación de doble `+` en `"Sumar integrantes"` e iniciales de ministerios sin preposiciones (`"Ministerio de Niños"` -> `MN`).
- [x] **Bloque M2 — Agenda, Tareas de Ministerio y Enlace `.ics`:** Vistas `Calendario` y `Horarios fijos` con capitalización en español, modal `Sincronizar .ics` (`GET /api/v1/agenda/ics/token` y `POST /api/v1/agenda/ics/regenerar`) y pantalla `Mis Tareas` / Tareas por ministerio con check táctil en 1 toque.
- [x] **Bloque M3 — Grupos Familiares y Expo Push Notifications:** Listado de familias con búsqueda rápida, detalle con vínculos y acciones de sumar/desvincular, integración de `expo-notifications` con toggle en `Configuración`, registro de `ExpoPushToken` en `SuscripcionPush` (degradación limpia en emulador) y navegación al tocar la alerta.

### 2. Administración, Notificaciones Inteligentes y Auditoría (`apps/api` + `apps/web` + `apps/mobile`)
- [x] **Pasada A — `/usuarios` en 3 pestañas y Eliminación Física Segura:** Subdivisión con `SubSectionTabs` (`Usuarios`, `Invitaciones`, `Códigos temporales`), filtros combinables (búsqueda, estado, rol, consejería, vínculo con persona) y `DELETE /api/v1/usuarios/:id` restringido a cuentas sin historial operativo (protege auto-eliminación y último `PASTOR_ADMIN`; responde `409 Conflict` sugiriendo desactivar si tiene historial).
- [x] **Pasada B — Notificaciones Inteligentes y Cooldown Anti-Spam:**
  - Tabla `LogNotificacion` con **cooldown de 24 horas** en recordatorios individuales (`429 Too Many Requests` y botón deshabilitado *"Recordado hoy HH:mm"*).
  - Envío selectivo a **células sin asistencia cargada** en los últimos 7 días (`GET /api/v1/celulas/pendientes-asistencia`, `POST /api/v1/celulas/recordar-asistencia-pendientes`) con modal de vista previa y checkboxes.
  - Preferencias por usuario (`preferenciasNotificaciones Json?` en `Usuario`) en web y mobile: switches por tipo y selector de anticipación (`15 min`, `30 min`, `1 hora`, `1 día antes`).
- [x] **Pasada C — Auditoría del Sistema (`AuditoriaSistema`) y Digest Semanal:**
  - Tabla `AuditoriaSistema` completamente aislada de la bóveda confidencial **RN-06**, servicio tolerante a fallos integrado a `Usuarios`, `Invitaciones`, `Ministerios`, `Notificaciones` y **`Personas`** (altas, cambios de estado, inactivaciones y `diff` legible `antes -> después`).
  - Pantalla `/admin/auditoria` con acceso visible en menú solo para administradores, filtros por módulo (incluyendo `Personas`), fechas y texto libre, detalle desplegable `Ver detalle` con tabla `Campo | Antes | Después` (y toggle secundario `Ver JSON crudo`) y enlaces directos a la entidad.
  - Cron de **digest semanal por correo** (lunes 08:00 hs, `America/Argentina/Cordoba`) con tareas, próximas reuniones y células pendientes, más endpoint de prueba solo para admin.

### 3. Refinamiento UX Web y Mobile (`apps/web`)
- [x] **Rediseño de `/agenda`:** Calendario mensual arriba de todo (`above the fold`) con `SubSectionTabs` (`Calendario` / `Horarios y reglas`), cabecera simplificada a `+ Nuevo evento` y menú `⚙ Configurar ⌄`, popover **multiselección** de filtros (*Todas*, *Solo Iglesia*, *Limpiar* y combinaciones por ministerio respetando `SOLO_MINISTERIO` y mostrando calendario vacío sin selección), etiqueta corta `"Todo"` anti-salto de línea, buscador/filtro en `Horarios fijos` y controles compactados en mobile.
- [x] **Pulido de `/ministerios`:** Tarjetas de `Portales` compactadas (1 línea de KPIs `siervos · asistentes · enc.`), `colorHex` limitado a barra superior de 4px y avatar, selección por clic con **barra de acciones contextual única** (`Abrir portal`, `+ Sumar`, `Organizar`) elevada sobre `BottomTabBar` en mobile (`safe-area`), acceso directo al portal desde título/`↗` o doble clic, y filas de `Disponibles` en `Organizar Equipos` reducidas a 1 sola línea compacta.
- [x] **Fixes Mobile en `/admin/auditoria`:** Etiquetas visibles **`Desde`** y **`Hasta`** en grilla de 2 columnas (compatibilidad iOS Safari) y ocultamiento del FAB `+ Nuevo` superpuesto.

---

## Fase 11 — v1.6.0 "Atalaya" → v1.6.2 (Consolidación, Avatares, QR Real, Escáner y E2E CI) ✅

**Estado:** Completada y desplegada (`v1.6.2`)  
**Objetivo:** Consolidar la experiencia multi-rol, incorporar gestión de avatares con almacenamiento externo en Supabase Storage, habilitar QR reales escaneables con modo proyección y cámara integrada, mejorar escalabilidad de historiales/importaciones y automatizar la suite E2E con Playwright en CI.

- [x] **Avatares de Usuario (`Supabase Storage` + Recortador WebP):** Campo `avatarUrl` en `Usuario` (`add_usuario_avatar_url`), preservación de foto inicial de Google solo si no hay avatar propio, endpoints `POST/DELETE /api/v1/usuarios/me/avatar` (bucket público `avatars`, límite 2 MB y validación MIME/firma), componente `<UserAvatar />` con fallback a iniciales y modal `<AvatarCropModal />` con recorte circular `1:1`, zoom (`1x–3x`), rotación 90° y compresión a `256×256 px` WebP.
- [x] **QR Real, Modo Proyección y Escáner con Cámara:** Reemplazo del ícono decorativo en *"Código de Unión para Taller"* por `<QRCodeSVG>` (`qrcode.react`) con acciones *Copiar enlace*, *Descargar PNG* y *Abrir para proyectar* (`/proyectar-qr` limpio con pantalla completa); ruta `/unirse?codigo=...`; soporte unificado para invitaciones personales (`inv-...`) y códigos de taller (`RIO-XXXX`) con extracción automática desde URLs y escáner `<QrCameraScanner />` (`jsqr`, `facingMode: "environment"` con detención limpia de pistas) accesible también desde `/configuracion` en Modo Demo.
- [x] **Escalabilidad, UX y Fixes (`v1.6.0`–`v1.6.2`):**
  - Administración web de `/usuarios` unificada con menú contextual `Gestionar ▾` y buscador en permisos por ministerio.
  - Importación desde Excel escalable con buscador de ministerios insensible a acentos y paginación en tabla de previsualización.
  - Filtros (texto, tipo de evento, estado) y paginación (`5 / 10 / 20`) en **Historial de Seguimiento Operativo (RN-04)** dentro de Ficha de Persona → *Perfil*.
  - Fix de filtros en `/agenda` separando eventos públicos/generales (ej. *Escuela Bíblica*) de internos `SOLO_MINISTERIO`, y toggle **"Solo especiales"** persistido en `Próxima Agenda` (`/dashboard`).
  - Ocultamiento total del FAB `+ Nuevo` en `/consejeria` para usuarios sin permisos pastorales (`SERVIDOR`), manteniendo **RN-06**.
  - Galería `Personalizar Inicio` con mini-wireframes diferenciados, filtro *Todos / Solo visibles* y etiquetas de categoría (`Pastoral`, `Agenda`, `Células`, `Equipo`), más layout masonry (`lg:columns-2`) en `/dashboard`.
  - Pulido de temas: renombrado a **"Navidad"** / **"¡Feliz Navidad!"**, tira de luces superior no intrusiva, nieve sutil (`<NavidadSnowfall />`) con toggle y `prefers-reduced-motion`, transición circular (`View Transitions API`) en todos los cambios de tema y color de fondo libre con cálculo automático de luminancia (`calcularLuminanciaRelativa`) en `Personalizado`.
- [x] **Suite E2E Playwright y CI (`.github/workflows/e2e.yml`):** Estabilización con `workers: 1`, cierre seguro del banner de cookies en `e2e/helpers/auth.ts`, cobertura de permisos granulares, aislamiento **RN-06** (incluyendo ausencia de FAB `+ Nuevo` para `SERVIDOR`) y filtros de `/agenda`, más pipeline automático en GitHub Actions con PostgreSQL 16 y subida de `playwright-report/` en fallos.

---

## Fase 12 — v1.7.0 "Ecosistema" (Integración SAAC, Rollback Super-Admin y UX Mobile Nativa) ✅

**Estado:** Completada y lista para release (`v1.7.0` · `"Ecosistema"`)

- [x] **Integración S2S `integracion-saac`:** Endpoints protegidos por `X-Ecosistema-Key` (`GET /personas`, `POST /visitantes`, `POST /participaciones`, `POST /sso-ticket`, `POST /sso-validate`, `GET /usuarios/verificar`, `POST/DELETE /agenda-sync` para actividades especiales multi-día en Agenda).
- [x] **Matching en cascada y carga optimizada:** `samiPersonaId` → `dni` normalizado → nombre normalizado tokenizado, acciones `VINCULAR` / `CREAR`, y carga de personas en memoria para lotes grandes.
- [x] **Nuevos campos en `Persona`:** `dni`, `domicilio`, `tutorNombre` y `telefonoEmergencia` en Prisma, Clean Architecture, sincronización S2S no destructiva y `diff` auditable.
- [x] **Participaciones en Ficha de Persona:** Subpestaña dedicada en `FichaPersonaView` con buscador, filtros por rol/año y paginación.
- [x] **Auditoría avanzada y Rollback Super-Admin:** `reversible`, `revertido`, `revertidoEn`, `revertidoPorUsuarioId`, `eventoReversionId`, `SuperAdminGuard`, `POST /api/v1/admin/auditoria/:id/revertir` (Strategy Registry, transacción atómica, bloqueo de doble reversión, aislamiento absoluto RN-06) y `PreferenciaNotificacionAdmin`.
- [x] **Reforma Mobile-First iOS/PWA:** `SwipeableTabPager` 1:1 en Ministerios, Ficha de Persona (dinámico RN-06), Consejería y Ayuda; `UnifiedSideMenu` + `useEdgeSwipeDrawer`; `PullToRefresh`; `AppSplashScreen`; fix definitivo Dark Mode iOS Safari (`color-scheme`, anti-FOUC, deduplicación de metas); apertura sincrónica de SAAC sin pisar la PWA de SAMI; revelación bajo demanda de seguimientos privados y modal `EditarPersonaModal` en 3 pestañas.
- [x] **Biblioteca de Materiales de Células y Discipulado:** `SerieMaterial`, `Material` y `MaterialCelulaRecord`.
- [x] **Logo por defecto y versionado centralizado:** **`Escudo Circular Petróleo`** restaurado por defecto en Login, Splash, Header, Sidebar e Inicio; `APP_VERSION` / `APP_CODENAME` centralizados (`v1.7.0 · "Ecosistema"`).

---

## Fase 13 (Fase 8 Ecosistema) — Biblioteca General, Agenda `horaFin`, Caché de Personas y Defensa Telefónica S2S ✅

- [x] **Directorio `/personas` con persistencia y SWR:** Sincronización de filtros/búsqueda/orden/página en URL (`router.replace`), respaldo en `sessionStorage` (`sami:personas:lastState`), caché en memoria (`staleTime = 60s`), restauración de scroll al volver desde la ficha e invalidación tras editar, promover, cambiar estado, eliminar o importar.
- [x] **Agenda y Células con `horaFin` / `fechaHoraFin` y auto-finalización:** Helper puro `resolverEstadoEfectivoReunion` en `@sami/domain` (cierre por defecto 2h), selectores `CleanTimePicker` para hora de fin en Agenda y Células, reprogramación permitida de reuniones finalizadas (`REPROGRAMADA`) con aviso contextual y estilo atenuado (`opacity-50` + badges `En curso` / `Finalizada`).
- [x] **Portal de Biblioteca General (`/biblioteca`):** Evolución de `Material` (`esPublicoIglesia`, `soloLideres`, `categoria`, `autorNombre`) y tabla pivote `materiales_biblioteca_ministerio` sin duplicar archivos; RBAC estricto en `apps/api` vía `PermisosMinisterioService.resolverAlcanceUsuario`, auditoría y UI editorial de estantes horizontales / vista lista.
- [x] **Defensa S2S de teléfonos en `integracion-saac`:** Comparación canónica vía `formatWhatsAppUrl` y rechazo de sobrescrituras vacías o equivalentes incluso con `allowOverwrite: true`.

---

## Fase 14 (Fase 9 Ecosistema Unificado v2.0.0) — UX Optimista, Tarifas, Reportes PDF/Excel, Biblioteca Unificada y Visor PDF iOS ✅

- [x] **SAAC — Cola Optimista (`optimistic-queue.ts`):** Actualización sincrónica de caché en Transporte (asignación/remoción respetando `viajaIda`/`viajaVuelta` y pase de lista integrado offline) y en Cronograma (hitos con debounce `300ms`).
- [x] **SAAC — Póster de Cronograma ampliado:** Catálogo de 24 íconos Lucide, etiquetas editables por día y toggle `Ocultar etiquetas`, con normalización retrocompatible del JSON (`ocultarEtiquetas`, `hitos`).
- [x] **SAAC — Exportadores Profesionales PDF y Excel (`lib/exporters/`):** `jspdf-autotable` + captura 2x PNG de gráficos SVG y `exceljs` real `.xlsx` (cabecera `#1B4D3E`, `autoFilter`, congelado de fila y multi-hoja) en los 7 reportes.
- [x] **SAAC — Catálogo de Tarifas Diferenciadas:** Tabla `camp_tarifas_diferenciadas`, motivo obligatorio (`>= 5` caracteres) para tarifa manual, precedencia exacta `MANUAL > CATALOGO > BASE` (`MontoMonetario`) y asignación individual/masiva en `Configuración → Tarifas`, `Finanzas` y `Ficha de Campamentista`.
- [x] **SAAC — Combobox de Responsable en Vehículos:** FK opcional `responsable_inscripcion_id` en `camp_vehiculos` con autocompletado de nombre/teléfono o modo manual externo.
- [x] **SAMI — Bóveda RN-06 discreta en mobile:** Banner ilustrado oculto en `< md`; chip `Cifrado RN-06` interactivo con `BottomSheet` (mobile) y popover (desktop).
- [x] **SAMI — Biblioteca Unificada, Sync y Visor PDF iOS:** Fix de scroll vertical sobre estantes (`data-horizontal-scroll="true"`, `[touch-action:pan-x_pan-y]` y lock direccional en `SwipeableTabPager`), fix transaccional de sincronización `POST/GET/PATCH /materiales` con tabla pivote `materiales_biblioteca_ministerio`, edición completa con reemplazo de archivo, componente compartido `BibliotecaExplorerView` + `MaterialFormModal` en 3 pestañas, botón `← Volver a todas las series` y `DocumentPreviewModal` con `pdfjs-dist` dinámico en `<canvas>`.

---

## Fase 15 (Fase 10 Ecosistema Unificado) — Series N:M, Monitor Storage Super-Admin, Transporte con Conflictos y PDFs Editoriales ✅

- [x] **SAMI — CRUD de Colecciones y Series (N:M):** Tabla pivote `materiales_series` con backfill SQL idempotente (`20261228120000_fase10_series_nm`), `series_material.ministerio_id` opcional, endpoints `GET/POST/PATCH/DELETE /api/v1/materiales/series` sin borrar materiales ni archivos al eliminar una serie, modal `GestionSeriesModal` y selector multi-serie con `+ Crear serie` inline en `MaterialFormModal`.
- [x] **SAMI — Monitor de Espacio de Archivos (Super-Admin):** Pestaña `Almacenamiento` en `/admin/auditoria` protegida por `SuperAdminGuard` + `@SoloSuperAdmin()`. Métricas de Supabase Storage (`SUPABASE_STORAGE_LIMIT_MB`, `SUPABASE_STORAGE_BUCKETS`) con fallback local, caché TTL 60s (`?refresh=true`) y eliminación segura solo de archivos huérfanos con motivo obligatorio (`>= 5` chars) y evento auditable `STORAGE_ARCHIVO_HUERFANO_ELIMINADO`.
- [x] **SAAC — Transporte: Auto-asignación, Conflictos 409, Multiselección y Vista Compacta:** Auto-asignación transaccional del `responsableInscripcionId` como pasajero del vehículo con `avisosAutoAsignacion`; validación estricta `409 CONFLICTO_TRAMO_VEHICULO` por tramo (`IDA` / `VUELTA`) y traslado confirmado vía `POST .../vehiculos/:vehiculoId/pasajeros/lote`; botones coherentes por tramo, badges de conflicto ámbar, filtros combinables (estado, rol, sexo, edad, equipo) y barra flotante de selección múltiple; densidad `Compacta | Expandida` persistida en `localStorage`, `Expandir todo / Colapsar todo` y paginación `6 / 9 / 12` en `Resumen / Vehículos`.
- [x] **SAAC — Gráficos 3x DPR y PDFs Editoriales Diferenciados:** `pdf-chart-renderer.ts` en `<canvas>` offscreen `3x` DPR (donas 1:1 sin bordes negros, anillo continuo `2π` para 100%, barras horizontales limpias); estrategias editoriales diferenciadas con `showFoot: "lastPage"` para `Estadísticas`, `Seguro` (firma/DNI/sello), `Médico` (carmesí `#9B2C2C`), `Cocina` (ámbar/oliva + barras), `Financiero` (ejecutivo + dona ingresos), `Habitaciones` y `Grupos` (grilla editorial 2 columnas con barra de color real, referentes y lista numerada) + exportación Excel `.xlsx` de Grupos.

---

## Fase 16 (Fase 11 Ecosistema Unificado `v2.3.0`) — Células Curadas, Favoritos, Ajustes iOS y Swipe 1:1 en SAAC ✅

- [x] **Versión unificada (`@sami/contracts`):** `ECOSISTEMA_VERSION = "2.3.0"`, `ECOSISTEMA_CODENAME = "Ecosistema Unificado"` y `ECOSISTEMA_BASE_VERSION = "2.0.0"` compartidos entre `apps/api` (Swagger + `/health`), `apps/web` y `apps/saac`.
- [x] **SAMI — Células y Biblioteca Curada por Célula:** Edición de color (`colorHex`/`colorAcento`) en `PATCH /api/v1/celulas/:id`, tarjetas mobile compactas para Células y Encuentros, filtros combinables + multi-selección al sumar integrantes, y endpoints `GET/POST/DELETE /api/v1/celulas/:id/materiales` estrictamente acotados a materiales curados en `materiales_celula` (sin borrar el `Material` original al desvincular).
- [x] **SAMI — Favoritos / "En lectura" y Widget #16:** Modelo `MaterialUsuarioEstadoRecord` (`materiales_usuario_estado`), `PUT /api/v1/materiales/:id/estado-lectura`, `GET /api/v1/materiales/mis-guardados` (respetando RBAC `soloLideres`), hidratación en batch sin N+1, acciones optimistas en `BibliotecaExplorerView` y nuevo widget de Inicio **`MIS_LECTURAS_FAVORITOS` (`Mis Lecturas y Favoritos`)**.
- [x] **SAAC — Fixes Mobile iOS y Flujos Críticos:**
  - Cronograma mobile compactado con `BottomSheet` de exportación (`JPEG` / `PDF`) y popover desktop `right-0`.
  - `RegistrarMovimientoModal` sin overflow horizontal en `<input type="date">` de iOS Safari, 3 tabs sin truncar (`Cobro`, `Ventas`, `Beca` / `Beca Ofrenda`) y pie sticky con `safe-area-inset-bottom`.
  - `Asignación masiva de plan` con cabecera mobile de 2 líneas, `FilterBottomSheet` de filtros y barra sticky fija sobre `BottomTabBar`.
  - `TicketPreviewModal` in-app y descarga/compartir seguro (`navigator.share` / `<a download>` con `revokeObjectURL` diferido) que evita la recarga y retorno a Inicio en iOS PWA, más filtros `Desde`/`Hasta` etiquetados en `FilterBottomSheet`.
  - Botón explícito **`Llamar tutor`** (y estado deshabilitado `Sin tel. tutor`) en Cocina.
  - Selector horizontal de vehículos por chips (`data-horizontal-scroll="true"`) + `BottomSheet` buscable en Transporte.
- [x] **Transversal — Ajustes estilo iOS, Acceso directo a `Mi Cuenta` y `SwipeableTabPager`:** Primitivas `IosGroupedList`, `IosSettingsRow` e `IosSettingsSubView` en `apps/web` y `apps/saac`; salto directo a `Mi Cuenta` al tocar el perfil en `UnifiedSideMenu` (preservando aislamiento `SOLO_CAMPAMENTO`); arbitraje táctil `shouldIgnoreHorizontalSwipe` y propagación de `SwipeableTabPager` en Transporte, Reportes, Config. Campamento, Grupos y Equipo.

---

## Fase 17 (Fase 12 SAMI Web) — Optimización Laptops `1280×720` y Edge Glow Mobile ✅

- [x] **Sidebar desktop/laptop colapsable y agrupada (`useSidebarState`):** Toggle `PanelLeftClose` / `PanelLeftOpen` (`w-60` ↔ `w-[68px]`), auto-colapso inteligente en `1024px–1366px` sin preferencia manual, persistencia en `localStorage` (`sami:sidebar:collapsed` y `sami:sidebar:groups`), 4 categorías desplegables (`Principal`, `Comunidad`, `Recursos`, `Sistema`) respetando RBAC/RN-06 y auto-expansión de categoría activa, tooltips flotantes, badge compacto `ACTIVO`/`DEMO` junto a `SAMI`, eliminación de la tarjeta pesada de estado, acceso `Abrir SAAC` compactado y `.sidebar-scroll` discreta.
- [x] **Contención horizontal en `1280px` (`ProtectedShell`, `/personas` y `/familias`):** `min-w-0 overflow-x-clip` en `<main>` y wrappers, topbar desktop sin compresión, tabla de `/personas` sin `min-w-[820px]` con columna `Primera Visita` en `2xl:table-cell`, `Ver ficha` compacto siempre visible y FAB `+ Persona` oculto en `md:hidden`; tarjetas de `/familias` simétricas en 2 filas uniformes (`lg:grid-cols-2`).
- [x] **Glow Mobile en Splash (`SamiMobileEdgeGlow` → Bottom Ambient Glow + `SaacMobileEdgeGlow`):** en SAMI (`apps/web`) evolucionó a un **Bottom Ambient Glow** minimalista (`fixed inset-x-0 bottom-0 h-[32vh]`, petróleo/turquesa/azul profundo, `blur(40px)`) que evita cortes bajo la barra de estado de iOS Safari y deja la parte superior sólida; en SAAC (`apps/saac`) se implementó **Edge Glow perimetral full-bleed** vía `createPortal(..., document.body)` adaptado a los 6 temas.

---

## Fase 18 (Fase 5B — Cierre Post-Cutover `v2.5.0`) ✅

- [x] **Retiro seguro del puente S2S legacy (`integracion-saac`):** verificados 0 consumidores en `apps/`, `packages/` y `render.yaml`; eliminados los 6 archivos del módulo y test `integracion-saac`, limpiado `AppModule`, `apps/api/.env.example`, `README.md` y comentario de `SsoTicketService`. SSO interno (`/auth/sso-ticket` + `/auth/sso-exchange`) y `CampamentosModule` preservados intactos.
- [x] **Suite de tests y alineación Playwright E2E:** completado `listarPlanesCuotas`/`listarTarifasDiferenciadas` en `campamentos-fase3.spec.ts`; habilitado acceso al historial operativo para el `LIDER_MINISTERIO` autor del seguimiento en `GET /api/v1/personas/:id` (sin relajar RN-06 ni exponer datos a `SERVIDOR`/`ADMIN_SISTEMA`); alineados selectores desktop/mobile en `apps/web/e2e/` (sidebar colapsable, `FilterBottomSheet` de auditoría, `tablist` mobile en Agenda/Auditoría y smoke test de `/biblioteca`).
- [x] **Higiene del repositorio:** reforzado `.gitignore` (`*.dump`, `backup_datos_sami.sql`, `backup_*.sql`, `apps/api/prisma/scripts/reports/`, `.env*` preservando `.env.example`) y des-trackeado `backup_datos_sami.sql` del índice Git sin borrar el archivo local.
- [x] **Sincronización de Documentación Maestra:** actualizados `02-Arquitectura-y-Stack.md`, `02-der-modelo-datos.md`, `03-Backlog-y-Features.md`, `04-reglas-de-seguridad.md`, `08-guia-despliegue-produccion.md` y `README.md`.

---

## Fase 19 (`v2.6.0` — Pasada A: Mapa Interactivo del Predio y Clonar Estructura) ✅

- [x] **Schema y Migración Aditiva (`20261229183000_pasada_a_mapa_predio_y_clonado`):** enum `TipoPinMapaPredio`, tabla `camp_mapa_pines` con `UNIQUE (campamento_id, grupo_id)`, y columnas `mapa_predio_url`, `mapa_predio_path`, `mapa_predio_actualizado_en` y `clonado_desde_campamento_id` en `camp_campamentos`.
- [x] **Dominio Puro, Contratos y Casos de Uso:** `mapa-predio.rules.ts` (coordenadas `0..100`, unicidad de habitación, desplazamiento UTC de actividades y plan de remapeo de pines), `MapaPredioCampamentoUseCases` y `ClonarEstructuraCampamentoUseCase` (Prototype/Builder atómico).
- [x] **Storage, API REST y Seguridad:** `CampamentoMapaStorageAdapter` (Supabase Storage + fallback local en dev, copia física independiente), validación de **magic bytes** PNG/JPG/WebP <= 8 MB (rechazo explícito de SVG/HTML), limpieza automática de pines al eliminar una habitación y RBAC estricto (`ADMIN_CAMPAMENTO`/`LOGISTICA` para editar mapa, `ADMIN_CAMPAMENTO` para clonar).
- [x] **SAAC (`apps/saac`):** pestaña `Mapa del Predio` en `GroupsRoomsPage` (`SwipeableTabPager`, `data-horizontal-scroll`, zoom/pan, filtros, Bottom Sheet mobile / panel lateral desktop con `RoomBedsIllustration`, modo edición táctil *"Mover pin"* y caché offline Dexie v3 + `sw.js` `saac-mapa-images-v1`), y sección opcional **"Partir de un campamento anterior"** en `CreateCampamentoSheet`.

---

## Fase 20 (Fase 13 Ecosistema Unificado) — Mapa Independiente `/mapa`, Constructor SVG 2D y Caché SWR en SAMI ✅

- [x] **SAAC — Sección `/mapa` independiente y widget Dashboard:** `MapaPredioPage` como módulo de primer nivel (sidebar desktop + `UnifiedSideMenu` mobile + widget compacto en `DashboardPage`); eliminada la pestaña `MAPA` de `GroupsRoomsPage` manteniendo el enlace contextual `"Ver en el mapa →"` dentro de `Habitaciones`.
- [x] **SAAC — Pines Personalizados y Estado Optimista (`mapa-optimistic.ts`):** `TipoPinMapaPredio` ampliado (`SUM`, `PILETA`, `CANCHA`, `PERSONALIZADO`), columnas `icono_personalizado` (whitelist 33 íconos Lucide) y `color_hex` (`#RRGGBB`), alta/edición/borrado optimista en `0 ms`, debounce `350 ms` en arrastre/lienzo con rollback automático + toast, e indicador `"Guardando..."` / `"Guardado"`.
- [x] **SAAC — Constructor Visual 2D SVG puro (`svg-elements/`):** cambio no destructivo `Imagen subida` ↔ `Diseñar mapa (Lienzo)` con 19 elementos arquitectónicos/deportivos/naturales/accesos, Pointer Events (touch iPhone + desktop), rotación (`+90°` y slider), grilla/snap, duplicado, z-index, zoom/pan, `PATCH /api/v1/campamentos/:campamentoId/mapa/lienzo` y clonado completo de lienzo y pines custom con 0 inscriptos/pagos/movimientos.
- [x] **SAMI Web — Caché SWR (`@tanstack/react-query`) y Biblioteca Optimista:** `SamiQueryProvider` (`staleTime: 3m`, `gcTime: 15m`, `refetchOnWindowFocus: true`), prefetch en hover/focus del sidebar desktop, `clearSamiQueryClient` en logout/`401`/cambio de usuario o iglesia, exclusión estricta de **RN-06**, y toggle optimista (`0 ms`) de `Favorito` / `En lectura` sincronizado entre `BibliotecaExplorerView` y `MisLecturasFavoritosWidget`.

---

## Fase 21 (Fase 14 Ecosistema Unificado `v2.8.0`) — Mobile Escalable en Células/Agenda, Presencia Super-Admin y Fullscreen 2D en SAAC ✅

- [x] **SAMI — `Células → Biblioteca` escalable (40+ células):** `CelulaBibliotecaSelector` searchable (Bottom Sheet mobile / Combobox desktop), cabecera mobile compacta en 2 filas (`+ Agregar` → Bottom Sheet catálogo/propio, buscador + `Filtros` con badge numérico) y Bottom Sheet de filtros (`Estantes | Lista`, `Solo Favoritos / En lectura`, `Categoría`).
- [x] **SAMI — `Agenda → Reuniones de Equipo, Excepciones y Actas` compacta en mobile:** cards clickeables de 3 líneas en `< sm` (`DeskCalendarTaco` + título + estado, metadata en 1 línea truncada con `·`, pie con contador de notas y `Abrir notas →`), preservando el layout horizontal en `>= sm`.
- [x] **SAMI + SAAC — Presencia en Tiempo Real (Super-Admin):** columna aditiva `usuarios.last_seen_at`, `PresenciaRegistryService` (memoria O(1), umbral 90s, throttle BD 180s), `POST /api/v1/auth/heartbeat` (`.strict()`, sin rutas RN-06), `GET /api/v1/admin/presencia/activos` (`SuperAdminGuard`), enriquecimiento en `GET /api/v1/iglesias/invitaciones` solo para Super-Admin, heartbeat silencioso 45s en `apps/web` y `apps/saac`, `UsuariosEnLineaCard` en Inicio/Auditoría e indicadores `En línea` / `"Activo hace ..."` en `/usuarios`.
- [x] **SAAC — Mapa del Predio: Selección Persistente, Etiquetas y Fullscreen Mobile:** fix `didInteractRef` + `stopPropagation()` + `canvasBgRef` + `Escape`, etiquetas `overflow-visible` con auto-flip superior (`computeElementLabelPlacement`), fix de padding en `Catálogo de elementos` desktop y **Modo Pantalla Completa** vía `createPortal(..., document.body)` (`fixed inset-0 z-[80]`, barra flotante `← Salir | Lectura/Elementos/Pines | +`, pinch-to-zoom/pan y Bottom Sheet colapsable).

---

## Fase 22 (Fase 15 Ecosistema Unificado `v2.9.0`) — Turnos de Servidores y Alertas por Ausencias Consecutivas ✅

- [x] **Bloque A — Turnos Livianos de Servidores sobre Agenda (`SAMI`):**
  - Estrategia pura `DetectorConflictoTurnoStrategy` (solapamiento horario y exclusión silenciosa de `eliminado`/`enDisciplina` con mensaje neutro).
  - Tabla `asignaciones_turno_reunion` (`20261231160000_fase15_turnos_y_alertas_ausencias`), `TurnosReunionService` y `TurnosAgendaController` (anti-IDOR `403`, `409 CONFLICTO_HORARIO_TURNO`, copia desde reunión anterior, push en asignación y rechazo).
  - Enriquecimiento automático del feed `.ics` (`AgendaPublicaIcsController`) con prefijo `[Turno · <Rol>]` sin duplicar `VEVENT`.
  - UI: pestaña `Turnos` (`TurnosReunionPanel.tsx`) en `AgendaWorkspace.tsx` y widget #17 **`MIS_PROXIMOS_TURNOS`** (`MisProximosTurnosWidget.tsx`) con confirmación/rechazo optimista (`0 ms`).
- [x] **Bloque B — Alertas por Ausencias Consecutivas Configurables (`SAMI`):**
  - Estrategia pura `DetectorAusenciasConsecutivasStrategy` (herencia `umbralEntidad ?? umbralIglesia` `2..10`, solo Células y Clases — nunca cultos generales, omisión de encuentros sin asistencia tomada y anti-fatiga por `ultimoEncuentroEvaluadoId`).
  - Tabla `alertas_ausencia_gestion` y columna `umbral_ausencias_consecutivas` en `iglesias` (`@default(3)`), `celulas` y `subgrupos_ministerio` (override nullable).
  - `AlertasAusenciasService`, `AlertasAusenciasController` y `GET/PATCH /api/v1/iglesias/configuracion/ausencias` (`ADMIN_PASTOR`), con creación atómica de `SeguimientoOperativo` RN-04 al registrar contacto.
  - UI: widget #18 **`ALERTAS_AUSENCIAS`** (`AlertasAusenciasWidget.tsx`), banners contextuales (`AlertasAusenciasBanner.tsx`) en Células y Subgrupos, control `- N +` en `/configuracion` (`ConfiguracionAusenciasCard.tsx`) y selector override en modales de crear/editar Célula y Clase.
- [x] **Bloque C — Versión Unificada `v2.9.0` y Documentación Maestra:**
  - `ECOSISTEMA_VERSION = "2.9.0"` en `@sami/contracts` y `package.json` de `contracts`, `api`, `web` y `saac`.
  - Eliminación del texto hardcodeado `SAMI v2.0.0` en `CamperProfilePage.tsx` reemplazándolo por `APP_VERSION`.
  - Sincronización integral de los 5 documentos maestros (`01-Vision-y-Roles.md`, `02-Arquitectura-y-Stack.md`, `02-der-modelo-datos.md`, `03-Backlog-y-Features.md`, `04-reglas-de-seguridad.md`).

---

## Fase 23 (Fase 16 Ecosistema Unificado `v2.10.0`) — Plantillas de Turnos, Lazy Materialization, Delegación y Tarjetas Editoriales ✅

- [x] **Bloque 1 — Schema, Dominio y API:** `PermisoGestionTurnoPolicy` + `validarCupoTareaTurno`, migración aditiva `20261231200000_fase16_plantillas_turnos_y_delegacion`, `PlantillasTurnosService`/`PlantillasTurnosController`, *Lazy Materialization* (`soloTurnos: true`) con unicidad `(cronograma_origen_id, fecha_ocurrencia_original)`, copia filtrada por `grupoTareasId` y delegación puntual `PATCH /ministerios/:id/integrantes/:personaId/permiso-turnos`. Sin seed precargado.
- [x] **Bloque 2 — Web (Pantalla Dedicada, Plantillas y UI Optimista):** `/agenda/reuniones/[id]`, `/agenda/ocurrencia/[cronogramaId]/[fecha]`, `/agenda/plantillas-turnos`, mutaciones optimistas `0 ms` con `@tanstack/react-query` y toggle `puedeGestionarTurnos` en `/ministerios/[id]`.
- [x] **Bloque 3 — Rediseño Editorial de Tarjetas de Ministerios:** eliminada la barra superior de color en `/ministerios`, grilla `md:grid-cols-2 xl:grid-cols-3`, monogramas suaves tintados o logo enmarcado, y pie simétrico sin repetir ceros.

---

## Fase 24 (Fase 16B Ecosistema Unificado `v2.10.1`) — Tareas por Rutina Fija y Cola Optimista FIFO (`0 ms`) ✅

- [x] **Bloque 1 — Dominio, Schema y API (`cronograma_grupo_tareas_config`):** helper puro `resolverTareasEfectivasParaRutina`, migración aditiva esparcida `20261231220000_fase16b_config_tareas_por_rutina`, `PUT /api/v1/agenda/cronogramas/:cronogramaId/grupos-turnos/:grupoId/tareas-config` (RBAC `ADMIN_PASTOR`/líder dueño + anti-IDOR), preservación de turnos históricos (`fueraDeRutinaActual: true`, `cupoMaximo: 0`), validación de habilitación/cupo efectivo en `crearTurno` y filtrado/cupo en `copiarTurnosDeAnterior`.
- [x] **Bloque 2 — Web (`OptimisticMutationQueue` y Flujo Rápido):** cola FIFO serializada (`samiOptimisticQueue`, `useOptimisticQueueStatus`) con reconciliación `tmpId -> realId`, *Lazy Materialization* ordenada de `reunionAgendaId`, indicador discreto `Guardando...`/`Sincronizado` + toast flotante sin saltos de layout, `BottomSheet` de personalización por rutina en `/agenda/plantillas-turnos`, carga rápida con `Enter`, asignación rápida multi-cupo y prefetch suave de ocurrencias adyacentes en `DetalleReunionTurnosView`.

---

## Fase 25 (Fase 17 Ecosistema Unificado `v2.11.0`) — Floating Toolbar en SAAC, Unificación Turnos en Ministerio y Acordeones ✅

- [x] **Bloque A — SAAC (`/mapa`):** blindaje definitivo de selección persistente (`pointerStartRef`, `didDragRef`, `didPanRef`, `suppressCanvasClickUntilRef` de `250ms`, `data-map-interactive="true"`, `stopPropagation` en mouse/pointer/click y `reconcileSelectedElementId` para `tmpId`), nueva **`MapaElementFloatingToolbar`** compacta estilo Figma/Excalidraw en desktop/fullscreen (etiqueta inline, capas, duplicar, eliminar, `Listo`, `-90°/-45°/slider/+45°/+90°`, reset `0°` y escala `%`) y Bottom Sheet colapsable preservado en mobile (`< md`).
- [x] **Bloque B.1 — SAMI (`GET /api/v1/ministerios/:id/turnos-resumen` y Portal):** proyección unificada en una respuesta (overrides de rutina, reuniones propias, exclusión silenciosa `enDisciplina`/`eliminado` y `cargaPorPersona` incluyendo integrantes con `0` turnos). Pestaña web `Tareas` retirada (tablas legacy intactas para `apps/mobile` e historial; redirección `?tab=tareas` → `?tab=agenda&subtab=turnos`) y nueva subpestaña **`Agenda → Turnos y Tareas`** con vistas `Por Fecha / Evento` (acordeón + asignación optimista `0 ms`) y `Carga por Persona`.
- [x] **Bloque B.2 — SAMI (`/agenda/plantillas-turnos`):** acordeones colapsables en grupos de tareas (buscador si `> 4`, formulario `+ Nuevo grupo` plegable, apertura automática al crear) y en rutinas fijas (`X grupos suscriptos · Y puestos activos`), con controles globales `Expandir todos / Colapsar todos` y `Expandir rutinas / Colapsar rutinas`.

---

## Fase 26 (Fase 17 Ecosistema Unificado `v2.12.0`) — Cancionero Congregacional, Importador Dual y Setlists por Reunión ✅

- [x] **Dominio puro y utilidades compartidas (`@sami/domain` + `@sami/contracts`):** `HolyricsJsonImportStrategy`, `SamiUnificadoJsonImportStrategy` (`sami-cancionero-v1`) y `TranspositorAcordesService` dual (ChordPro + acordes sobre línea con compensación horizontal e inmunidad para palabras en español como `A`, `E`, `De`), más `extraerSoloLetra`.
- [x] **Base de datos y Backend (`apps/api`):** migración aditiva `20261231230000_fase17_cancionero_y_setlists` (`canciones`, `reunion_canciones`), búsqueda difusa `unaccent` + `pg_trgm` parametrizada (`$queryRaw` + `Prisma.sql`, cero `$queryRawUnsafe`), `POST /api/v1/canciones/importar-lote` no destructivo (`OMITIR` | `COMPLETAR_VACIOS` | `ACTUALIZAR_LETRA` preservando acordes y tonalidad), auditoría en `AuditoriaSistema` y endpoints de setlist con *Lazy Materialization*.
- [x] **Frontend (`apps/web`):** `/biblioteca` con tabs **`Materiales` | `Cancionero`** (`?tab=cancionero` + `SwipeableTabPager`), explorador buscable, asistente de importación dual en 3 pasos por lotes de `50`, lector de atril con modo `Solo letra` / `Músicos`, transpositor `0 ms`, tamaño `A-/A+` en `localStorage`, editor completo y 4ta pestaña **`Canciones`** optimista (`0 ms`, `samiOptimisticQueue`) en `DetalleReunionTurnosView` con **`Compartir setlist por WhatsApp`**.
- [x] **Versión unificada `v2.12.0`:** actualizada en `ECOSISTEMA_VERSION`, `contracts`, `api`, `web` y `saac`.

---

## Fase 27 (Fase 18 Ecosistema Unificado `v2.13.0`) — Transpositor Fino, Exportación PDF/ZIP, 4 Temas y Portadas Rotativas ✅

- [x] **Bloque 1 — Fix Transpositor + Exportador PDF y ZIP en streaming:** fix en `TranspositorAcordesService` (etiquetas musicales, `%`, `T: 136`, `BPM`, `6/8` y delimitadores pegados `G/B-`, `-C`, `|C/F|`, `(A/C#)`); `CancioneroPdfBuilder` + `ZipStreamWriter` PKZIP UTF-8 secuencial para setlist `UNIDO` (`application/pdf`), setlist `SEPARADOS_ZIP` (`01 - Titulo (Tono).pdf`), PDF individual por fila y desde lector de atril, y cancionero completo/filtrado con portada + índice alfabético. Modal `ExportarCancioneroPdfModal` con tarjetas claras **"Todo junto (1 PDF)"** vs **"Por separado (Varios PDF en .zip)"** y selector visual de logo.
- [x] **Bloque 2 — 4 Nuevos Temas de Marca + 4 Logos:** `cumbre-alba`, `gloria-nocturna`, `aurora-rio` y `atardecer-rio` (claro y oscuro, WCAG AA/AAA, `View Transitions API`, `theme-color` anti-FOUC y `SamiMobileEdgeGlow` temado) enlazados a `rio-cumbre-alba.jpg`, `rio-gloria-nocturna.jpeg`, `rio-aurora.jpg` y `rio-atardecer.jpg` con toggle **"Aplicar también el logo del tema"** en `/configuracion`.
- [x] **Bloque 3 — Portadas Horizontales Rotativas (Widget #19 `PORTADA_IGLESIA`):** script `sync-portadas-manifest.mjs` en `predev`/`prebuild` y `PortadaIglesiaWidget` panorámico en `/dashboard` (rotación 30s, pausa, swipe táctil, precarga solo de la siguiente imagen y configurable desde `Personalizar Inicio`).
- [x] **Versión unificada `v2.13.0`:** actualizada en `ECOSISTEMA_VERSION`, `contracts`, `api`, `web` y `saac`.

---

## Refinamiento `v2.13.1` — Exportador PDF Editorial (0 Páginas Fantasma, UTF-8, Auto-Fit y Tipografías) ✅

- [x] **Paginación exacta y sanitización (`apps/api`):** estampado de pie de página en pasada única con `margins.bottom = 0` temporal + `{ lineBreak: false }` (un setlist de 3 canciones cortas genera exactamente 4 páginas; cada PDF en `.zip` genera 1 página), sanitización `│┃ⅼ¦ → |` sin `%`, eliminación de líneas vacías finales y filtrado de duplicados en `Notas técnicas`.
- [x] **Portada editorial y tabla tipográfica:** reemplazo de tarjetitas apiladas en `Orden del día` por tabla `# | CANCIÓN | TONO | PÁG.` con líneas finas `0.5pt` y números de página reales (`p. 2`, `p. 3`...); mismo criterio editorial en el índice alfabético del cancionero completo.
- [x] **Fuentes UTF-8 locales, Auto-Fit y UI (`apps/api` + `apps/web`):** 12 fuentes `.ttf` estáticas en `apps/api/assets/fonts/` (presets `moderna`, `editorial`, `clasica`, `compacta`, invariante monoespaciada en modo `ACORDES`), tamaños `COMPACTO | NORMAL | GRANDE`, auto-fit horizontal/vertical (`ajustarUnaPagina`), validación Zod estricta y persistencia de preferencias en `localStorage` reutilizada por las descargas rápidas de fila y lector.

---

## Refinamiento `v2.13.2` — Compactación y Pulido UX/UI Mobile (Inicio, Detalle de Reunión, Setlist, Turnos e iOS Date/Time) ✅

- [x] **Inicio (`/dashboard` + `Personalizar Inicio`) — Widget `USUARIOS_EN_LINEA`:** nuevo ID en `WidgetDashboardIdSchema` (`packages/contracts`), módulo puro testeado `dashboard-config.ts` (inserta al inicio para Super-Admin con config legacy sin alterar orden/visibilidad previos y excluye totalmente para no Super-Admin). Eliminado render hardcodeado fuera del grid (si se oculta no ejecuta `GET /api/v1/admin/presencia/activos`). Barra compacta de 1 línea clicable hacia `/usuarios` con punto esmeralda, contador `tabular-nums`, stack solapado de iniciales (`3` mobile / `4` desktop + `+N`) y chevron.
- [x] **Agenda → Detalle de Reunión (`DetalleReunionTurnosView.tsx`):** barra superior de 1 fila (`← Agenda` + `<` / `>`) y cabecera compacta de 2 líneas (`taco de fecha` reducido, título clamp, línea condensada `hora · lugar · cobertura` y menú `⋯` con `Plantillas de turnos` y acciones secundarias).
- [x] **Agenda → Canciones (`SetlistReunionTab.tsx`):** cabecera en 1 fila (`Setlist (N)` + `Compartir` con `BottomSheet`: `Exportar PDF`, `Copiar texto`, `Enviar por WhatsApp` + `+ Agregar`). Filas compactas de 1–2 líneas con pastilla de tono en 1 toque (selector optimista `0 ms` en `BottomSheet`) y menú `⋯` (`Ver acordes / letra`, `Descargar PDF individual`, `YouTube`, `Editar nota`, `Subir/Bajar`, `Quitar`).
- [x] **Agenda → Turnos y Equipos (`DetalleReunionTurnosView.tsx`):** barra superior compacta (`Expandir / Colapsar todos` + `+ Grupo` + `⋯`), acordeones colapsables por grupo ministerial (colapsados en mobile `< 1024px` con `>= 2` grupos dejando abierto el 1º pendiente; expandidos en desktop `>= 1024px`), badge numérico de cobertura, menú `⋯` por grupo (`Copiar anterior`, `Tarea puntual`) y filas compactas de 1 línea preservando `OptimisticMutationQueue` y diálogo `409`.
- [x] **Agenda → Horario y Excepción + Recesos (`iOS Safari`):** clases defensivas `min-w-0 max-w-full appearance-none box-border text-[16px] leading-tight [&::-webkit-date-and-time-value]:text-left` en `<input type="date">` / `<input type="time">`, safe-area inferior en `BottomSheet` y layout etiquetado en 2 columnas (`Inicio` / `Fin`).
- [x] **Versión unificada `v2.13.2`:** actualizada en `ECOSISTEMA_VERSION`, `contracts`, `api`, `web` y `saac`.

---

## Fase 28 (Fase 19 Ecosistema Unificado `v2.14.0`) — Centro de Notificaciones Híbrido, Topbar Fija y Promoción Única de Portada ✅

- [x] **Dominio puro y contratos (`packages/domain` + `packages/contracts`):** `PriorizadorPendientesUsuarioPolicy`, `esRutaInternaSegura`, esquemas Zod en `notificaciones-usuario.schemas.ts`, campo `portadaPromovidaV214` en `ConfiguracionDashboardSchema` y versión unificada `2.14.0`.
- [x] **Persistencia aditiva y backfill SQL (`apps/api/prisma`):** enum `TipoNotificacionUsuarioDb`, tabla `notificaciones_usuario` con índices compuestos y backfill SQL idempotente que ubica `PORTADA_IGLESIA` primero (visible) por única vez estampando `portadaPromovidaV214: true`.
- [x] **API híbrida y Patrón Strategy (`apps/api`):** `GET /api/v1/notificaciones/bandeja` (3 estrategias: `TurnosUsuarioPendientesStrategy`, `AsistenciaCelulaLiderStrategy`, `ReunionesProximasStrategy`), `PATCH /:id/leer`, `POST /leer-todas`, `DELETE /:id` (soft archive anti-IDOR) y `POST /enviar` exclusivo `ADMIN_PASTOR` con auditoría y Web/Expo Push tolerante a fallos. Ganchos automáticos en `TurnosReunionService` y `AgendaService`.
- [x] **Topbar fija y paneles optimistas (`apps/web`):** dos botones fijos junto al buscador (`Pendientes` + `Campanita`) en Desktop y Mobile (`390px`, retirando el acceso redundante a Personas en mobile), Popover/BottomSheet con respuesta de turnos `0 ms`, tarjeta ámbar de asistencia de célula, `EnviarAvisoPastoralModal` para `ADMIN_PASTOR`, alineación de `MIS_TAREAS` con pendientes unificados y versión `v2.14.0` preservada en `/configuracion` y `UnifiedSideMenu`.

---

## Fase 29 (Fase 20 Ecosistema Unificado `v2.15.0`) — Canciones Mobile, Laptops, Lomos de Biblioteca y Plan de Lectura Anual Personal ✅

- [x] **Bloque 1 — Agenda → Canciones Mobile (`SwipeableTabPager.tsx` + `CancionLectorModal.tsx`):** axis-lock y liberación de scroll vertical sin slides trabados; lector de acordes en portal `document.body` con `data-no-swipe="true"`, botón `← Volver`, barra colapsable de `Sonido:`, rango tipográfico `11px–20px` (default `13px`) y scroll horizontal aislado sin recortes.
- [x] **Bloque 2 — Login y Portada en Laptops (`1280×720`–`1366×768`):** compactación por `max-height` en `LoginView.tsx`, `BrandLogo.tsx` y `PortadaIglesiaWidget.tsx` manteniendo encuadre completo `ambient-blur` + `object-contain`.
- [x] **Bloque 3 — Biblioteca Mobile (`EstanteLomosMobile.tsx`):** lomos verticales `48×152px` (`[writing-mode:vertical-rl] rotate-180`), paleta editorial, puntos de favorito/en lectura, repisa sutil, flechas `<`/`>` condicionales y scroll vertical desbloqueado (`[touch-action:pan-y]`), manteniendo intacto desktop (`>= md`).
- [x] **Bloque 4 — Plan de Lectura Anual Personal (365 días, parciales y Push):** `CalculadoraProgresoLecturaService` en `@sami/domain`, migración `20270102000000_fase20_plan_lectura_anual`, seed exacto de 365 días desde `PLAN PARA LEER.pdf` (`reading-plan-seed.ts`), `/api/v1/plan-lectura/*` (anti-IDOR, `403 SOLO_CAMPAMENTO`), cron horario `PlanLecturaRecordatorioCron` (solo pasajes pendientes), pestaña `Plan de Lectura` en `/biblioteca?tab=plan-lectura` con marcado parcial optimista `0 ms` y widget `PLAN_LECTURA_HOY` en `/dashboard`.
- [x] **Versión unificada `v2.15.0`:** actualizada en `ECOSISTEMA_VERSION`, `contracts`, `api`, `web` y `saac`.

---

## Refinamiento `v2.15.1` — Fix `SwipeableTabPager` en Biblioteca Mobile y 4 Modos de Ajuste de Portada ✅

- [x] **Fix crítico Biblioteca Mobile (`SwipeableTabPager.tsx` + `BibliotecaPortalView.tsx`):** eliminada la colisión `flex-1` + `min-w-0` + `shrink-0` que comprimía las 3 pestañas en columnas angostas. Wrapper externo `w-full max-w-full min-w-0 overflow-hidden`, viewport recortador + track `translate3d` (`1:1` táctil con *axis-lock* y respeto a `[data-horizontal-scroll="true"]`/`[data-no-swipe="true"]`) y slides strictly `w-full min-w-full max-w-full basis-full shrink-0`. En `disableViewportLock` los slides inactivos colapsan a `h-0 overflow-hidden`. Estantes de lomos verticales y flechas `<` / `>` preservados intactos; alineación flush en mobile (`-mx-3.5 -mt-3`).
- [x] **4 Modos de Ajuste para `PortadaIglesiaWidget` (`cover`, `blur`, `solid`, `natural`):** propiedad opcional aditiva `portadaAjuste` en `ConfiguracionDashboardSchema` (`@sami/contracts`, cero migraciones Prisma), preservada por `dashboard.controller.ts` y espejada en `localStorage` (`sami_portada_ajuste`). Render adaptativo con variables de tema `bg-[var(--surface)]`/`border-[var(--border)]` (compatible con modo claro/oscuro y los 4 temas de marca) y selector táctil con vista previa en `Configuración → Personalizar Inicio` (`0 ms` optimista vía React Query).
- [x] **Versión unificada `v2.15.1`:** actualizada en `ECOSISTEMA_VERSION`, `contracts`, `api`, `web` y `saac`.

---

## Fase 30 (`v2.16.0`) — Cancionero 1:1, Editor Dedicado, Plan de Lectura en 1 Fila + Inicio Desacoplado, Acciones Rápidas y Lomos de 2 Líneas ✅

- [x] **Bloque 1 — Canciones (copy, alineación 1:1 y Portal en Exportar setlist):** copy `"Cargando Acordes o Charts"`, preservación de sangría inicial en `sanitizarMultilineaOpcional`, soporte rítmico `^^` en `TranspositorAcordesService`, componente unificado `ChartAcordesRenderer.tsx` (`font-mono whitespace-pre`, sin ligaduras ni `font-bold`, scroll horizontal aislado), y `ExportarCancioneroPdfModal` + `ImportarCancioneroModal` montados vía `createPortal(..., document.body)` con `z-[60]` y footer sticky `safe-area-inset-bottom`.
- [x] **Bloque 2 — Cancionero (título, búsqueda priorizada y pantalla `/biblioteca/cancionero/[id]`):** título `"Cancionero"`, ranking SQL parametrizado `Título > Artista/Autor > Letra` con `coincidenciaEn` y `extractoCoincidencia`, y nueva ruta completa `CancionEditorPageView.tsx` (`/biblioteca/cancionero/[id]` y `/nueva`) con selector lateral, `Ctrl+S`/`Cmd+S`, vista dividida 50/50 en desktop y subpestañas mobile `16px`.
- [x] **Bloque 3 — Plan de Lectura Anual (1 fila + `calendar` vs `from_day_1`):** `grid-cols-3` en una única fila en `PlanLecturaHoyWidget.tsx` y `PlanLecturaTab.tsx`; migración aditiva `20270103000000_fase21_plan_lectura_modo_inicio`; `resolverDiaObjetivoHoy` en dominio puro (soporte futuro `PROGRAMADO` y cruce de año unificado `cicloAnio`), selector `"Configurar inicio"` (`<input type="date">` blindado iOS) y `PlanLecturaRecordatorioCron` individualizado.
- [x] **Bloque 4 — Personalizar Inicio (`Enviar arriba` / `Enviar al fondo`):** helpers puros `moverWidgetAlPrincipio` / `moverWidgetAlFinal` y botones `ArrowUpToLine` / `ArrowDownToLine` (`min-w-[36px] min-h-[36px]`) en `WidgetsInicioGallery.tsx`.
- [x] **Bloque 5 — Biblioteca Mobile (lomos 2 líneas + toggle rápido `Estantes | Lista`):** lomos `56–60px × 178–186px` con `line-clamp-2`, conmutador segmentado visible en mobile persistido en `localStorage` y vista `Lista` compacta con acciones rápidas de Favorito / En lectura.
- [x] **Versión unificada `v2.16.0`:** actualizada en `ECOSISTEMA_VERSION`, `contracts`, `api`, `web` y `saac`.

---

## Fase 31 / Fase 21 (`v2.17.0`) — Editor Full-Width, Setlist → Editar Canción, Fix Lomos iOS, Orden 1:1 en Inicio y Portal de Miembros (`MIEMBRO`) ✅

- [x] **Bloque 1 — Editor de canciones (`/biblioteca/cancionero/[id]`):** eliminada columna lateral `REPERTORIO` y botón duplicado; agregado combobox buscador en cabecera sticky (debounce `200ms`, popover `z-40`, teclado `↑`/`↓`/`Enter`/`Esc`, confirmación si hay cambios sin guardar y preservación de `?returnTo=`); editor 50%/50% a 100% del ancho en desktop.
- [x] **Bloque 2 — Agenda → Canciones (`Editar canción`):** agregada opción **`Editar canción`** (`Pencil`) en el menú `⋯` de `SetlistReunionTab.tsx` (solo si puede editar Cancionero), navegando con `?returnTo=` a la reunión (`?tab=canciones`) y botón contextual `"Volver al setlist"` validado con `esRutaInternaSegura`.
- [x] **Bloque 3 — Fix lomos verticales Biblioteca mobile:** eliminado `line-clamp-2` sobre `writing-mode: vertical-rl` en `EstanteLomosMobile.tsx` usando `writingMode: "vertical-rl"`, `rotate-180`, `max-w-[32px]` y eje vertical puro sin desbordes horizontales.
- [x] **Bloque 4 — Fix ordenamiento real en Inicio (`/dashboard`):** unificado el renderizado en un único `grid grid-cols-1 lg:grid-cols-12 gap-4 items-start` (`resolverWidgetsOrdenadosDashboard`, sin `grid-flow-dense` ni masonry separado), respetando 1:1 el orden de `Personalizar Inicio`.
- [x] **Bloque 5 — Portal de Miembros (`MIEMBRO`) + Gestión Admin (`/configuracion/portal`):** migración Prisma aditiva (`iglesias.info_portal_json`, `anuncios_iglesia`, `contactos_iglesia`), desbloqueo controlado en Auth (`MIEMBRO` activo con `ACTIVO_EN_IGLESIA`), hardening RBAC `ROLES_INTERNOS_SAMI` con `403 Forbidden` en módulos internos y alcance público forzado en Biblioteca/Materiales, layout dedicado `(portal)/portal` (`/portal`, `/portal/agenda`, `/portal/biblioteca` solo lectura, `/portal/info`), panel admin `/configuracion/portal` con vista previa, helper `esUrlExternaSegura` (`https://`) y tests automatizados.
- [x] **Versión unificada `v2.17.0`:** actualizada en `ECOSISTEMA_VERSION`, `contracts`, `api`, `web` y `saac`.

---

## Fase 32 / Fase 22 (`v2.18.0`) — Portal Avanzado, Carrusel de Anuncios Web/Mobile y Solicitudes RN-06 ✅

- [x] **Bloque 1 — Contactos vinculados a Persona en SAMI:** combobox buscador (`SearchableCombobox`) en `Configuración → Portal de Miembros → Contactos`, autocompletado, switch `sincronizarConPersona`, edición de nombre visible, `"Desvincular persona"` y omisión segura RN-06 (`requiereRevision: true` sin exponer `enDisciplina`).
- [x] **Bloque 2 — Agenda del Portal mensual y suscripciones:** `Calendario` mensual por defecto (`Lun`–`Dom`) + `Lista`, filtro `Todas | Mis suscripciones`, hoja `Gestionar suscripciones` optimista (`0 ms`) y `PortalAgendaRecordatorioCron` horario con deduplicación en `logs_notificaciones`.
- [x] **Bloque 3 — Solicitar Acompañamiento Pastoral (RN-06):** modal en `/portal` y `/portal/info` (`AES-256-GCM` en reposo, historial propio), notificación/Push neutra y pestaña **`Solicitudes del Portal`** (`?tab=solicitudes`) en `/consejeria` estrictamente en `useState`, excluida de SWR/SW, `Cache-Control: no-store` y blur `"Ver mensaje"`.
- [x] **Bloque 4 — Horarios habituales sincronizados con Agenda:** `cronogramasPortalIds` en `info_portal_json`, checkboxes con orden en admin y proyección en vivo con badges `EN_RECESO`, `REPROGRAMADA` y `CANCELADA` en `/portal/info`.
- [x] **Bloque 5 — Carrusel de Anuncios con imágenes Web/Mobile y CTA:** `AnuncioImagenStorageAdapter` (magic bytes PNG/JPEG/WebP `<= 5 MB`, rechazo SVG), subida/borrado por variante (`web`/`mobile`), `AnunciosCarruselDestacado.tsx` en `/portal` y `/ministerios/[id]` con swipe y botones `CTA`.
- [x] **Versión unificada `v2.18.0`:** actualizada en `ECOSISTEMA_VERSION`, `contracts`, `api`, `web` y `saac`.

---

## Backlog Futuro / Próximas Iteraciones
- [ ] **Integración con SAFI (Finanzas Congregacionales):** Módulo futuro en pausa dentro del Ecosistema RDV.
- [ ] **Pruebas de Campo con Expo Push en Dispositivo Físico:** Validación completa en iOS/Android real (`ExponentPushToken` y deep-linking).
- [x] **Biblioteca de Materiales de Células y Discipulado *(Cerrado en `v1.7.0`)*:** `SerieMaterial`, `Material` y `MaterialCelulaRecord`.
- [x] **Integración SAMI ↔ SAAC *(Cerrado en `v1.7.0`)*:** Sincronización S2S no destructiva, participaciones, verificación de email y SSO de ticket único preservando aislamiento RN-06.
- [x] **Pruebas E2E Automatizadas en Navegador (Playwright) *(Cerrado en `v1.6.2`)*:** Cobertura automatizada de flujos críticos multi-rol, aislamiento RN-06 y CI en `.github/workflows/e2e.yml`.
- [x] **Subgrupos y Clases dentro de Ministerios *(Cerrado en `v1.4.0`)*:** `SubgrupoMinisterio` (`admiteSubgrupos: boolean`), roles `ENCARGADO_CLASE`, `MAESTRO`, `ALUMNO`, asistencia y tema bíblico.
- [x] **Widgets Personalizables en Inicio *(Cerrado en `v1.5.0`, ampliado en `v2.3.0` y `v2.9.0`)*:** `configuracionDashboard`, galería visual y 18 widgets (incluyendo `MIS_LECTURAS_FAVORITOS`, `MIS_PROXIMOS_TURNOS` y `ALERTAS_AUSENCIAS`).
- [x] **Paridad de App Móvil Nativa (`apps/mobile` — Expo) *(Cerrado en `v1.6.0`)*:** Células, Clases/Escuela Bíblica, Agenda + `.ics`, Tareas de Ministerio, Grupos Familiares y Expo Push Notifications.
- [x] **Notificaciones Push (PWA Web Push + Expo Push) e Integración `.ics` *(Cerrado en `v1.5.0` / `v1.6.0`)*:** Alertas Web Push (VAPID), Expo Push nativo (`SuscripcionPush`), feed `.ics` RFC 5545, cooldown 24h y digest semanal.
