# Changelog — SAMI

Todos los cambios notables de **SAMI (Software de Administración de Miembros para Iglesias)** se documentan en este archivo siguiendo el formato [Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/) y [Versionado Semántico](https://semver.org/lang/es/).

## [1.7.0] — "Ecosistema" (2026-12)

### Agregado
- **Integración bidireccional con SAAC (Ecosistema RDV)**:
  - Módulo `integracion-saac` protegido con `X-Ecosistema-Key` (o sesión `ADMIN_PASTOR` / `esSuperAdmin`).
  - `GET /api/v1/integracion/saac/personas`: filtros por ministerio, rango de edad y búsqueda normalizada, incluyendo contexto (`sexo`, `edad`, `estadoEclesiastico`, `ministerios`, `celula`, `tieneDni`, `filtrosDisponibles`) sin omitir personas sin DNI y excluyendo estrictamente datos RN-06.
  - `POST /api/v1/integracion/saac/visitantes`: matching en cascada (`samiPersonaId` → `dni` normalizado → nombre completo normalizado tokenizado), política no destructiva y acciones explícitas `VINCULAR` / `CREAR` con carga en lote optimizada en memoria.
  - `POST /api/v1/integracion/saac/participaciones`: registro idempotente de participación en eventos y campamentos, completando solo campos vacíos sin degradar estados eclesiásticos.
  - `POST /api/v1/integracion/saac/sso-ticket` y `POST /api/v1/integracion/saac/sso-validate`: Single Sign-On de ticket único (TTL 60s) para abrir SAAC sin duplicar contraseñas ni pisar la sesión PWA de SAMI.
  - `GET /api/v1/integracion/saac/usuarios/verificar`: verificación S2S de existencia de usuario por email (sin exponer hash ni datos RN-06).
- **Nuevos campos en `Persona`**:
  - `domicilio`, `tutorNombre` (Padre / Madre / Tutor) y `telefonoEmergencia`, propagados en Clean Architecture (`domain`, `contracts`, `application`, `api`, `web`), sincronización S2S no destructiva y diff de `PERSONA_ACTUALIZADA`.
  - Subpestaña dedicada **Participación en Eventos y Campamentos** en `FichaPersonaView` con buscador, filtros por rol/año y paginación.
- **Auditoría avanzada y rollback exclusivo Super-Admin**:
  - Ampliación de eventos en `AuditoriaSistema` con `snapshotAntes`, `snapshotDespues`, `diff` y marca `reversible`, manteniendo aislamiento absoluto de **RN-06**.
  - Campos `reversible`, `revertido`, `revertidoEn`, `revertidoPorUsuarioId` y `eventoReversionId`.
  - Endpoint `POST /api/v1/admin/auditoria/:id/revertir` protegido por `SuperAdminGuard`, validación Zod (`motivo`), whitelist de estrategias (`RevertirAuditoriaStrategy`), transacción atómica y bloqueo de doble reversión.
  - Preferencias de notificación personalizadas para administradores.
- **Reforma UX/UI Mobile-First**:
  - Componente reutilizable `SwipeableTabPager` con arrastre 1:1 estilo iOS (`scroll-snap-type: x mandatory`, indicador continuo por `rAF` y scroll vertical independiente por pestaña) propagado a Ministerios, Ficha de Persona (respetando RN-06), Consejería y Ayuda.
  - `UnifiedSideMenu` (drawer lateral derecho) con apertura por gesto `useEdgeSwipeDrawer`.
  - Componente `PullToRefresh` (swipe down en `scrollTop === 0`).
  - `AppSplashScreen` editorial integrado vía `SamiFluidLoader`.
  - Revelación bajo demanda de seguimientos privados y modal `EditarPersonaModal` en 3 pestañas.

### Corregido
- **Logo por defecto restaurado**: **`Escudo Circular Petróleo`** (`/images/logo-riodevida-circular.png`) como valor por defecto en Login, `AppSplashScreen`, Header, Sidebar e Inicio (respetando cualquier preferencia de logo ya guardada por usuario).
- **Dark Mode en iOS Safari / PWA**: `color-scheme` explícito, `background-color: var(--background)` en `html, body`, script inline pre-hidratación anti-FOUC y deduplicación de etiquetas `<meta name="theme-color">` y `<meta name="apple-mobile-web-app-status-bar-style">`.
- **Apertura externa de SAAC desde PWA**: apertura sincrónica para evitar bloqueos de Safari y exclusión de orígenes externos en `sw.js`.
- **Versionado centralizado**: `APP_VERSION` (`1.7.0`) y `APP_CODENAME` (`"Ecosistema"`) unificados en monorepo, API Swagger y pie de `Configuración`.
- **Tipado en `apps/mobile`**: propiedad `esSuperAdmin` añadida en mocks y objetos de usuario.

## [1.6.0] — "Atalaya"

### Agregado
- Fase de pulido mobile: widgets compactos expandibles en Inicio, eliminación de FAB redundante, acceso rápido a SAAC desde Login y menú mobile, rediseño del modal `Nueva Célula` y mejoras de contraste en tema oscuro.
- Gestión de usuarios con menú `Gestionar ▾` y paginación.
- Campo `DNI` visible y editable en la Ficha de Persona con normalización y modal `Editar datos personales` ampliado (`max-w-2xl`) y alineado.

## [1.5.0] — "Pulso"

### Agregado
- Biblioteca de materiales y series de células, seguimiento pastoral no confidencial de encuentros y agenda consolidada (`EspacioComun`, `PeriodoReceso`, sincronización `.ics`).
- Reportes congregacionales, de células y de tareas.
- Notificaciones Push Web y códigos temporales de vinculación (`CodigoUnionTemporal`).

## [1.0.0] — "Fundación"

### Agregado
- Arquitectura Clean Architecture en monorepo Turborepo (`@sami/domain`, `@sami/contracts`, `@sami/application`, `@sami/api`, `@sami/web`, `@sami/mobile`).
- Gestión de Personas, Familias (`GrupoFamiliar`), Ministerios, Células, Agenda y Consejería Confidencial con cifrado AES-256-GCM y auditoría de acceso (RN-01 a RN-06).
- Autenticación JWT, control RBAC, invitaciones y PWA instalable.
