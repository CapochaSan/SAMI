# Reglas de Seguridad de SAMI

> **Ámbito:** Software de Administración de Miembros para Iglesias (SAMI `v2.11.0 · "Ecosistema Unificado"`, Variante C.1) — Iglesia Río de Vida (Río II)  
> **Última actualización:** Diciembre 2026

Este documento resume las políticas, controles técnicos y defensas implementadas en `packages/domain`, `packages/application`, `apps/api` y `apps/web` para proteger la confidencialidad, integridad y disponibilidad de la información congregacional.

---

## 1. Principios de Arquitectura Segura

- **Defensa en profundidad:** Ninguna regla crítica depende únicamente del frontend. La interfaz oculta acciones por comodidad UX, pero **la autoridad final vive siempre en `apps/api` y `packages/domain`**.
- **Menor privilegio:** Cada rol accede estrictamente a las operaciones y ministerios que le corresponden.
- **Separación de secretos pastorales (RN-06):** Las notas de consejería están aisladas a nivel de modelo de datos, consultas SQL, cifrado en reposo y rutas de red.
- **Cero secretos en el cliente:** Ninguna clave privada (`JWT_SECRET`, `ENCRYPTION_MASTER_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `SMTP_PASS`, `BREVO_API_KEY`, `DATABASE_URL`) existe en `apps/web` ni en `apps/saac`, ni se expone con prefijo `NEXT_PUBLIC_` o `VITE_`.

---

## 2. Control de Acceso, RBAC y Anti-Escalada de Privilegios

### 2.1 Matriz de roles y guardias en backend
Todas las rutas operativas pasan por la cadena de seguridad de NestJS:
1. **`JwtAuthGuard`:** Verifica la firma criptográfica del token JWT (`Bearer`) y su expiración.
2. **`IglesiaActivaGuard`:** Bloquea con `403 Forbidden` a cualquier cuenta en estado `SIN_IGLESIA` (Modo Demostración) impidiendo leer o escribir datos reales de la congregación.
3. **`RolesGuard` + `@Roles(...)`:** Verifica que el rol del usuario autenticado (`ADMIN_PASTOR`, `LIDER_MINISTERIO`, `SERVIDOR`) esté habilitado para el endpoint.
4. **Control granular por Ministerio (`PermisosMinisterioService`):**
   - `ADMIN_PASTOR` opera con alcance congregacional completo.
   - `LIDER_MINISTERIO` solo puede gestionar, consultar reportes o importar personas hacia los ministerios donde es integrante o posee permiso explícito asignado por un administrador.
   - `SERVIDOR` solo accede a recepción, agenda pública y vistas básicas habilitadas.

### 2.2 Prevención de escalada de privilegios
- El registro abierto por correo + OTP o por Google **ignora cualquier campo `rol` o `iglesiaId`** que un atacante intente inyectar en el payload HTTP.
- Toda cuenta autoregistrada nace estrictamente con rol inicial mínimo (`SERVIDOR`), `esAncianoOPastor: false`, `iglesiaId: null` y `estadoVinculacion: "SIN_IGLESIA"`.
- Solo un `ADMIN_PASTOR` autenticado puede emitir invitaciones con rol asignado, modificar roles de otros usuarios, activar/desactivar cuentas o asignar permisos de vista sobre ministerios.
- La creación directa de usuarios (`POST /api/v1/auth/register`) está restringida exclusivamente a `@Roles(RolSistema.ADMIN_PASTOR)`.

### 2.3 Protección contra IDOR (manipulación de IDs en la URL)
- En **Consejería Confidencial (RN-06)**, toda lectura, compartición o revocación verifica en SQL y en Dominio que `solicitanteId === nota.autorUsuarioId` o que exista un `AccesoCompartidoNota` con `activo === true`. Si un usuario intenta consultar un ID ajeno, el sistema responde `403` o lista vacía sin revelar la existencia de la nota.
- En **Ministerios y Reportes**, los IDs recibidos por parámetro (`:id`, `ministerioId`) son validados contra los ministerios habilitados para el usuario antes de devolver información.
- En **Personas y Familias**, las operaciones de modificación, promoción a miembro o borrado auditado verifican rol y estado activo del usuario actor en base de datos.

---

## 3. Protección contra Fuerza Bruta y Abuso (Rate Limiting)

El middleware [`authRateLimitMiddleware`](file:///c:/Users/Santiago/Documents/Santi/Proyectos/SAMI/apps/api/src/infrastructure/http/security-and-rate-limit.middleware.ts) aplica límites por dirección IP (respetando `trust proxy` detrás de Render/Cloudflare/Vercel) y devuelve `429 Too Many Requests` con cabecera `Retry-After`:

| Endpoint | Límite por IP | Ventana | Protección adicional |
| :--- | :---: | :---: | :--- |
| `POST /api/v1/auth/login` | 15 intentos | 15 min | Respuesta genérica sin revelar si el correo existe |
| `POST /api/v1/auth/codigo/solicitar` | 8 solicitudes | 15 min | Máximo 3 códigos cada 15 min por correo en BD |
| `POST /api/v1/auth/codigo/verificar` | 10 intentos | 15 min | Máximo 5 intentos por código OTP antes de invalidarlo |
| `POST /api/v1/auth/google` | 20 intentos | 15 min | Verificación criptográfica del ID Token contra Google |

---

## 4. Cifrado en Reposo y Secreto Pastoral (RN-06)

- **Algoritmo:** `AES-256-GCM` autenticado (`Aes256GcmCipherService`) con vector de inicialización (**IV**) aleatorio de 12 bytes por cada nota y etiqueta de autenticación (**authTag** de 16 bytes) para detectar manipulaciones.
- **Clave maestra:** Leída exclusivamente desde la variable de entorno `ENCRYPTION_MASTER_KEY` (clave hexadecimal de 64 caracteres / 32 bytes), validada al iniciar la aplicación.
- **Propiedad exclusiva, compartición granular y ACL revocable:**
  - Ni siquiera otro `ADMIN_PASTOR` técnico puede leer una nota confidencial si no es su autor o destinatario explícito.
  - **Destinatarios habilitados:** Únicamente cuentas activas con rol `ADMIN_PASTOR` o `LIDER_MINISTERIO` dentro de la misma congregación.
  - **Solo lectura estricta:** Un destinatario nunca puede editar, archivar ni re-compartir de forma transitiva las notas que recibió.
  - **Alcances auditados (`ReglaComparticionConsejeria`):** El autor puede compartir de forma `INDIVIDUAL`, por `PERSONA` (con opción explícita *"Incluir futuras notas mías sobre esta persona"*) o por `LOTE_FILTRO` (conjunto filtrado de notas activas).
  - **Compromiso de secreto pastoral obligatorio:** Antes de descifrar por primera vez una nota o regla compartida, el destinatario debe aceptar explícitamente el compromiso de confidencialidad (`POST /api/v1/notas-confidenciales/aceptar-confidencialidad`), evento registrado con fecha en auditoría.
  - **Revocación inmediata:** Tanto el autor como un `ADMIN_PASTOR` (en función de auditoría y gobierno) pueden revocar de inmediato una regla o acceso (`activo = false` + `fechaRevocacion`).
- **Auditoría ciega e inmutable:** Cada creación, lectura, otorgamiento, aceptación de confidencialidad, archivado/desarchivado o revocación registra una entrada en `auditoria_acceso_confidencial` sin almacenar nunca el texto desencriptado.
- **Cero fugas en navegador y móvil:** Todo endpoint de Consejería responde con `Cache-Control: no-store, no-cache, must-revalidate, private`, `Pragma: no-cache` y `Expires: 0`. El Service Worker (`apps/web/public/sw.js`), el cliente HTTP web (`cache: "no-store"`) y el cliente móvil excluyen explícitamente las rutas de Consejería. El contenido y filtros viven solo en memoria de React y se limpian al desmontar la vista; jamás se guardan en `localStorage`, `sessionStorage`, `IndexedDB`, `expo-secure-store`, reportes ni búsqueda global.

---

## 5. Protección contra Inyección SQL, XSS y Archivos Maliciosos

- **Inyección SQL:** Todas las consultas ORM usan Prisma con parámetros enlazados. Las consultas nativas de búsqueda difusa (`unaccent` + `pg_trgm`) y agenda utilizan exclusivamente tagged templates parametrizados (`prisma.$queryRaw\`...\``), nunca concatenación de strings SQL (`$queryRawUnsafe`).
- **Validación de entrada estricta:** Todos los DTOs de entrada son validados mediante esquemas **Zod** compartidos en `packages/contracts`. El tamaño máximo del cuerpo JSON/URL-encoded está limitado a `1 MB`.
- **Protección contra Webshells y cargas maliciosas:**
  - Los logos de ministerios se procesan y validan estrictamente por formato real de imagen (**magic bytes** PNG/JPEG/WebP), tamaño máximo y MIME permitido; se rechazan scripts, SVG con código embebido o binarios ejecutables disfrazados de imagen.
  - La importación masiva desde Excel/CSV se parsea en el navegador y envía a la API únicamente un lote JSON validado por Zod (`ImportarPersonasLoteSchema`, máximo 500 filas por lote), eliminando el riesgo de ataques de descompresión/parsing de binarios en el servidor.

---

## 6. Seguridad de Transporte, Cabeceras HTTP y Producción

- **HTTPS forzado:** En producción (`NODE_ENV=production` o `FORCE_HTTPS=true`), cualquier solicitud HTTP no local es redirigida con `301` a `HTTPS`.
- **Cabeceras OWASP (API y Web):**
  - `Strict-Transport-Security: max-age=63072000; includeSubDomains; preload`
  - `X-Content-Type-Options: nosniff`
  - `X-Frame-Options: DENY` (API) / `SAMEORIGIN` (Web)
  - `Referrer-Policy: strict-origin-when-cross-origin`
  - `Permissions-Policy: camera=(), microphone=(), geolocation=()`
  - Cabecera `X-Powered-By` eliminada en NestJS y Next.js.
- **Swagger desactivado en producción:** `/api/docs` permanece cerrado cuando `NODE_ENV=production` (salvo `ENABLE_SWAGGER=true` explícito).
- **CORS restringido:** En producción `CORS_ORIGIN` debe apuntar únicamente a los orígenes autorizados del frontend (por ej. `https://tu-sami.vercel.app`).
## 7. Auditoría Avanzada, Rollback Exclusivo Super-Admin y Aislamiento RN-06 (`v1.7.1`)

- **Autorización estricta:** `POST /api/v1/admin/auditoria/:id/revertir` exige `JwtAuthGuard + IglesiaActivaGuard + SuperAdminGuard` (`usuario.esSuperAdmin === true`). Cualquier usuario sin ese flag recibe `403 Forbidden`.
- **Contrato validado por Zod (`@sami/contracts`):** requiere `{ motivo: z.string().trim().min(5, "Ingresá una justificación de al menos 5 caracteres") }`.
- **Whitelist explícita (`RevertirAuditoriaStrategy`):** solo se permiten reversiones registradas para tipos de evento soportados (`PERSONA_ACTUALIZADA`, `PERSONA_ESTADO_CAMBIADO`, `PERSONA_ELIMINADA_LOGICA`, `USUARIO_ROL_ACTUALIZADO`, `USUARIO_ESTADO_ACTUALIZADO`, etc.).
- **Compatibilidad con eventos históricos:** `GET /api/v1/admin/auditoria` calcula `puedeRevertirse` y `cambiosInversos` tanto para eventos nuevos (`reversible: true` con `snapshotAntes`) como para eventos históricos reconstruibles desde `metadata.antes` o `metadata.cambios`/`metadata.diff` (`[{ campo, antes, despues }]`).
- **Atomicidad e idempotencia:** la restauración y la marca del registro (`revertido = true`, `revertidoEn`, `revertidoPorUsuarioId`, `eventoReversionId`) más la creación del nuevo evento `EVENTO_REVERTIDO` (con la justificación `motivo` y `eventoOriginalId`) se ejecutan dentro de una misma transacción Prisma (`prisma.$transaction`). Se bloquea con `400` la **doble reversión** y cualquier cambio que deje a la iglesia sin un `ADMIN_PASTOR`/Super-Admin activo.
- **UI con justificación obligatoria:** en `/admin/auditoria` (Desktop y Mobile), `Revertir cambio` muestra una tabla humana `Campo | Valor actual → Valor a restaurar` y exige justificación escrita antes de confirmar el rollback.
- **Aislamiento total de RN-06:** `esContenidoRn06` y `sanitizarSnapshotAuditoria` impiden que `NotaPastoralConfidencial`, `AccesoCompartidoNota`, `AuditoriaAccesoConfidencial` o datos de disciplina sensible entren a `AuditoriaSistema`, notificaciones, diffs o rollbacks.

---

## 8. SSO Interno y Retiro del Puente S2S Legacy (Fase 5B)

- **Puente S2S legacy retirado:** Tras completarse la convergencia Variante C.1 y el cutover en producción, el módulo `integracion-saac` (`/api/v1/integracion/saac/*`, `X-Ecosistema-Key`, `ECOSISTEMA_API_KEY` y `SAAC_API_URL`) fue **eliminado definitivamente en Fase 5B**.
- **Tickets SSO internos (`apps/web` → `apps/saac`):** `POST /api/v1/auth/sso-ticket` (autenticado con JWT) emite un ticket efímero de **60 segundos** y **un solo uso** en `SsoTicketService`. `POST /api/v1/auth/sso-exchange` (público, con rate limit) consume el ticket atómicamente antes de emitir la sesión estándar de SAMI; `apps/saac` deduplica el canje en vuelo por `ticket` para compatibilidad con React StrictMode.
- **Sin exposición de secretos:** ninguna respuesta de autenticación o SSO expone `passwordHash`, `ENCRYPTION_MASTER_KEY` ni datos de la bóveda **RN-06**.

---

## 9. Seguridad del Bounded Context `campamentos` (SAMI v2.0.0 — [ADR-005](./adr/005-convergencia-ecosistema-v2.md))

- **Aislamiento de colaboradores externos (`SOLO_CAMPAMENTO`):** `IglesiaActivaGuard` rechaza inmediatamente con `403 Forbidden` a cualquier usuario con `estadoVinculacion === "SOLO_CAMPAMENTO"` en todas las rutas del Core de SAMI, impidiendo lectura o escritura congregacional.
- **Autorización por campamento y anti-IDOR (`CampamentoAccesoGuard` + `@RolesCampamento`):**
  - Verifica que el `:campamentoId` exista; si no existe o pertenece a otra iglesia no autorizada, responde `403 Forbidden` neutro sin enumerar recursos.
  - Concede acceso directo solo a `ADMIN_PASTOR` o `esSuperAdmin` activos de la iglesia dueña del campamento (`ACTIVO_EN_IGLESIA`).
  - Para colaboradores internos/externos exige un registro activo en `camp_equipos_staff` para ese `:campamentoId` y que `rolCampamento` figure en los roles declarados por `@RolesCampamento(...)` (por ejemplo, `COCINA` recibe `403` ante endpoints de `TESORERO`).
- **Aislamiento inviolable RN-06:** `campamentos` y `ICampamentosUnitOfWork` no importan ni referencian `INotaPastoralRepository`, `NotaPastoralConfidencial`, `AccesoCompartidoNota` ni `AuditoriaAccesoConfidencial`.

---

## 10. Monitor de Almacenamiento Exclusivo Super-Admin (Fase 10)

- **Acceso restringido:** `GET /api/v1/admin/auditoria/storage` y `DELETE /api/v1/admin/auditoria/storage/archivo` exigen `SuperAdminGuard` + `@SoloSuperAdmin()` (`esSuperAdmin === true`). La pestaña `Almacenamiento` en `/admin/auditoria` solo se renderiza para Super-Admins.
- **Cero exposición de secretos:** `SUPABASE_SERVICE_ROLE_KEY` permanece exclusivamente en `apps/api` dentro de `SupabaseStorageMetricsAdapter` (jamás se devuelve al cliente ni se incluye en logs o errores).
- **Eliminación segura solo de huérfanos:** el borrado exige verificar que el objeto no esté referenciado por ningún `Material` ni `Usuario.avatarUrl`, requiere `motivo` obligatorio (`>= 5` caracteres) y registra el evento `STORAGE_ARCHIVO_HUERFANO_ELIMINADO` en `AuditoriaSistema`.
- **Aislamiento RN-06:** el monitor jamás consulta `notas_pastorales_confidenciales` ni adjuntos pastorales privados.

---

## 11. Seguridad de Mapa del Predio y Clonado de Estructura (`v2.6.0` — Pasada A)

- **Validación de imágenes por magic bytes:** `POST /api/v1/campamentos/:campamentoId/mapa/imagen` (campo `archivo`, máx. **8 MB**) valida estrictamente la firma binaria real (`PNG`, `JPEG`, `WebP`) y rechaza explícitamente archivos `SVG`, `XML`, `HTML`, scripts o binarios disfrazados.
- **Matriz RBAC + Anti-IDOR (`CampamentoAccesoGuard`):**
  - `GET /mapa`: lectura permitida para cualquier rol activo del campamento (o `ADMIN_PASTOR`/`esSuperAdmin`).
  - `POST/DELETE /mapa/imagen` y `POST/PATCH/DELETE /mapa/pines`: restringidos a `@RolesCampamento("ADMIN_CAMPAMENTO", "LOGISTICA")` (un usuario `COCINA` recibe `403`).
  - `POST /campamentos/:campamentoId/clonar`: restringido a `@RolesCampamento("ADMIN_CAMPAMENTO")` con acceso al campamento origen.
- **Aislamiento del clonado y prevención de fuga de datos:** el caso de uso `ClonarEstructuraCampamentoUseCase` **jamás** clona `camp_inscripciones`, `camp_pagos`, `camp_movimientos_caja`, `camp_pasajeros_vehiculos`, `camp_invitaciones_externas` ni `legacySaacId`. El mapa del predio se duplica como copia física independiente en Storage.
- **Prevención de path traversal en modo local:** `CampamentosMapaLocalController` valida `fileName` contra `/^mapa-\d+\.(png|jpg|webp)$/` y confina las rutas dentro de `LOCAL_MAPAS_ROOT`.
- **Exclusión estricta de RN-06 en caché SWR del cliente (`apps/web`, Fase 13):** Ninguna ruta ni clave de `@tanstack/react-query` relacionada con `consejeria`, `notas-confidenciales`, `procesos-pastorales`, `disciplina` o `auditoria-confidencial` puede almacenarse en caché ni pre-cargarse por hover (`prefetchRutaSami` corta de inmediato si `isRn06Route(href)` es verdadero). Además, `clearSamiQueryClient(queryClient)` ejecuta `queryClient.clear()` + `invalidatePersonasCache()` en todo cierre de sesión, respuesta `401` o cambio de usuario/iglesia.
- **Whitelist de íconos y colores en pines personalizados (`camp_mapa_pines`, Fase 13):** `iconoPersonalizado` solo acepta identificadores de la lista cerrada `ICONOS_PIN_MAPA_PERMITIDOS` (33 íconos Lucide) y `colorHex` se valida estrictamente contra `/^#[0-9A-Fa-f]{6}$/`. `PATCH /api/v1/campamentos/:campamentoId/mapa/lienzo` exige `@RolesCampamento("ADMIN_CAMPAMENTO", "LOGISTICA")`.
- **Presencia en tiempo real exclusiva Super-Admin y blindaje RN-06 (Fase 14):**
  - `POST /api/v1/auth/heartbeat` valida con `HeartbeatSchema` (`.strict()`) aceptando únicamente `{ app?: "SAMI" | "SAAC" }`. Rechaza cualquier campo extra (`pathname`, `url`, IDs de persona/consejería) y **jamás** registra ni persiste rutas visitadas.
  - `GET /api/v1/admin/presencia/activos` está protegido estrictamente por `JwtAuthGuard + IglesiaActivaGuard + SuperAdminGuard` (`@SoloSuperAdmin()`). Cualquier usuario no Super-Admin recibe `403 Forbidden`.
  - El enriquecimiento `{ enLinea, lastSeenAt, appActiva }` en `GET /api/v1/iglesias/invitaciones` se emite **únicamente** cuando `usuario.esSuperAdmin === true`.

---

## 12. Seguridad en Turnos de Servidores y Alertas por Ausencias Consecutivas (`v2.9.0` — Fase 15)

- **Anti-IDOR en respuesta de turnos:** `PATCH /api/v1/agenda/mis-turnos/:turnoId/respuesta` verifica estrictamente `usuario.personaId === turno.personaId` en servidor. Cualquier intento de confirmar o rechazar el turno de otra persona devuelve `403 Forbidden`.
- **Exclusión silenciosa de `enDisciplina` y `eliminado`:** tanto `TurnosReunionService` (listado, copia desde reunión anterior y asignación manual) como `AlertasAusenciasService` omiten silenciosamente a personas eliminadas o en disciplina pastoral. Si se intenta asignar manualmente a una persona no elegible, el backend devuelve un `400 Bad Request` con mensaje neutro (`"La persona seleccionada no está disponible para ser asignada a este turno."`) sin revelar jamás el estado de disciplina.
- **Aislamiento de contexto (`IglesiaActivaGuard`):** todos los endpoints de `/api/v1/agenda/*`, `/api/v1/alertas-ausencias/*` e `/api/v1/iglesias/configuracion/ausencias` bloquean con `403 Forbidden` a cuentas `SOLO_CAMPAMENTO` o sin iglesia activa.
- **Autorización por ámbito y rol:**
  - `PATCH /api/v1/iglesias/configuracion/ausencias` está restringido exclusivamente a `ADMIN_PASTOR`.
  - Gestión de turnos en reuniones ministeriales requiere `ADMIN_PASTOR` / `ADMIN_SISTEMA` / `PASTOR_ANCIANO` / `Super-Admin`, o `LIDER_MINISTERIO` con permiso `GESTION` sobre el ministerio de la reunión.
  - Consulta y gestión de alertas de ausencias valida estrictamente pertenencia del `ambitoId` al alcance del usuario (sin enumeración cross-tenant).
- **Aislamiento RN-06:** ni los turnos ni las alertas por ausencias consultan, almacenan en caché SWR ni registran datos de `NotaPastoralConfidencial`, `AccesoCompartidoNota` ni `AuditoriaAccesoConfidencial`. El registro de contacto opcional crea únicamente una entrada operativa **RN-04** (`SeguimientoOperativo`, tipo `CONTACTO_PASTORAL`) dentro de la misma transacción atómica.

### 12.1 Matriz de Edición por Ministerio y Delegación Puntual (`v2.10.0`–`v2.10.1` — Fases 16 y 16B)

| Acción | `ADMIN_PASTOR` / `Super-Admin` | Líder/Encargado del ministerio dueño | Siervo con `puedeGestionarTurnos = true` | Siervo sin delegación |
| :--- | :---: | :---: | :---: | :---: |
| Crear / eliminar grupos de tareas y suscribir a rutinas fijas | Sí | No (`403`) | No (`403`) | No (`403`) |
| Editar nombre, cupo y orden de tareas de la plantilla | Sí | Solo de su ministerio | No (`403`) | No (`403`) |
| Personalizar tareas activas y `cupoMaximoOverride` por rutina fija | Sí | Solo de su ministerio (`403` en otros) | No (`403`) | No (`403`) |
| Asignar / quitar / copiar turnos de un grupo | Todos | Solo su ministerio (`403` en otros) | Solo su ministerio (`403` en otros) | No (`403`) |
| Delegar / quitar `puedeGestionarTurnos` a otro siervo | Sí | Solo su ministerio | No (`403`) | No (`403`) |
| Ver cobertura de la reunión completa | Sí | Sí | Sí | Sí |

> **Reglas de integridad:**
> - Si el actor está marcado `enDisciplina` o `eliminado` (y no es admin pastoral), `PermisoGestionTurnoPolicy` deniega automáticamente la edición de turnos, plantillas y configuraciones por rutina.
> - **Anti-IDOR en personalización por rutina (`PUT /api/v1/agenda/cronogramas/:cronogramaId/grupos-turnos/:grupoId/tareas-config`):** el servidor verifica pertenencia a la iglesia activa y valida que cada `tareaPlantillaId` pertenezca estrictamente al `grupoId` indicado (`400 Bad Request` si no coincide).
> - **Proyección unificada de ministerio (`GET /api/v1/ministerios/:id/turnos-resumen`, `v2.11.0`):** protegida por `JwtAuthGuard + IglesiaActivaGuard` y verificación explícita de acceso al portal vía `PermisosMinisterioService.resolverAlcanceUsuario` (`403 Forbidden` si no puede ver el ministerio). Las personas marcadas `enDisciplina` o `eliminado` se omiten silenciosamente tanto de los puestos en `eventos[]` como de `cargaPorPersona[]`. El flag `puedeGestionarTurnos` devuelto al cliente se calcula exclusivamente con `PermisoGestionTurnoPolicy`, y las mutaciones siguen validándose en servidor. Aislamiento total respecto a **RN-06**.

## 13. Seguridad del Cancionero Congregacional y Setlists (`v2.12.0` — Fase 17)

- **Aislamiento de contexto (`IglesiaActivaGuard`):** todos los endpoints `/api/v1/canciones/*` y `/api/v1/agenda/**/canciones*` bloquean con `403 Forbidden` a cuentas `SOLO_CAMPAMENTO` o sin iglesia activa (`SIN_IGLESIA`).
- **RBAC de lectura y escritura:** la lectura del repertorio y de los setlists está habilitada para todo usuario activo de la iglesia. Las mutaciones (crear, editar, eliminar lógico, importar por lote y modificar setlists) requieren `esSuperAdmin`, `ADMIN_PASTOR`, `ADMIN_SISTEMA`, `PASTOR_ANCIANO`, `LIDER_MINISTERIO` (sin disciplina ni baja) o `SERVIDOR` con delegación activa `puedeGestionarTurnos = true` en al menos un ministerio; el resto recibe `403 Forbidden`.
- **SQL seguro y sin `$queryRawUnsafe`:** la búsqueda difusa con `public.immutable_unaccent` y `similarity(...)` (`pg_trgm`) utiliza exclusivamente `Prisma.sql` parametrizado.
- **Sanitización de URLs y preservación de datos:** `urlYoutube` y `urlSpotify` aceptan únicamente `http://` o `https://` válidos (rechazando `javascript:` / `data:`) y los enlaces externos en el lector usan `rel="noopener noreferrer"`. La importación masiva (`POST /api/v1/canciones/importar-lote`, máx. `100` ítems por lote) **jamás sobrescribe `letraConAcordes` ni `tonalidadBase`** existentes.
- **Aislamiento RN-06 y auditoría:** las tablas `canciones` y `reunion_canciones` no referencian ni indexan notas confidenciales ni disciplina. Creación, edición, baja lógica e importaciones masivas se auditan en `AuditoriaSistema` (`modulo: "CANCIONERO"`).
- **Exportación PDF/ZIP segura (`v2.13.0` — Fase 18):**
  - Todos los endpoints `/exportar-pdf` exigen `JwtAuthGuard + IglesiaActivaGuard` (`403 Forbidden` para `SOLO_CAMPAMENTO` y `SIN_IGLESIA`).
  - **Anti-Path Traversal en `logoId`:** validación contra la whitelist cerrada `CANCIONERO_PDF_LOGO_IDS`; cualquier valor externo o con `/`, `\` o `..` se rechaza con `400 Bad Request`.
  - **Sanitización de nombres en ZIP y `Content-Disposition`:** se eliminan `/`, `\`, `..`, caracteres de control y reservaciones Windows (`:*?"<>|`) antes de escribir encabezados HTTP o entradas PKZIP.

## 14. Seguridad del Centro de Notificaciones Híbrido (`v2.14.0` — Fase 19)

- **Aislamiento de contexto (`IglesiaActivaGuard`):** todos los endpoints `/api/v1/notificaciones/*` exigen `JwtAuthGuard + IglesiaActivaGuard`, bloqueando con `403 Forbidden` a cuentas `SOLO_CAMPAMENTO` o `SIN_IGLESIA`.
- **Anti-IDOR estricto:** `GET /bandeja`, `PATCH /:id/leer`, `POST /leer-todas` y `DELETE /:id` filtran siempre por `destinatarioUsuarioId === req.user.userId && iglesiaId === req.user.iglesiaId && archivadaEn === null`. Intentar marcar o archivar una notificación ajena devuelve `404 Not Found`.
- **RBAC exclusivo en mensajería manual:** `POST /api/v1/notificaciones/enviar` está protegido con `@Roles(RolSistema.ADMIN_PASTOR)` (y validación defensiva en servicio). `LIDER_MINISTERIO`, `SERVIDOR` y cualquier otro rol reciben `403 Forbidden`. Cada envío registra `NOTIFICACION_PASTORAL_ENVIADA` en `AuditoriaSistema` (solo alcance y cantidad de destinatarios).
- **Validación de `enlaceRuta` (Anti-Open Redirect / Anti-RN-06):** validada en dominio (`esRutaInternaSegura`) y Zod (`EnlaceRutaInternaSeguraSchema`) aceptando únicamente rutas relativas que cumplan `/^\/[a-zA-Z0-9\-_/?=&%#]*$/`, rechazando `//`, `..`, `\\`, `http:`, `https:`, `javascript:`, `data:` y rutas de la bóveda RN-06 (`/consejeria`, `/notas-confidenciales`, `/procesos-pastorales`). En el modal `EnviarAvisoPastoralModal` se ofrece únicamente un selector guiado cerrado.
- **Aislamiento absoluto RN-06:** ninguna estrategia (`TurnosUsuarioPendientesStrategy`, `AsistenciaCelulaLiderStrategy`, `ReunionesProximasStrategy`) ni notificación consulta `NotaPastoralConfidencial`, `AccesoCompartidoNota` ni expone el flag `enDisciplina`. Si la persona vinculada está `enDisciplina` o `eliminado`, se excluye silenciosamente de alertas operativas y envíos por ministerio.

## 15. Seguridad del Plan de Lectura Anual Personal (`v2.15.0` — Fase 20)

- **Aislamiento de contexto (`IglesiaActivaGuard`):** todos los endpoints `/api/v1/plan-lectura/*` exigen `JwtAuthGuard + IglesiaActivaGuard`, bloqueando con `403 Forbidden` a cuentas `SOLO_CAMPAMENTO` o `SIN_IGLESIA`.
- **Anti-IDOR estricto:** `usuarioId` proviene exclusivamente del JWT (`req.user.userId`); ningún endpoint acepta `usuarioId` por body ni query params. Ningún usuario puede leer ni modificar el progreso o preferencias de recordatorio de otra persona.
- **Privacidad y aislamiento RN-06:** el plan de lectura es estrictamente personal y no se expone en vistas pastorales ni rankings. No escribe ni referencia `AuditoriaSistema`, `NotaPastoralConfidencial`, `AccesoCompartidoNota` ni disciplina pastoral.
- **Recordatorios Push seguros (`PlanLecturaRecordatorioCron`):** el cron horario evalúa únicamente usuarios con `recordatorioActivo = true` y `horaRecordatorio` coincidente en `America/Argentina/Cordoba`, omitiendo a quienes ya completaron `3/3` o ya recibieron aviso ese día (`ultimoEnvioFecha`). Los mensajes listan exclusivamente las referencias bíblicas pendientes sin exponer datos personales sensibles.

## 16. Seguridad del Portal de Miembros y Hardening RBAC (`v2.17.0` — Fase 21)

- **Desbloqueo condicionado de `RolSistema.MIEMBRO`:** `Usuario.verificarAccesoSistema()` y `Usuario.puedeIniciarSesion()` permiten iniciar sesión a `MIEMBRO` **únicamente** cuando `activo === true && estadoVinculacion === "ACTIVO_EN_IGLESIA"`. Cuentas inactivas o `SIN_IGLESIA` reciben rechazo inmediato.
- **Defensa en profundidad (`ROLES_INTERNOS_SAMI`):** todos los controladores internos/pastorales (`personas`, `familias`, `ministerios`, `celulas` incluido `:id/materiales`, `notas-confidenciales` y procesos, `reportes`, `busqueda`, `admin`, `admin/notificaciones`, `alertas-ausencias`, `plantillas-turnos`, gestión de `agenda` y `turnos-agenda`, `iglesias/configuracion/ausencias`, `iglesias/mi-alcance`, `materiales/eventos-disponibles`, escrituras de `canciones` y `/api/v1/portal/admin/*`) responden **`403 Forbidden`** a un JWT con `rol === "MIEMBRO"`.
- **Alcance público forzado en servidor (Biblioteca y Agenda):**
  - En `GET /api/v1/biblioteca`, `GET /api/v1/biblioteca/materiales`, `GET /api/v1/materiales`, `GET /api/v1/series-material` y `GET /api/v1/materiales/:id/descarga`, cuando `rol === MIEMBRO` se fuerza en servidor `esPublicoIglesia === true && soloLideres === false` (ignorando filtros por ministerio/célula privada) y se deniega con `403` cualquier intento de descarga de material interno.
  - `/api/v1/portal/inicio` y `/api/v1/portal/agenda` proyectan únicamente actividades con `visibilidad === "PUBLICO_CONGREGACION"`, sin notas internas, actas, asistentes ni turnos ajenos.
  - `GET /api/v1/notificaciones/bandeja` omite estrategias de células y reuniones internas para `MIEMBRO`, conservando solo sus turnos propios y avisos persistidos dirigidos a su usuario.
- **Aislamiento de contexto (`SOLO_CAMPAMENTO`) y RN-06:** `IglesiaActivaGuard` bloquea con `403 Forbidden` a cuentas `SOLO_CAMPAMENTO` en `/api/v1/portal/*`. `MIEMBRO` nunca accede a consejería ni recibe `enDisciplina`; si su persona vinculada está `enDisciplina` o `eliminado`, `misTurnos` devuelve `[]`.
- **Anti-Open Redirect y validación estricta `https://`:**
  - `?returnTo=` en `/biblioteca/cancionero/[id]` y `enlaceRuta` en `anuncios_iglesia` se validan con `esRutaInternaSegura` / `EnlaceRutaInternaSeguraSchema` (rechazando URLs externas, `//`, `..`, `\` y rutas RN-06).
  - `mapaUrl` en `iglesias.info_portal_json` se valida en dominio (`esUrlExternaSegura`), contratos (`validarUrlHttpsSegura`) y servicio (`PortalService`) aceptando únicamente URLs `https://` válidas (rechazando `http://`, `javascript:` y `data:`).
  - Los endpoints de gestión `/api/v1/portal/admin/*` exigen `@Roles(ADMIN_PASTOR, ADMIN_SISTEMA, PASTOR_ANCIANO)` y registran alta/edición/baja en `AuditoriaSistema` (`modulo: "Portal"`).

## 17. Seguridad del Portal Avanzado, Imágenes de Anuncios y Acompañamiento Pastoral RN-06 (`v2.18.0` — Fase 22)

- **Solicitudes de Acompañamiento Pastoral (RN-06):**
  - El campo `mensaje` se cifra en reposo con `AES-256-GCM` (`Aes256GcmCipherService`); el historial propio del miembro (`GET /api/v1/portal/acompanamiento/mis-solicitudes`) jamás devuelve el contenido ni datos de otros solicitantes.
  - La bandeja pastoral (`GET /api/v1/acompanamiento-pastoral`, `PATCH /:id/estado`) está restringida estrictamente a `ADMIN_PASTOR`, `esAncianoOPastor === true` o `esSuperAdmin === true` (`403 Forbidden` al resto y a `SOLO_CAMPAMENTO`).
  - Todas las respuestas llevan `Cache-Control: no-store, no-cache, must-revalidate, private`, `Pragma: no-cache`, `Expires: 0`. Están excluidas de `http-client.ts`, `sami-query-client.ts` y `sw.js`, y en `ConsejeriaView` viven únicamente en `useState` limpiándose al desmontar.
  - Las notificaciones internas y Web Push al equipo pastoral son **estrictamente neutras** (sin texto de `mensaje`, motivo ni tipo sensible). Nunca se registra `mensaje` en `AuditoriaSistema`.
- **Contactos vinculados sin fuga de disciplina:** si la persona vinculada está eliminada o `enDisciplina === true`, se omite silenciosamente de la vista pública `/portal/info` y en `/portal/admin/contactos` se marca únicamente con `requiereRevision: true` sin revelar jamás el motivo ni el estado de disciplina.
- **Carga segura de imágenes de anuncios (`AnuncioImagenStorageAdapter`):** validación estricta de **magic bytes** reales (solo PNG, JPEG y WebP, máximo `5 MB`), rechazando SVG, HTML, XML y binarios disfrazados. Los nombres de archivo se generan con `crypto.randomUUID()` y el endpoint local de desarrollo valida estrictamente el formato de `anuncioId` y `fileName` contra path traversal.
- **CTAs y enlaces seguros:** `LINK_EXTERNO` solo acepta `https://` (`validarUrlHttpsSegura`), `RUTA_INTERNA` se valida con `EnlaceRutaInternaSeguraSchema` (bloqueando rutas RN-06) y `WHATSAPP` normaliza dígitos o exige `https://wa.me/` / `https://api.whatsapp.com/`.
