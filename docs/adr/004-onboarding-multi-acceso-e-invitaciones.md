# ADR-004: Onboarding Multi-Acceso (Google + OTP Email), Modelo Iglesia e Invitaciones

- **Estado:** Aceptada e Implementada
- **Fecha:** 2026-12-10
- **Fase / Bloque:** Fase 4 · Bloque 4D (Cierre de Roadmap)

---

## 1. Contexto y Problema

Hasta la Fase 3, el alta de cuentas en SAMI dependía exclusivamente de que un `ADMIN_PASTOR` creara manualmente cada usuario y contraseña. Para escalar la adopción con usuarios reales (pastores, líderes y servidores de distintas edades) se requiere:

1. **Onboarding sin fricción:** Permitir registrarse libremente con **Google (OAuth 2.0 ID Token)** o con **correo electrónico + código OTP de 6 dígitos**.
2. **Aislamiento estricto por iglesia:** Una cuenta recién creada por autoservicio **nunca** debe poder ver ni modificar los datos reales de *Iglesia Río de Vida* (ni de ninguna congregación) hasta recibir y aceptar una invitación formal o registrar su propia iglesia.
3. **Experiencia de exploración segura:** En lugar de recibir pantallas vacías o errores `403`, un usuario en estado `SIN_IGLESIA` debe poder recorrer el portal en **Modo Demostración Guiado** con datos ficticios locales.

---

## 2. Decisión Arquitectónica

### 2.1 Modelo Multi-Contexto en Dominio (`packages/domain`)
- Se incorpora la entidad pura `Iglesia` (`id`, `nombre`, `localidad`, `activo`).
- Se extiende `Usuario` con:
  - `iglesiaId: string | null`
  - `proveedorAuth: 'LOCAL' | 'GOOGLE'`
  - `googleSub: string | null`
  - `estadoVinculacion: 'SIN_IGLESIA' | 'ACTIVO_EN_IGLESIA'`
- Se incorporan `InvitacionIglesia` (token único, rol asignado, persona opcional, expiración de 7 días, estados `PENDIENTE | ACEPTADA | REVOCADA | EXPIRADA`) y `CodigoVerificacionEmail` (hash del OTP de 6 dígitos, vencimiento de 15 minutos, máximo 5 intentos y rate-limit de 3 solicitudes cada 15 minutos).

### 2.2 Frontera de Seguridad (`IglesiaActivaGuard`)
Todos los controladores operativos (`/personas`, `/ministerios`, `/seguimientos`, `/notas-confidenciales`, `/reportes`, `/busqueda`, `/dashboard`) quedan protegidos con `IglesiaActivaGuard`. Cualquier JWT con `estadoVinculacion === 'SIN_IGLESIA'` o `iglesiaId === null` recibe inmediatamente `403 Forbidden` en español claro, garantizando defensa en profundidad incluso ante llamadas directas a la API.

### 2.3 Flujo de Secuencia (OTP / Google -> Demo Mode -> Vinculación)

```mermaid
sequenceDiagram
    actor U as Usuario Nuevo
    participant W as Portal Web (apps/web)
    participant API as SAMI API (apps/api)
    participant DB as PostgreSQL

    alt Registro con Correo OTP
        U->>W: Ingresa correo en /login
        W->>API: POST /api/v1/auth/codigo/solicitar
        API->>DB: Guarda hash OTP (15m, max 3/15m)
        API-->>U: Envía código 6 dígitos (SMTP / Preview)
        U->>W: Ingresa 6 casillas OTP + contraseña
        W->>API: POST /api/v1/auth/codigo/verificar
    else Acceso con Google
        U->>W: Clic en "Continuar con Google"
        W->>API: POST /api/v1/auth/google (idToken)
        API->>API: IGoogleTokenVerifier.verificarIdToken()
    end

    API->>DB: Verifica InvitacionIglesia pendiente por email
    alt Tiene invitación pendiente
        API->>DB: Vincula iglesiaId + rol (ACTIVO_EN_IGLESIA)
        API-->>W: JWT activo -> Portal real
    else Sin invitación pendiente
        API->>DB: Crea Usuario (SIN_IGLESIA, iglesiaId=null)
        API-->>W: JWT SIN_IGLESIA -> DemoModeProvider
        Note over W: Banner Modo Demostración (4 pasos) + datos ficticios locales
        U->>W: Acepta invitación o registra nueva iglesia
        W->>API: POST /iglesias/invitaciones/aceptar o /iglesias/inicializar
        API->>DB: Actualiza a ACTIVO_EN_IGLESIA
        API-->>W: Nuevo JWT con iglesiaId -> Portal real habilitado
    end
```

---

## 3. Consecuencias

- **Positivas:** Cero exposición accidental de datos congregacionales reales ante registros abiertos; onboarding accesible para público +30 años con 6 casillas OTP grandes (`48x56px`) y soporte `Ctrl+V`; prueba inmediata del sistema mediante el tutorial de 4 pasos.
- **Compromisos:** La emisión de un nuevo JWT tras aceptar una invitación o inicializar una iglesia es obligatoria para actualizar `iglesiaId` y `estadoVinculacion` en los claims sin esperar a que expire el token previo.
