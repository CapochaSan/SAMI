# 02 - Arquitectura y Stack Tecnológico de SAMI

> **Versión:** `v2.11.0` · **"Ecosistema Unificado"** (Variante C.1 — Fase 17)

## 1. Estilo Arquitectónico
SAMI adopta **Clean Architecture / Arquitectura Hexagonal** dentro de un **monorepo Turborepo + pnpm workspaces**, con `strict: true` heredado desde `tsconfig.base.json`.

### Regla Invariante de Dependencias
Todas las dependencias apuntan hacia adentro:
- `packages/domain`: **0 dependencias externas**. Entidades, agregados, Value Objects (`MontoMonetario` en centavos enteros, `RangoHorario`), máquinas de estado (`IEstadoPersonaState`, `IEstadoCampamentoState`), fábricas, excepciones y puertos.
- `packages/contracts`: Esquemas Zod y DTOs de frontera compartidos entre API, Web, SAAC y Mobile.
- `packages/application`: Casos de uso y puertos (`IUnitOfWork`, `ICampamentosBackendUnitOfWork`, `IUsuarioRepository`, `IPasswordHasher`, `ITokenService`, `ICipherService`, `RevertirAuditoriaStrategy`).
- `apps/api`: Adaptadores HTTP NestJS 10 (JWT, RBAC, `SuperAdminGuard`, `IglesiaActivaGuard`, `CampamentoAccesoGuard`, `SsoTicketService`, Swagger, cron `@nestjs/schedule`) y persistencia Prisma ORM 5 sobre una única base PostgreSQL 16 (Supabase).
- `apps/web`: Portal Web Next.js 14 (App Router + Tailwind CSS + PWA instalable con Service Worker y Web Push, paleta **Petróleo**).
- `apps/saac`: PWA independiente de **Campamentos** (React 18 + Vite 5 + Tailwind CSS + Dexie IndexedDB offline-first, paleta **Verde Salvia**), desplegada en su propio proyecto Vercel y conectada de forma nativa a `/api/v1/auth/*` y `/api/v1/campamentos/*`.
- `apps/mobile`: App móvil React Native + Expo con recepción rápida, células, clases, agenda `.ics`, tareas, familias y Expo Push.

---

## 2. Arquitectura General Unificada (Variante C.1) y SSO Interno

```mermaid
flowchart TD
    WEB["apps/web (SAMI · Next.js 14 · Petróleo)"] -->|JWT + SSO Ticket 60s| MW["Security Headers + Rate Limit"]
    SAAC["apps/saac (SAAC · Vite PWA · Verde Salvia)"] -->|JWT + Offline Sync Queue| MW
    MOB["apps/mobile (Expo)"] -->|JWT| MW

    MW --> AUTH["JwtAuthGuard + IglesiaActivaGuard / CampamentoAccesoGuard"]
    AUTH --> RBAC["RolesGuard / PermisosMinisterioService / @RolesCampamento"]
    RBAC -->|Operación Congregacional| OPS["Casos de Uso Core (@sami/application)"]
    RBAC -->|Campamentos| CAMP["CampamentosModule (/api/v1/campamentos/*)"]
    RBAC -->|Rollback Auditoría| SA["SuperAdminGuard + RevertirAuditoriaService"]
    RBAC -->|Bóveda RN-06| ACL["Propiedad + ACL + Aes256GcmCipherService"]

    OPS --> UOW["PrismaUnitOfWork ($transaction)"]
    CAMP --> UOW
    SA --> UOW
    ACL --> UOW

    UOW --> PUB[("PostgreSQL Único: Core + 13 tablas camp_* + AuditoriaSistema")]
    UOW --> VAULT[("NotaPastoralConfidencial + AuditoriaAccesoConfidencial (RN-06)")]
```

---

## 3. SSO Interno (Post-Cutover — Puente S2S Legacy Retirado)
- **SSO Interno (`apps/web` → `apps/saac`):**
  - `POST /api/v1/auth/sso-ticket` (`JwtAuthGuard`): emite ticket efímero de 60 segundos y un solo uso en `SsoTicketService`.
  - `POST /api/v1/auth/sso-exchange` (público, con rate limit): consume el ticket atómicamente y devuelve `{ accessToken, refreshToken, expiresIn, usuario }` estándar de SAMI (incluyendo `estadoVinculacion`, `accesoTotalCampamentos` y `campamentosAsignados`). En `apps/saac`, `exchangeSsoTicket` deduplica la llamada en vuelo por `ticket` (compatibilidad con React StrictMode).
- **Retiro del puente S2S legacy (Fase 5B):** el módulo `integracion-saac` (`/api/v1/integracion/saac/*`, `IntegracionSaacGuard`, `X-Ecosistema-Key`, `ECOSISTEMA_API_KEY` y `SAAC_API_URL`) fue eliminado por completo tras verificarse 0 consumidores activos en el monorepo. Toda la operación de campamentos y sincronización de Agenda/Personas es ahora 100% nativa sobre la base PostgreSQL unificada.

---

## 4. Capa Web & Campamentos Offline-First (`apps/web` y `apps/saac`)
- **`apps/web`:** `SwipeableTabPager`, `UnifiedSideMenu` + `useEdgeSwipeDrawer`, `PullToRefresh`, `AppSplashScreen` (`Escudo Circular Petróleo`), Dark Mode iOS anti-FOUC y pantalla dedicada para `SOLO_CAMPAMENTO`.
  - **Sidebar desktop colapsable por categorías (`useSidebarState` + `sidebar-state.ts`):** `w-60` ↔ `w-[68px]` con transición suave, auto-colapso inteligente en laptops (`1024px–1366px`) sin preferencia manual, persistencia en `localStorage` (`sami:sidebar:collapsed`, `sami:sidebar:groups`), 4 categorías desplegables (`Principal`, `Comunidad`, `Recursos`, `Sistema`) respetando RBAC/RN-06 y auto-expansión de categoría activa, tooltips flotantes en modo colapsado, badge `ACTIVO`/`DEMO` integrado junto al logo y scrollbar sutil `.sidebar-scroll`.
  - **Bottom Ambient Glow en SAMI (`SamiMobileEdgeGlow.tsx`):** resplandor inferior minimalista dentro del `AppSplashScreen` mobile (`fixed inset-x-0 bottom-0 h-[32vh] z-0 pointer-events-none md:hidden`), usando gradientes suaves en petróleo (`#0A4F5C`), turquesa (`#14B8A6`) y azul profundo (`#0E4D92`) con `blur(40px)` y respiración/desplazamiento lateral lento (`opacity 0.25–0.45`), dejando la parte superior completamente limpia y sólida según el `theme-color` activo (`apple-mobile-web-app-status-bar-style` adaptativo).
  - **Edge Glow perimetral full-bleed en SAAC (`SaacMobileEdgeGlow.tsx`):** montado mediante `createPortal(..., document.body)` (`fixed inset-0 z-[9999] pointer-events-none md:hidden`), usando `viewport-fit=cover` + `apple-mobile-web-app-status-bar-style: black-translucent`, `--edge-glow-radius: 52px` en `@media (display-mode: standalone)`, disco GPU `160vmax` con `conic-gradient` y doble capa enmascarada (`exclude`/`xor`: borde `5px` + halo `blur(22px)`) en paleta verde bosque/pino/salvia/crema/terracota (adaptada a los 6 temas), con fade-out de `300ms`, desmontaje tras `320ms` y soporte `prefers-reduced-motion`.
- **`apps/saac` (Offline-First):**
  - **Repository/Adapter Pattern (`src/lib/offline/campamento-offline-store.ts`):** IndexedDB (Dexie `saac-v2-db` v2) particionado por `campamentoId` (inscripciones, salud/cocina, grupos, vehículos, cronograma y resumen financiero). Purga total al ejecutar `logout()`.
  - **Queue/Command Pattern (`src/lib/offline/offline-sync-queue.ts`):** cola FIFO idempotente con coalescing por `${campamentoId}:${vehiculoId}:${inscripcionId}` para pase de lista `IDA`/`VUELTA`, actualización optimista y drenado automático al recuperar señal (deteniéndose sin perder datos ante `401`/`403`).
  - **Exportaciones:** cronograma diario en **JPEG** (`html-to-image`) y **PDF** (`jspdf`); reportes operativos y estadísticas exportables en **PDF** (`jspdf-autotable` + gráficos `3x` DPR) y **Excel `.xlsx`** (`exceljs`).
  - **Service Worker (`sw.js`):** acotado estrictamente a `url.origin === self.location.origin` y sin cachear `/api/*` ni datos RN-06.

---

## 5. Stack Tecnológico
- **Monorepo:** Turborepo + pnpm 9 + TypeScript 5 (`strict: true`) + ESLint.
- **Testing:** Vitest (unitarios y E2E Supertest en `@sami/domain`, `@sami/application`, `@sami/api`) y Playwright (E2E navegador en `@sami/web`).
- **Backend:** NestJS 10, Passport JWT, bcryptjs, Swagger/OpenAPI (`@sami/contracts` `version.ts`), Prisma ORM 5, PostgreSQL 16 (Supabase), `pdfkit`, `nodemailer`/Brevo HTTPS, `web-push` (VAPID), Supabase Storage (`avatars`, `materiales`).
- **Frontend Web (`apps/web`):** Next.js 14 (App Router), Tailwind CSS, Lucide React, `@dnd-kit/core`, `recharts`, `xlsx`, `pdfjs-dist`, `qrcode.react`, `jsqr`.
- **Frontend Campamentos (`apps/saac`):** React 18, Vite 5, Tailwind CSS, Lucide React, Dexie (IndexedDB offline-first), `jspdf`, `jspdf-autotable`, `exceljs`, `html-to-image`.
- **Mobile:** React Native + Expo (`expo-secure-store`, `expo-notifications`).

---

## 6. Bounded Context `campamentos` (SAMI v2.0.0 Fases 1–3 — [ADR-005](./adr/005-convergencia-ecosistema-v2.md))

Siguiendo la **Variante C.1** (1 PostgreSQL + 1 NestJS/Prisma + 2 PWAs futuras: `apps/web` y `apps/saac`), el monorepo incorpora el dominio, el ETL idempotente y el **backend REST completo** de campamentos:
- **`packages/domain/src/campamentos/`:** 0 dependencias externas. Value Objects (`MontoMonetario` en centavos enteros, `RangoHorario`), State (`IEstadoCampamentoState`), Strategy (`IPoliticaSolapamientoStrategy`), Factories (`CampamentoFactory`, `InscripcionCampamentoFactory`), `CATEGORIAS_CRONOGRAMA_INICIALES`, cálculo financiero exacto (`calcularResumenFinancieroCampamento`, `validarDisponibilidadPozoOfrendas`) y puertos de repositorio.
- **`packages/contracts/src/campamentos/`:** esquemas Zod + DTOs compartidos reutilizando `sanitizePhone`, mensajes en español (+30 UX), resumen de permisos en `UsuarioPerfilSchema` (`accesoTotalCampamentos`, `campamentosAsignados`) y DTOs de reportes y finanzas.
- **`packages/application/src/campamentos/`:** `ICampamentosBackendUnitOfWork`, `ICampamentosStorePort`, `ICampamentosAgendaSyncPort` y los 6 servicios de casos de uso (`GestionCampamentosUseCases`, `EquipoInvitacionesCampamentoUseCases`, `InscripcionesCampamentoUseCases`, `FinanzasCampamentoUseCases`, `LogisticaCronogramaUseCases`, `ReportesCampamentoUseCases`), aislados de `INotaPastoralRepository`.
- **`apps/api` (`CampamentosModule`):** 13 tablas `camp_*` con `legacySaacId`, `EstadoVinculacion.SOLO_CAMPAMENTO`, `IglesiaActivaGuard` endurecido, `CampamentoAccesoGuard` + `@RolesCampamento(...)` (incluyendo `MEDICO` y `PIEZAS`), sincronización nativa 1:1 con `ReunionAgendaRecord` en transacción Prisma, migraciones idempotentes (`20261226203000`, `20261226210000`, `20261227123000`) y pipeline ETL (`apps/api/prisma/scripts/etl-saac-to-sami.ts`).
- **Mapa REST `/api/v1/campamentos` (controlador público registrado antes del `:campamentoId`):**
  - Invitaciones públicas: `GET /invitaciones/:token`, `POST /invitaciones/:token/aceptar`
  - Campamentos y equipo: `GET/POST /`, `GET/PATCH/DELETE /:campamentoId`, `PATCH /:campamentoId/estado`, `GET/PATCH /:campamentoId/emergencia`, `GET/POST/PATCH/DELETE /:campamentoId/equipo[/:usuarioId]`, `GET/POST /:campamentoId/invitaciones-externas`
  - Inscripciones: `GET /:campamentoId/personas-disponibles`, `GET/POST /:campamentoId/inscripciones`, `POST /:campamentoId/inscripciones/importar`, `PATCH /:campamentoId/inscripciones/:inscripcionId[/identidad|/salud|/habitacion]`
  - Finanzas: `GET /:campamentoId/finanzas/resumen`, `GET/POST/DELETE /:campamentoId/pagos[/:pagoId]`, `GET/POST/DELETE /:campamentoId/movimientos[/:movimientoId]`, `GET/POST/PATCH/DELETE /:campamentoId/planes-cuotas[/:planId]`, `POST /:campamentoId/planes-cuotas/asignar`
  - Logística y cronograma: `GET/POST/PATCH/DELETE /:campamentoId/grupos[/:grupoId]`, `POST /:campamentoId/grupos/asignaciones`, `DELETE /:campamentoId/grupos/:grupoId/integrantes/:inscripcionId`, `GET/POST/PATCH/DELETE /:campamentoId/vehiculos[/:vehiculoId]`, `POST /:campamentoId/vehiculos/pasajeros`, `DELETE /:campamentoId/vehiculos/:vehiculoId/pasajeros/:inscripcionId`, `PATCH /:campamentoId/vehiculos/:vehiculoId/pase-lista`, `GET/POST/PATCH/DELETE /:campamentoId/cronograma/categorias[/:categoriaId]`, `GET/POST/PATCH/DELETE /:campamentoId/cronograma/actividades[/:actividadId]`, `PATCH /:campamentoId/cronograma/configuracion`
  - Reportes: `GET /:campamentoId/reportes/{seguro,medico,cocina,financiero,habitaciones}`
- **Estado post-cutover (Fase 5B):** El puente S2S legacy `/api/v1/integracion/saac/*` fue retirado definitivamente; `CampamentosModule` y el SSO interno (`/api/v1/auth/sso-ticket` + `/api/v1/auth/sso-exchange`) son la única arquitectura activa.

---

## 7. Mejoras Mobile-First y Ecosistema Unificado `v2.3.0` (Fase 11)
- **Versionado único (`@sami/contracts/src/version.ts`):** fuente única de verdad (`ECOSISTEMA_VERSION = "2.3.0"`, `ECOSISTEMA_CODENAME = "Ecosistema Unificado"`, `ECOSISTEMA_BASE_VERSION = "2.0.0"`) consumida en Swagger / `/health` (`apps/api`), `apps/web` y `apps/saac`.
- **Primitivas de Configuración estilo iOS (`IosSettingsPrimitives.tsx`):** `IosGroupedList`, `IosSettingsRow` e `IosSettingsSubView` implementadas tanto en `apps/web` (`/configuracion`) como en `apps/saac` (`SettingsPage`) con lista agrupada + vista detalle con `← Volver` y restauración de scroll en mobile (`< md`), y master-detail de 2 columnas en desktop (`>= md`).
- **Salto directo a `Mi Cuenta`:** la cabecera de perfil del `UnifiedSideMenu` en ambas PWAs navega directo a la subsección de cuenta, respetando el aislamiento `SOLO_CAMPAMENTO`.
- **Arbitraje táctil y propagación de `SwipeableTabPager` en SAAC:** helper puro `shouldIgnoreHorizontalSwipe` (`apps/saac/src/lib/swipe-arbitration.ts`) integrado en `SwipeableTabPager.tsx` para respetar carruseles `[data-horizontal-scroll="true"]`, áreas `[data-no-swipe="true"]` y gestos verticales (`|dx| <= |dy| * 1.25`), propagado a `TransportPage`, `ReportsPage`, `CampamentoSettingsPage`, `GroupsRoomsPage` y `TeamPage`.
- **Widget #16 en Inicio de SAMI:** `MIS_LECTURAS_FAVORITOS` (`Mis Lecturas y Favoritos`) alimentado por `materiales_usuario_estado` y `GET /api/v1/materiales/mis-guardados` con filtrado RBAC `soloLideres`.
- **SAAC — Sección independiente `/mapa` y Constructor Visual 2D SVG puro (Fase 13):** `MapaPredioPage` (`/mapa`) desacoplada de `GroupsRoomsPage`, con modos no destructivos `IMAGEN` y `LIENZO` (19 elementos SVG puros en 4 categorías, sin librerías canvas pesadas), registro explícito de 33 íconos Lucide (`ICON_REGISTRY`), cola optimista (`0 ms` CRUD, debounce `350 ms` en arrastre/lienzo) y `PATCH /api/v1/campamentos/:campamentoId/mapa/lienzo`.
- **SAMI Web — Caché SWR (`@tanstack/react-query`, Fase 13):** `SamiQueryProvider` (`staleTime: 3 min`, `gcTime: 15 min`, `refetchOnWindowFocus: true`, `retry: 1`) cubriendo Dashboard, Personas, Familias, Ministerios, Células, Biblioteca y Agenda, prefetch en hover/focus del sidebar desktop y mutaciones optimistas (`0 ms`) para `Favorito` y `En lectura` sincronizadas con `MisLecturasFavoritosWidget`. Exclusión estricta de RN-06 (`Consejería` / notas confidenciales) y limpieza total (`clearSamiQueryClient`) en logout, `401` o cambio de usuario/iglesia.
- **Presencia en Tiempo Real Super-Admin (Fase 14):** `PresenciaRegistryService` en `apps/api` mantiene un `Map` en memoria (`ONLINE_THRESHOLD_MS = 90_000`) con persistencia *throttled* en `Usuario.lastSeenAt` (`DB_PERSIST_THROTTLE_MS = 180_000`). Heartbeat liviano `POST /api/v1/auth/heartbeat` desde `apps/web` y `apps/saac` cada 45s (solo si visible y online). Consulta exclusiva Super-Admin vía `GET /api/v1/admin/presencia/activos` (`UsuariosEnLineaCard` en Inicio/Auditoría y estado relativo en `/usuarios`).
- **SAAC — Fullscreen 2D y Selección Persistente en `/mapa` (Fase 14):** Portal raíz (`createPortal(..., document.body)`, `fixed inset-0 z-[80]`) con bloqueo de scroll, safe-area insets, pinch-to-zoom (2 dedos), pan (1 dedo), barra flotante mínima y Bottom Sheet colapsable para catálogo e inspector. Selección persistente protegida con `didInteractRef` + `stopPropagation()` + `Escape` y etiquetas `overflow-visible` con auto-flip superior.
- **Turnos Livianos de Servidores sobre Agenda (Fase 15 · `v2.9.0`):**
  - Dominio puro `DetectorConflictoTurnoStrategy` (`packages/domain/src/agenda/`): detección de solapamiento horario y exclusión silenciosa con mensaje neutro para personas eliminadas o `enDisciplina`.
  - Servicio `TurnosReunionService` y controlador `TurnosAgendaController` (`/api/v1/agenda/mis-turnos`, `PATCH /api/v1/agenda/mis-turnos/:turnoId/respuesta`, `GET/POST /api/v1/agenda/:reunionId/turnos`, `POST .../copiar-anterior`, `DELETE .../:turnoId`).
  - Integración con `PushNotificationService` (`tareasAsignadas` al asignar, `reunionesMinisterio` al rechazar) y enriquecimiento automático del feed `.ics` (`AgendaPublicaIcsController`) con prefijo `[Turno · <Rol>]` sin duplicar `VEVENT`.
  - UI: pestaña `Turnos` (`TurnosReunionPanel.tsx`) dentro de `AgendaWorkspace.tsx` y widget #17 `MIS_PROXIMOS_TURNOS` (`MisProximosTurnosWidget.tsx`) con respuesta optimista (`0 ms`).
- **Alertas por Ausencias Consecutivas Configurables (Fase 15 · `v2.9.0`):**
  - Dominio puro `DetectorAusenciasConsecutivasStrategy` (`packages/domain/src/acompanamiento/`): herencia `umbralEntidad ?? umbralIglesia` (`2..10`, default `3`), evaluación estricta solo en `Células` y `Subgrupos/Clases` (nunca en cultos generales), omisión de encuentros sin asistencia tomada y prevención de fatiga por `ultimoEncuentroEvaluadoId`.
  - Servicio `AlertasAusenciasService` y controlador `AlertasAusenciasController` (`/api/v1/alertas-ausencias`, `POST /api/v1/alertas-ausencias/gestionar` con transacción atómica que opcionalmente crea `SeguimientoOperativo` RN-04). Configuración global en `GET/PATCH /api/v1/iglesias/configuracion/ausencias`.
  - UI: widget #18 `ALERTAS_AUSENCIAS` (`AlertasAusenciasWidget.tsx`), banners contextuales (`AlertasAusenciasBanner.tsx`) en Células y Subgrupos, y control `- N +` (`ConfiguracionAusenciasCard.tsx`) en `/configuracion` exclusivo para `ADMIN_PASTOR`.
- **Plantillas de Turnos, Lazy Materialization y Pantalla Dedicada (Fase 16 · `v2.10.0`):**
  - Dominio puro `PermisoGestionTurnoPolicy` y `validarCupoTareaTurno` (`packages/domain/src/agenda/permiso-gestion-turno.policy.ts`).
  - `PlantillasTurnosService` + `PlantillasTurnosController` para CRUD de grupos/tareas por ministerio y suscripción a `cronogramas_actividad` (sin seed precargado).
  - *Lazy Materialization* en `TurnosReunionService`: leer `/agenda/ocurrencia` no escribe en BD; asignar el primer turno (o nota/excepción) materializa idempotente por `(cronograma_origen_id, fecha_ocurrencia_original)` con `soloTurnos: true`.
  - Pantalla dedicada completa `/agenda/reuniones/[id]` y `/agenda/ocurrencia/[cronogramaId]/[fecha]` (`DetalleReunionTurnosView.tsx`), configurador `/agenda/plantillas-turnos` (`PlantillasTurnosView.tsx`), mutaciones optimistas `0 ms` con `@tanstack/react-query` y delegación puntual `puedeGestionarTurnos` en `/ministerios/[id]`.
- **Diferenciación por Rutina y Cola Optimista FIFO (Fase 16B · `v2.10.1`):**
  - Dominio puro `resolverTareasEfectivasParaRutina` (`packages/domain/src/agenda/permiso-gestion-turno.policy.ts`): combina tareas activas de la plantilla con las excepciones esparcidas (`cronograma_grupo_tareas_config`) para habilitar/deshabilitar tareas o aplicar `cupoMaximoOverride` por rutina fija.
  - API: `PUT /api/v1/agenda/cronogramas/:cronogramaId/grupos-turnos/:grupoId/tareas-config`, preservación de asignaciones históricas deshabilitadas (`fueraDeRutinaActual: true`, `cupoMaximo: 0`), validación de `habilitada` y `cupoEfectivo` en `crearTurno`, y filtrado/tope de cupo en `copiarTurnosDeAnterior`.
  - Cliente (`apps/web/src/shared/query/optimistic-serial-queue.ts`): `OptimisticMutationQueue` (`samiOptimisticQueue`, `useOptimisticQueueStatus`) ejecuta mutaciones en orden FIFO por `scope`, reconcilia identificadores temporales (`tmpId -> realId`), serializa la *Lazy Materialization* de `reunionAgendaId` entre clics consecutivos y dispara un único `onSettledAll` al vaciarse la cola sin bloquear inputs ni provocar saltos de layout.
- **Unificación Modular, Acordeones y Blindaje Mapa 2D (Fase 17 · `v2.11.0`):**
  - **SAAC (`/mapa`):** blindaje definitivo del ciclo de puntero (`pointerStartRef`, `didDragRef`, `didPanRef`, `suppressCanvasClickUntilRef` de `250ms`, `data-map-interactive="true"` y reconciliación `reconcileSelectedElementId` de `tmpId`) + nueva **`MapaElementFloatingToolbar`** compacta estilo Figma/Excalidraw en desktop/fullscreen (Bottom Sheet colapsable preservado en mobile `< md`).
  - **SAMI (`/ministerios/[id]`):** pestaña redundante `Tareas` retirada en web (tablas legacy `tareas_ministerio` preservadas para historial y `apps/mobile`; redirección `?tab=tareas` → `?tab=agenda&subtab=turnos`). Nueva subpestaña **`Agenda → Turnos y Tareas`** alimentada por `GET /api/v1/ministerios/:ministerioId/turnos-resumen` (proyección en una respuesta sin N+1 aplicando `resolverTareasEfectivasParaRutina`), con vistas **`Por Fecha / Evento`** (acordeón + asignación optimista `0 ms`) y **`Carga por Persona`** (incluye integrantes con `0` turnos).
  - **SAMI (`/agenda/plantillas-turnos`):** acordeones colapsables tanto en grupos de tareas (`items-start`, estado inicial inteligente según cantidad, buscador si `> 4`) como en bloques de *Grupos suscriptos a rutinas fijas*, más formulario `+ Nuevo grupo` plegable y controles globales `Expandir todos / Colapsar todos`.
- **Cancionero Congregacional, Importador Dual y Setlists (`v2.12.0` — Fase 17):**
  - **Dominio puro (`@sami/domain/cancionero` y helpers compartidos en `@sami/contracts/utils/cancionero`):** Strategy Pattern (`ICancionImportStrategy`) con `HolyricsJsonImportStrategy` y `SamiUnificadoJsonImportStrategy` (`sami-cancionero-v1`), más `TranspositorAcordesService` con soporte dual nativo para formato **ChordPro (`[G]`)** y **acordes sobre línea (`LINEAS` + progresiones con barras `|`/`│`)** con compensación horizontal de espacios y protección contra falsos positivos en español (`A`, `E`, `De`).
  - **Backend (`apps/api`):** `CancioneroService` y `CancionesController` (`/api/v1/canciones`, búsqueda difusa parametrizada con `immutable_unaccent` + `pg_trgm` vía `Prisma.sql` con fallback seguro, importación por lotes de hasta `100` sin sobrescribir acordes/tonalidades existentes) y rutas de setlist en `TurnosAgendaController` con *Lazy Materialization* (`soloTurnos: true`).
  - **Frontend (`apps/web`):** pestaña segmentada **`Materiales` | `Cancionero`** en `/biblioteca` (`?tab=cancionero` + `SwipeableTabPager`), wizard de importación en 3 pasos enviando chunks de `50`, lector de atril (`Solo letra` | `Músicos`, transpositor `0 ms`, `A-/A+` persistido en `localStorage`) y pestaña **`Canciones`** optimista (`0 ms`, `samiOptimisticQueue`) en `DetalleReunionTurnosView` con exportación para WhatsApp.
- **Exportación PDF/ZIP, 4 Temas de Marca y Portadas Rotativas (`v2.13.0` — Fase 18):**
  - **PDF y ZIP en streaming (`apps/api`):** `CancioneroPdfBuilder` sobre `pdfkit` con estrategias `UNIDO` (`application/pdf`) y `SEPARADOS_ZIP` (`ZipStreamWriter` PKZIP UTF-8 en streaming secuencial, cuidando los 512 MB de Render Free), whitelist cerrada de 10 logos institucionales (`apps/api/assets/logos/` como fallback) y sanitización estricta de nombres de archivo. En **`v2.13.1`**: 12 fuentes TrueType UTF-8 locales en `apps/api/assets/fonts/` (`moderna`, `editorial`, `clasica`, `compacta` con invariante monoespaciada en acordes), eliminación de páginas fantasma (`margins.bottom = 0` temporal + `lineBreak: false`), sanitización `│┃ⅼ¦ → |`, auto-fit horizontal/vertical y primera página editorial con tabla tipográfica y numeración real de páginas (`p. 2`, `p. 3`...).
  - **4 nuevos temas de marca (`apps/web`):** `cumbre-alba`, `gloria-nocturna`, `aurora-rio` y `atardecer-rio` (cada uno con variante clara y oscura WCAG AA/AAA, variables `--sami-glow-*`, script anti-FOUC y `logoAsociadoId` con toggle de sincronización en `/configuracion`).
  - **Portadas rotativas en Inicio (`PORTADA_IGLESIA`, Widget #19):** `apps/web/scripts/sync-portadas-manifest.mjs` enganchado en `predev`/`prebuild` genera `public/images/portadas-inicio/manifest.json`; `PortadaIglesiaWidget` muestra banner panorámico `aspect-[2.4/1] sm:aspect-[2.65/1]`, rotación diaria + auto-avance 30s con *crossfade*, precarga solo de la siguiente imagen, swipe táctil y respeto a `prefers-reduced-motion`.
- **Centro de Notificaciones Híbrido y Topbar Fija (Fase 19 · `v2.14.0`):**
  - **Dominio puro (`packages/domain/src/notificaciones/`):** `PriorizadorPendientesUsuarioPolicy` (prioridad estricta `TURNO_PENDIENTE → ASISTENCIA_CELULA_PENDIENTE → PROXIMO_TURNO_CONFIRMADO → REUNION_PROXIMA`) y `esRutaInternaSegura` (bloquea URLs externas, protocol-relative, traversal y rutas RN-06).
  - **Motor híbrido (`apps/api/src/infrastructure/notifications/bandeja/`):** `NotificacionesUsuarioService` combina registros persistidos en `notificaciones_usuario` (`MENSAJE_PASTORAL`, `TURNO_ASIGNADO`, `TURNO_RECHAZADO`, `REUNION_ACTUALIZADA`) con proyección en vivo mediante **Patrón Strategy** (`IRecordatorioUsuarioStrategy`):
    1. `TurnosUsuarioPendientesStrategy` (turnos `PENDIENTE` próximos 21 días + `CONFIRMADO` próximos 14 días, máx. 8).
    2. `AsistenciaCelulaLiderStrategy` (células activas lideradas sin encuentro esta semana cuando ya pasó su día habitual o llevan ≥ 7 días, respetando `PeriodoReceso`).
    3. `ReunionesProximasStrategy` (reuniones materializadas y rutinas fijas relevantes en las próximas 48 hs).
  - **Emisores automáticos tolerantes a fallos:** integrados en `TurnosReunionService.crearTurno` (`TURNO_ASIGNADO`), `TurnosReunionService.responderMiTurno` (`TURNO_RECHAZADO`) y `AgendaService.actualizarReunion` (`REUNION_ACTUALIZADA`).
  - **UI fija (`apps/web/src/features/notificaciones/`):** dos accesos permanentes junto al buscador en `ProtectedShell` (`Pendientes` + `Campanita`) con Popover en desktop y `BottomSheet` en mobile, mutaciones optimistas `0 ms`, SWR (`staleTime: 45s`, `refetchInterval: 90s` con pestaña visible) y modal `EnviarAvisoPastoralModal` exclusivo de `ADMIN_PASTOR`.
  - **Promoción única de portada y versión visible:** bandera `portadaPromovidaV214: true` preservada en el normalizador y en `PATCH /usuarios/me/dashboard`; `v2.14.0 · "Ecosistema Unificado"` visible en `/configuracion` (mobile y desktop) y en `UnifiedSideMenu`.
- **Pulido Mobile, Lomos de Biblioteca y Plan de Lectura Anual Personal (Fase 20 · `v2.15.0`):**
  - **`SwipeableTabPager` y `CancionLectorModal` (`apps/web`):** *axis-lock* estricto (`touchstart` ignora `[data-horizontal-scroll="true"]` y `[data-no-swipe="true"]`, `touchmove` bloquea `overflowX` en eje vertical y `touchend`/`touchcancel` alinea la pista al slide activo); visor de acordes aislado vía `createPortal(..., document.body)` con botón `← Volver`, barra colapsable de `Sonido:`, fuente base `13px` (`11px–20px`) y scroll horizontal aislado sin recortar la columna izquierda.
  - **Compactación en laptops (`1280×720`–`1366×768`):** media queries de altura (`max-height: 760px` / `780px`) en `/login` (`LoginView.tsx`, `BrandLogo.tsx`) y `PortadaIglesiaWidget.tsx` preservando el doble render `ambient-blur` + `object-contain`.
  - **Estantes mobile con lomos verticales (`EstanteLomosMobile.tsx`):** en `< md`, cada categoría de Biblioteca renderiza lomos verticales de `48×152px` (`[writing-mode:vertical-rl] rotate-180`), paleta editorial de alto contraste, íconos de formato/candado, indicadores de favorito/en lectura y botones `<`/`>` cuando hay overflow (manteniendo intactas las tarjetas desktop `>= md`).
  - **Plan de Lectura Anual Personal (`@sami/domain/lectura-biblica` + `/api/v1/plan-lectura/*` + `/biblioteca?tab=plan-lectura`):** 365 días en 3 pistas paralelas (NT, AT, Complementario) con **lectura parcial** (`0/3`, `1/3`, `2/3`, `3/3`), `CalculadoraProgresoLecturaService` (soporte bisiesto `29 Feb -> día 59`), seed auditable idempotente `prisma/seeds/reading-plan-seed.ts` (más auto-seed si la tabla está vacía), cron horario `PlanLecturaRecordatorioCron` (Web/Expo Push en `America/Argentina/Cordoba` listando únicamente los pasajes faltantes del día), actualizaciones optimistas `0 ms` y widget `PLAN_LECTURA_HOY` en `/dashboard`. Versión unificada `v2.15.0 · "Ecosistema Unificado"`.
- **Refinamiento Funcional y UX/UI (`v2.16.0`):**
  - **`ChartAcordesRenderer.tsx` y Modales en Portal (`apps/web`):** renderizador único monoespaciado (`font-mono whitespace-pre`, sin ligaduras ni `font-bold`, cero `trim`/`trimStart` en `sanitizarMultilineaOpcional`, soporte de símbolos rítmicos `^^` en `TranspositorAcordesService`), copy `"Cargando Acordes o Charts"`, y migración de `ExportarCancioneroPdfModal` e `ImportarCancioneroModal` a `createPortal(..., document.body)` con `z-[60]` y footer sticky `safe-area-inset-bottom`.
  - **Buscador priorizado y Editor dedicado (`/biblioteca/cancionero/[id]` y `/nueva`):** ranking explícito `Título > Artista/Autor > Letra` vía SQL parametrizado `Prisma.sql` (+ `coincidenciaEn` / `extractoCoincidencia`), título `"Cancionero"` y pantalla completa de edición (`CancionEditorPageView.tsx`) con selector lateral, vista dividida 50/50 en desktop y transposición de prueba en vivo.
  - **Plan de Lectura compacto y modo `calendar` vs `from_day_1`:** 3 pasajes en una sola fila `grid-cols-3`, `resolverDiaObjetivoHoy` en dominio puro (`Date.UTC` libre de DST, `PROGRAMADO` / `EN_CURSO` / `COMPLETADO_PLAZO`, cruce de año unificado con `cicloAnio`), migración aditiva `20270103000000_fase21_plan_lectura_modo_inicio` y cron Push individualizado por usuario.
  - **Biblioteca mobile y `Personalizar Inicio`:** lomos verticales `56–60px × 178–186px` de 2 líneas, toggle rápido `Estantes | Lista` persistido en `localStorage`, y botones `Enviar arriba` / `Enviar al fondo` en `WidgetsInicioGallery.tsx`. Versión unificada `v2.16.0 · "Ecosistema Unificado"`.
- **Portal de Miembros (`MIEMBRO`), Editor de Canciones Full-Width y Fix de Lomos/Dashboard (Fase 21 · `v2.17.0`):**
  - **Editor de canciones (`/biblioteca/cancionero/[id]`):** `CancionEditorPageView.tsx` elimina la columna lateral `REPERTORIO`, integra un combobox buscador compacto en la cabecera sticky (debounce `200ms`, popover `z-40`, teclado `↑`/`↓`/`Enter`/`Esc`), aprovecha el 100% del ancho para la vista 50/50 en desktop y soporta `?returnTo=` validado con `esRutaInternaSegura` (`"← Volver al setlist"` al llegar desde `/agenda/...`).
  - **Setlist (`SetlistReunionTab.tsx`):** acción **`Editar canción`** (`Pencil`) en el menú `⋯` para usuarios con permiso de edición en Cancionero, preservando la pestaña `?tab=canciones` al volver.
  - **Lomos verticales mobile (`EstanteLomosMobile.tsx`):** erradica el conflicto WebKit/iOS Safari de `line-clamp-2` + `writing-mode: vertical-rl` usando `writingMode: "vertical-rl"`, `rotate-180`, `max-w-[32px]` y contenedores `shrink-0` en eje vertical puro.
  - **Inicio (`/dashboard`):** helper puro `resolverWidgetsOrdenadosDashboard` (`dashboard-grid-order.ts`) y renderizado único en `grid grid-cols-1 lg:grid-cols-12 gap-4 items-start` (sin masonry ni `grid-flow-dense`) para respetar 1:1 el orden de `Personalizar Inicio`.
  - **Módulo Portal (`apps/api` + `apps/web`):** `PortalService` y `PortalController` (`/api/v1/portal/inicio`, `/agenda`, `/info` y CRUD admin `/api/v1/portal/admin/*`), layout dedicado `(portal)/portal` (`PortalShell`, `PortalInicioView`, `PortalAgendaView`, `/portal/biblioteca` en `soloLecturaMiembro`, `PortalInfoView`), panel admin `/configuracion/portal` con vista previa, `esUrlExternaSegura` en `@sami/domain`, `ROLES_INTERNOS_SAMI` en controladores internos y versión unificada `ECOSISTEMA_VERSION = "2.17.0"`.
- **Portal Avanzado, Carrusel de Anuncios y Acompañamiento RN-06 (Fase 22 · `v2.18.0`):**
  - **Contactos vinculados (`contacto-portal.policy.ts`):** proyección dinámica sobre `PersonaRecord` con `sincronizarConPersona` y omisión segura (`requiereRevision: true` sin filtrar `enDisciplina`) ante baja o disciplina.
  - **Agenda del Portal mensual y suscripciones:** `GET /portal/agenda?mes=YYYY-MM&soloSuscripciones=true`, `GET/PUT /portal/agenda/suscripciones` (`suscripciones_agenda_portal`), vista por defecto `Calendario` (`Lun`–`Dom`) + `Lista` y cron horario `PortalAgendaRecordatorioCron` con deduplicación SHA-256 en `logs_notificaciones` (`<= 64` chars).
  - **Horarios sincronizados (`horario-portal.policy.ts`):** `cronogramasPortalIds` en `info_portal_json`, proyección de rutinas públicas con estados `EN_RECESO`, `REPROGRAMADA` y `CANCELADA`.
  - **Anuncios con imágenes Web/Mobile y Carrusel:** `AnuncioImagenStorageAdapter` (validación por magic bytes PNG/JPEG/WebP `<= 5 MB`, rechazo SVG/HTML/XML), `POST/DELETE /portal/admin/anuncios/:id/imagen?variante=web|mobile`, fallback local `PortalImagenLocalController` (`GET /portal/anuncios/imagen-local/:anuncioId/:fileName`), `GET /portal/anuncios/ministerio/:ministerioId`, componente `AnunciosCarruselDestacado.tsx` en `/portal` y `/ministerios/[id]` con soporte `CTA` y swipe.
  - **Acompañamiento Pastoral RN-06:** `AcompanamientoPastoralService` + `AcompanamientoPastoralController` (`/portal/acompanamiento`, `/portal/acompanamiento/mis-solicitudes`, `/acompanamiento-pastoral`), mensaje cifrado con `AES-256-GCM`, notificación/Push neutra sin cuerpo ni motivo, modal `SolicitarAcompanamientoModal.tsx` y pestaña `Solicitudes del Portal` (`?tab=solicitudes`) en `/consejeria` (estrictamente en memoria `useState`, excluida de SWR y SW). Versión unificada `ECOSISTEMA_VERSION = "2.18.0"`.
