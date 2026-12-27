# Reglas de Logueo, Sesiones e Identidad

> **Ámbito:** Módulo de Autenticación, Vinculación Congregacional, SSO Ecosistema e Invitaciones de SAMI `v1.7.0`  
> **Última actualización:** Diciembre 2026

Este documento especifica cómo ingresan las personas a SAMI, cómo se validan sus credenciales, cuánto dura una sesión y cómo funciona el aislamiento entre cuentas nuevas y la iglesia real.

---

## 1. Métodos de Acceso Soportados

SAMI admite tres flujos de autenticación unificados bajo `/api/v1/auth`:

### 1.1 Inicio de sesión tradicional (Correo y Contraseña)
- **Endpoint:** `POST /api/v1/auth/login`
- **Validaciones:**
  - El correo se normaliza en minúsculas y sin espacios.
  - La contraseña se verifica contra el hash almacenado mediante **bcrypt** (`BcryptPasswordHasher`). Jamás se guarda ni se registra en texto plano.
  - Si las credenciales son incorrectas, el sistema responde `401 Unauthorized` con mensaje genérico: *"El correo o la contraseña ingresados no son correctos"*.
- **Restricciones de estado:**
  - Si `usuario.activo === false`, el ingreso es bloqueado (`UsuarioInactivoError`).
  - Si el rol del usuario es `MIEMBRO` (sin acceso habilitado en el portal de gestión), el ingreso es bloqueado con mensaje claro en español.

### 1.2 Acceso con Google (OAuth 2.0 / ID Token)
- **Endpoint:** `POST /api/v1/auth/google`
- **Flujo:**
  1. El navegador autentica mediante Google Identity Services usando `NEXT_PUBLIC_GOOGLE_CLIENT_ID`.
  2. El cliente envía el `idToken` firmado por Google al backend.
  3. El backend verifica el token contra Google (`GoogleIdTokenVerifier`), comprobando audiencia (`GOOGLE_CLIENT_ID`), emisor, firma y correo verificado.
  4. Si el usuario ya existe (por `googleSub` o correo), inicia sesión directamente.
  5. Si es la primera vez que ingresa con Google, se crea automáticamente una cuenta con `proveedorAuth: "GOOGLE"` y `estadoVinculacion: "SIN_IGLESIA"`.

### 1.3 Registro abierto por correo con código OTP de 6 dígitos
- **Paso 1 — Solicitud de código:** `POST /api/v1/auth/codigo/solicitar`
  - Genera un código numérico aleatorio de **6 dígitos** con validez de **15 minutos**.
  - Almacena únicamente el **hash** del código en `codigos_verificacion_email`.
  - Envía el código al correo mediante SMTP (Brevo en producción; consola del servidor en desarrollo local si no hay SMTP).
  - Límite de emisión: máximo **3 códigos cada 15 minutos** por correo (además del rate limit por IP).
- **Paso 2 — Verificación y alta:** `POST /api/v1/auth/codigo/verificar`
  - Valida el código ingresado (máximo **5 intentos fallidos** antes de invalidar el código), crea la cuenta con contraseña hasheada con bcrypt y emite la sesión inicial en estado `SIN_IGLESIA`.

---

## 2. Estados de Vinculación y Modo Demostración

Toda cuenta en SAMI se encuentra en uno de estos dos estados reflejados en su JWT:

| Estado | `iglesiaId` | Qué puede hacer el usuario |
| :--- | :---: | :--- |
| **`SIN_IGLESIA`** | `null` | Ingresa al **Modo Tutorial / Demostración** con datos ficticios locales para explorar la interfaz. **`IglesiaActivaGuard` bloquea con `403` cualquier acceso a la base de datos real.** |
| **`SOLO_CAMPAMENTO`** | ID válido | Colaborador externo invitado exclusivamente a uno o más campamentos en **`apps/saac`**. En **`apps/web`** se muestra una pantalla limpia de redirección hacia SAAC (sin loops `403`); **`IglesiaActivaGuard` bloquea con `403` todo acceso al Core de SAMI y bóveda RN-06**. En `apps/saac` se oculta el botón *"Volver a SAMI"*. |
| **`ACTIVO_EN_IGLESIA`** | ID válido | Opera normalmente sobre los datos de su congregación según su `RolSistema` y permisos de ministerio asignados, además de los campamentos habilitados. |

### Cómo pasar de `SIN_IGLESIA` a `ACTIVO_EN_IGLESIA`
1. **Por Invitación oficial (flujo habitual):**
   - Un `ADMIN_PASTOR` genera una invitación desde `/usuarios` indicando el correo, el rol (`SERVIDOR`, `LIDER_MINISTERIO` o `ADMIN_PASTOR`) y opcionalmente la `Persona` vinculada.
   - Se genera un token único con fecha de expiración y se envía el enlace/código por correo.
   - El usuario invitado acepta la invitación (`POST /api/v1/iglesias/invitaciones/aceptar`), su cuenta queda vinculada a la iglesia y recibe un nuevo JWT activo.
2. **Inicialización de nueva congregación:**
   - Un usuario sin iglesia puede inicializar un nuevo espacio congregacional (`POST /api/v1/iglesias/inicializar`), quedando como primer `ADMIN_PASTOR` de esa nueva iglesia.

---

## 3. Ciclo de Vida de la Sesión y Tokens JWT

- **Formato:** JWT firmado con `JWT_SECRET` (access token) y `JWT_REFRESH_SECRET` (refresh token).
- **Claims incluidos en el `JwtPayload`:**
  - `sub` (ID del usuario)
  - `email`
  - `rol` (`ADMIN_PASTOR` | `LIDER_MINISTERIO` | `SERVIDOR` | `MIEMBRO`)
  - `personaId` (nullable)
  - `iglesiaId` (nullable)
  - `estadoVinculacion` (`SIN_IGLESIA` | `ACTIVO_EN_IGLESIA`)
  - `tipo` (`access` | `refresh`)
- **Duración por defecto (optimizada para uso pastoral continuo):**
  - **Access Token:** **7 días** (`JWT_ACCESS_EXPIRES_IN_SECONDS=604800`), evitando cierres bruscos en medio de reuniones o tareas administrativas.
  - **Refresh Token:** **30 días** (`JWT_REFRESH_EXPIRES_IN_SECONDS=2592000`).
- **Expiración o revocación:**
  - Si un token expira o la API responde `401 Unauthorized`, el cliente limpia la sesión y redirige suavemente a `/login` con el aviso: *"Tu sesión venció. Por favor, volvé a iniciar sesión."*
  - Si un administrador desactiva a un usuario (`activo = false`), su cuenta queda inhabilitada para operar.

---

## 4. Administración de Credenciales y Contraseñas

Desde la sección **Usuarios (`/usuarios`)**, un `ADMIN_PASTOR` puede:
- **Activar o desactivar** cualquier usuario (con protección para no auto-desactivarse ni dejar a la congregación sin administradores).
- **Cambiar el rol** del usuario (`SERVIDOR`, `LIDER_MINISTERIO`, `ADMIN_PASTOR`) y su habilitación de consejería (`esAncianoOPastor`).
- **Resetear la contraseña** de un usuario que olvidó su acceso (definiendo una nueva clave segura que se guarda hasheada con bcrypt).
- **Asignar permisos de vista/gestión sobre ministerios** específicos sin necesidad de convertirlo en administrador global.
- **Revocar invitaciones pendientes** antes de que sean aceptadas.

---

## 5. Single Sign-On (SSO) Interno (`apps/web` → `apps/saac`) e Invitaciones Externas
1. **SSO Interno sin `X-Ecosistema-Key` (Variante C.1):**
   - Desde **`UnifiedSideMenu` → Abrir SAAC (Campamentos)** (o desde la pantalla `SOLO_CAMPAMENTO` en `apps/web`), se abre la pestaña de forma **sincrónica** en el click handler (`window.open("", "_blank")`) para evitar el Popup Blocker en iOS Safari / PWA standalone.
   - `apps/web` solicita un ticket efímero a `POST /api/v1/auth/sso-ticket` (protegido por `JwtAuthGuard`, TTL **60 segundos**, un solo uso).
   - Redirige a `${NEXT_PUBLIC_SAAC_URL}/auth/sso?ticket=...`.
   - `apps/saac` canjea el ticket vía `POST /api/v1/auth/sso-exchange` (público, con rate limit), que lo consume de forma atómica y devuelve `{ accessToken, refreshToken, expiresIn, usuario }` con `estadoVinculacion`, `accesoTotalCampamentos` y `campamentosAsignados`. Un segundo intento con el mismo ticket o pasado los 60s devuelve `401`.
2. **Invitaciones Externas de Campamento (`/invitacion/:token`):**
   - Un `ADMIN_CAMPAMENTO` emite el enlace desde **Equipo → Invitaciones externas** (`POST /api/v1/campamentos/:id/invitaciones-externas`) y puede revocar invitaciones pendientes (`DELETE .../:invitacionId`).
   - La ruta pública `/invitacion/:token` consulta `GET /api/v1/campamentos/invitaciones/:token` y acepta con `POST .../aceptar`.
   - Si el correo no existe, crea la cuenta en estado **`SOLO_CAMPAMENTO`** con `rol: MIEMBRO` y la vincula al equipo del campamento; si el correo ya existe en SAMI, **conserva intactos su rol y `estadoVinculacion` previos**.
3. **Service Worker (`sw.js`):** ignora cualquier petición con origen distinto a `self.location.origin` y no cachea rutas `/api/*` ni RN-06. Al cerrar sesión en `apps/saac`, se purga por completo IndexedDB (`saac-v2-db`).

---

## 6. Buenas Prácticas Obligatorias para el Equipo

1. Usar **una cuenta individual por persona**; nunca compartir credenciales entre líderes ni pastores (rompe la trazabilidad RN-04 y el secreto pastoral RN-06).
2. Preferir **Acceso con Google** o contraseñas de al menos 8 caracteres combinando letras y números.
3. Cerrar sesión manualmente (**Salir**) si se utilizó SAMI en una computadora compartida de la iglesia.
4. Desactivar inmediatamente la cuenta de cualquier ex-servidor o líder que deje de cumplir funciones administrativas.
