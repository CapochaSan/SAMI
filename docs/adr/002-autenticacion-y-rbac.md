# ADR-002: Autenticación JWT y Control de Acceso Basado en Roles (RBAC)

- **Estado:** Aceptado
- **Fecha:** 2026-12-10
- **Fase:** Cierre de Fase 1 (Autenticación y RBAC)
- **Alcance:** Entidad `Usuario`, puertos y casos de uso de autenticación, adaptadores NestJS + Passport JWT + RBAC y separación conceptual `Usuario` / `Persona`.

---

## 1. Contexto

SAMI necesita proteger todos los datos pastorales y administrativos de la iglesia mediante autenticación segura y autorización estricta por rol. En el MVP, el acceso está destinado al equipo operativo y pastoral (`ADMIN_PASTOR`, `LIDER_MINISTERIO`, `SERVIDOR`), mientras que el rol `MIEMBRO` queda modelado desde el inicio pero bloqueado para el inicio de sesión hasta futuras fases (portal de miembros).

Por requisitos de arquitectura limpia y de experiencia de usuario (+30 años):
1. Las reglas de acceso y autorización de negocio deben vivir en `@sami/domain` y `@sami/application` sin acoplarse a NestJS, Passport ni Prisma.
2. Toda respuesta de error (`401 Unauthorized`, `403 Forbidden`, `409 Conflict`, `400 Bad Request`) debe serializarse en español claro, directo y sin tecnicismos en inglés.

---

## 2. Separación entre `Usuario` y `Persona`

Se decide mantener **`Usuario`** y **`Persona`** como entidades separadas vinculadas mediante una **relación 1:1 opcional (`usuario.personaId -> personas.id`, nullable y unique)**:

| Entidad | Responsabilidad | Ejemplos reales en la iglesia |
| :--- | :--- | :--- |
| **`Persona`** (`personas`) | Ciclo de vida pastoral (`VISITANTE_NUEVO` → `LIDER_ACTIVO` / `INACTIVO`), datos de contacto, bautismo y seguimientos. | Visitantes, niños, asistentes y miembros que no necesariamente usan el software. |
| **`Usuario`** (`usuarios`) | Identidad de acceso al software (`email`, `passwordHash`, `rol`, `activo`), emisión de JWT y auditoría de acciones (`autorId`). | Pastores, líderes, servidores o cuentas administrativas técnicas (ej. el administrador inicial del seed antes de vincular una ficha pastoral). |

**Beneficios de esta separación:**
- Permite crear el administrador inicial (`prisma/seed.ts`) o cuentas de secretaría sin forzar la creación artificial de una ficha de `Persona`.
- Protege el ciclo de vida pastoral: desactivar una cuenta de acceso (`usuario.activo = false`) no altera el historial espiritual ni los seguimientos de la `Persona`.
- Si una `Persona` es eliminada o desvinculada, la clave foránea usa `ON DELETE SET NULL` preservando la integridad referencial de auditoría.

---

## 3. Flujo de Autenticación JWT y Autorización RBAC

```mermaid
sequenceDiagram
    actor Cliente as Cliente (Web / Mobile)
    participant API as AuthController (/api/v1/auth)
    participant Pipe as ZodValidationPipe
    participant Guard as JwtAuthGuard + RolesGuard
    participant UC as LoginUseCase / RegistrarUsuarioUseCase
    participant Dom as Entidad Usuario (@sami/domain)
    participant DB as PrismaUsuarioRepository (PostgreSQL)

    Note over Cliente,DB: 1. Inicio de Sesión (POST /api/v1/auth/login)
    Cliente->>API: POST /api/v1/auth/login { email, password }
    API->>Pipe: Valida LoginRequestSchema (mensajes en español)
    Pipe->>UC: LoginUseCase.ejecutar()
    UC->>DB: buscarPorEmail(email)
    DB-->>UC: Usuario | null
    UC->>UC: IPasswordHasher.comparar(password, passwordHash)
    UC->>Dom: usuario.verificarAccesoSistema()
    alt Usuario inactivo o rol MIEMBRO
        Dom-->>API: UsuarioInactivoError / PermisoDenegadoError
        API-->>Cliente: 403 Forbidden { codigo, mensaje en español }
    else Credenciales válidas y acceso habilitado
        UC->>UC: ITokenService.generarTokens(sub, email, rol, personaId)
        UC-->>API: { accessToken (15m), refreshToken (7d), expiresIn, usuario }
        API-->>Cliente: 200 OK
    end

    Note over Cliente,DB: 2. Endpoint Protegido con RBAC (POST /api/v1/auth/register)
    Cliente->>API: Authorization: Bearer <accessToken>
    API->>Guard: JwtAuthGuard (Passport JwtStrategy)
    alt Token ausente, expirado o refreshToken usado como access
        Guard-->>Cliente: 401 Unauthorized ("Necesitás iniciar sesión...")
    else Token válido
        Guard->>Guard: RolesGuard verifica @Roles(RolSistema.ADMIN_PASTOR)
        alt Rol no autorizado
            Guard-->>Cliente: 403 Forbidden ("Tu usuario no tiene permisos...")
        else Rol autorizado
            Guard->>UC: RegistrarUsuarioUseCase.ejecutar()
            UC->>DB: Verifica unicidad de email y personaId opcional
            UC->>DB: guardar(usuario) con bcrypt hash
            UC-->>Cliente: 201 Created { id, email, rol, activo, personaId }
        end
    end
```

### Política de Tokens
- **`accessToken`**: JWT de corta duración (por defecto `900s` = 15 minutos, configurable mediante `JWT_ACCESS_EXPIRES_IN_SECONDS`). Incluye claims `sub`, `email`, `rol`, `personaId` y `tipo: "access"`.
- **`refreshToken`**: Token renovable firmado con secreto independiente (`JWT_REFRESH_SECRET`, por defecto `604800s` = 7 días) con `tipo: "refresh"`. `JwtStrategy` rechaza explícitamente cualquier `refreshToken` usado como `Bearer` en endpoints protegidos.
- **Hashing de contraseñas**: `BcryptPasswordHasher` (`bcryptjs`, 10 rondas de sal) encapsulado detrás del puerto `IPasswordHasher`.

---

## 4. Matriz de Permisos RBAC

| Capacidad / Endpoint | `ADMIN_PASTOR` | `LIDER_MINISTERIO` | `SERVIDOR` | `MIEMBRO` |
| :--- | :---: | :---: | :---: | :---: |
| Inicio de sesión (`POST /api/v1/auth/login`) | Permitido | Permitido | Permitido | **Bloqueado (403 en MVP)** |
| Consultar perfil propio (`GET /api/v1/auth/me`) | Permitido | Permitido | Permitido | Sin sesión |
| Registrar nuevos usuarios (`POST /api/v1/auth/register`) | **Permitido** | Denegado (403) | Denegado (403) | Denegado (403) |
| Alta rápida de visitante nuevo (RN-01) | Permitido | Permitido | Permitido | Sin acceso |
| Aprobar transición a `MIEMBRO_BAUTIZADO` (RN-02) | Permitido | Permitido (si aprueba) | Denegado | Sin acceso |
| Aprobar excepción de titular de Ministerio (RN-03) | **Exclusivo Admin** | Denegado | Denegado | Sin acceso |
| Gestión de usuarios, roles y bajas de acceso | **Permitido** | Denegado | Denegado | Sin acceso |

---

## 5. Estrategia de Errores HTTP (+30 UX)

Todos los errores de dominio y de guards se serializan mediante `DomainExceptionFilter`, `JwtAuthGuard`, `RolesGuard` y `ZodValidationPipe` en formato uniforme `ApiErrorResponseDto`:

| Condición | HTTP | Código | Mensaje orientado al usuario |
| :--- | :---: | :--- | :--- |
| Email o contraseña incorrectos | `401` | `CREDENCIALES_INVALIDAS` | *"El correo o la contraseña ingresados no son correctos."* |
| Sin token o JWT expirado | `401` | `NO_AUTENTICADO` | *"Necesitás iniciar sesión para acceder a este recurso. Si tu sesión venció, volvé a ingresar."* |
| Cuenta desactivada | `403` | `USUARIO_INACTIVO` | *"Tu cuenta de usuario está inactiva. Por favor, comunicate con un Pastor o Administrador."* |
| Rol `MIEMBRO` en login MVP | `403` | `PERMISO_DENEGADO` | *"Tu cuenta tiene rol Miembro y aún no cuenta con acceso habilitado al sistema..."* |
| Rol insuficiente en endpoint | `403` | `PERMISO_DENEGADO` | *"Tu usuario no tiene permisos para realizar esta acción."* |
| Email ya registrado | `409` | `EMAIL_DUPLICADO` | *"Ya existe un usuario registrado con ese correo electrónico."* |

---

## 6. Seed Inicial Idempotente

El archivo `apps/api/prisma/seed.ts` crea (mediante `upsert` por `email`) un usuario inicial con rol `ADMIN_PASTOR` usando `SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD` (o valores seguros de desarrollo local `admin@sami.local` / `AdminSami2026!`). Al ser idempotente, puede ejecutarse múltiples veces sin duplicar cuentas ni sobrescribir cambios posteriores.
