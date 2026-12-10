# ADR-003: Confidencialidad y Secreto Pastoral mediante ACL Individual Revocable (RN-06)

- **Estado:** Aceptado
- **Fecha:** 2026-12-10
- **Regla de Negocio:** RN-06 (Confidencialidad y Secreto Pastoral)
- **Alcance:** Modelo híbrido RBAC + ACL, agregado `NotaPastoralConfidencial`, cifrado mediante `ICipherService` y auditoría ciega aislada de RN-04.

---

## 1. Contexto

En el acompañamiento pastoral de una iglesia surgen conversaciones sensibles (consejería matrimonial, salud emocional, situaciones familiares delicadas o procesos de restauración) protegidas por secreto pastoral. Un modelo basado únicamente en **RBAC** resulta insuficiente porque cualquier usuario con rol administrativo elevado (por ejemplo, un administrador técnico con rol `ADMIN_PASTOR` o pares que no participan del acompañamiento) tendría visibilidad indebida sobre notas ajenas.

Además, si estas notas se mezclaran con la tabla operativa de `Seguimiento` (RN-04), quedarían expuestas a reportes, historiales generales o personal de recepción.

---

## 2. Decisión Arquitectónica

Se implementa un **modelo híbrido RBAC + ACL individual revocable (RN-06)** con tres garantías estructurales:

1. **Propiedad Exclusiva y ACL No Transitiva (`NotaPastoralConfidencial`):**
   - Solo un usuario activo con habilitación pastoral (`usuario.esAncianoOPastor === true`) puede crear una nota confidencial.
   - El autor (`autorUsuarioId`) es propietario exclusivo.
   - `puedeLeer(usuarioId)` devuelve `true` **únicamente** si `usuarioId === autorUsuarioId` o si existe un `AccesoCompartido` con `activo === true` para ese usuario.
   - Solo el autor puede invocar `compartirCon(...)` o `revocarAcceso(...)`, bloqueando por diseño la re-compartición transitiva por destinatarios o la intervención de administradores técnicos.
   - Si se revoca un acceso (`activo = false`, `fechaRevocacion` sellada) y luego se vuelve a otorgar, se crea un nuevo `AccesoCompartido` preservando el historial completo.

2. **Cifrado en Reposo Desacoplado (`ICipherService`):**
   - La capa de aplicación cifra el texto plano mediante `ICipherService.encrypt(...)` **antes** de instanciar `NotaPastoralConfidencial`, de modo que el agregado y el repositorio únicamente manipulan `contenidoCifrado`.
   - En lectura autorizada, `ConsultarNotasConfidencialesPersonaUseCase` descifra selectivamente solo las notas donde `puedeLeer(solicitanteId)` es `true`.

3. **Principio de Menor Privilegio, Filtrado Silencioso y Auditoría Ciega:**
   - **Filtrado silencioso:** Al consultar notas de una persona, aquellas no autorizadas se omiten sin lanzar errores ni exponer conteos ocultos (un `ADMIN_PASTOR` técnico que no es autor recibe `[]`).
   - **Aislamiento de RN-04:** Los casos de uso RN-06 jamás escriben en `ISeguimientoRepository`.
   - **Auditoría ciega (`AuditoriaAccesoConfidencial`):** Registra eventos `CREACION`, `ACCESO_OTORGADO`, `ACCESO_REVOCADO` y `LECTURA_CONSULTADA` únicamente con identificadores, fechas y motivo operativo — nunca con texto plano ni fragmentos de la nota. Ninguna excepción incluye contenido confidencial.

---

## 3. Diagrama de Clases (Dominio y Aplicación RN-06)

```mermaid
classDiagram
    class NotaPastoralConfidencial {
        +string id
        +string personaId
        +string autorUsuarioId
        +string contenidoCifrado
        +CategoriaNotaConfidencial categoria
        +Date fechaCreacion
        +puedeLeer(usuarioId) boolean
        +compartirCon(actorId, destinatarioUsuarioId, motivo, fecha) AccesoCompartido
        +revocarAcceso(actorId, destinatarioUsuarioId, motivo, fecha) AccesoCompartido
    }

    class AccesoCompartido {
        +string id
        +string notaId
        +string destinatarioUsuarioId
        +string otorgadoPorUsuarioId
        +string motivo
        +Date fechaOtorgamiento
        +boolean activo
        +Date fechaRevocacion
        +string motivoRevocacion
        +revocar(fechaRevocacion, motivoRevocacion) void
    }

    class AuditoriaAccesoConfidencial {
        +string id
        +string notaId
        +string personaId
        +string actorUsuarioId
        +string destinatarioUsuarioId
        +TipoEventoAuditoriaConfidencial tipoEvento
        +Date fecha
        +string motivoOperacion
    }

    class INotaPastoralRepository {
        <<interface>>
        +guardar(nota) Promise~void~
        +buscarPorId(id) Promise~NotaPastoralConfidencial~
        +listarPorPersona(personaId) Promise~NotaPastoralConfidencial[]~
        +registrarAuditoria(evento) Promise~void~
        +listarAuditoriaPorNota(notaId) Promise~AuditoriaAccesoConfidencial[]~
    }

    class ICipherService {
        <<interface>>
        +encrypt(plainText) Promise~string~
        +decrypt(cipherText) Promise~string~
    }

    class IUnitOfWork {
        <<interface>>
        +runInTransaction(work) Promise~T~
    }

    NotaPastoralConfidencial "1" *-- "0..*" AccesoCompartido : gestiona ACL
    INotaPastoralRepository ..> NotaPastoralConfidencial : persiste
    INotaPastoralRepository ..> AuditoriaAccesoConfidencial : registra auditoría ciega
    IUnitOfWork ..> INotaPastoralRepository : expone notasPastorales
```

---

## 4. Diagrama de Secuencia: Creación, Compartición, Consulta y Revocación

```mermaid
sequenceDiagram
    actor Pastor as Pastor Autor (esAncianoOPastor=true)
    actor AdminTec as Admin Técnico (no autor)
    actor Dest as Destinatario Compartido
    participant UC as Casos de Uso RN-06
    participant Cipher as ICipherService
    participant Nota as NotaPastoralConfidencial
    participant UoW as IUnitOfWork / INotaPastoralRepository

    Note over Pastor,UoW: 1. Creación cifrada y aislada de RN-04
    Pastor->>UC: CrearNotaPastoralConfidencialUseCase(contenido)
    UC->>Cipher: encrypt(contenido)
    Cipher-->>UC: contenidoCifrado
    UC->>Nota: new NotaPastoralConfidencial(contenidoCifrado)
    UC->>UoW: guardar(nota) + registrarAuditoria(CREACION)

    Note over AdminTec,UoW: 2. Filtrado silencioso para Admin Técnico
    AdminTec->>UC: ConsultarNotasConfidencialesPersonaUseCase(personaId)
    UC->>UoW: listarPorPersona(personaId)
    UC->>Nota: puedeLeer(adminTec.id) -> false
    UC-->>AdminTec: { notas: [] } (sin revelar existencia ni auditar lectura)

    Note over Pastor,UoW: 3. Compartición explícita y lectura autorizada
    Pastor->>UC: CompartirNotaPastoralUseCase(notaId, dest.id, motivo)
    UC->>Nota: compartirCon(pastor.id, dest.id, motivo)
    UC->>UoW: guardar(nota) + registrarAuditoria(ACCESO_OTORGADO)

    Dest->>UC: ConsultarNotasConfidencialesPersonaUseCase(personaId)
    UC->>Nota: puedeLeer(dest.id) -> true
    UC->>Cipher: decrypt(contenidoCifrado)
    UC->>UoW: registrarAuditoria(LECTURA_CONSULTADA)
    UC-->>Dest: { notas: [notaDescifrada] }

    Note over Dest,Nota: 4. Bloqueo de re-compartición transitiva
    Dest->>UC: CompartirNotaPastoralUseCase(notaId, tercero.id, motivo)
    UC->>Nota: compartirCon(dest.id, tercero.id, motivo)
    Nota-->>Dest: AccesoConfidencialDenegadoError

    Note over Pastor,UoW: 5. Revocación inmediata
    Pastor->>UC: RevocarAccesoNotaPastoralUseCase(notaId, dest.id)
    UC->>Nota: revocarAcceso(pastor.id, dest.id)
    UC->>UoW: guardar(nota) + registrarAuditoria(ACCESO_REVOCADO)

    Dest->>UC: ConsultarNotasConfidencialesPersonaUseCase(personaId)
    UC->>Nota: puedeLeer(dest.id) -> false
    UC-->>Dest: { notas: [] }
```

---

## 5. Consecuencias

### Positivas
- Protege el secreto pastoral incluso frente a cuentas técnicas con privilegios administrativos de infraestructura.
- Garantiza trazabilidad completa (`CREACION`, `ACCESO_OTORGADO`, `ACCESO_REVOCADO`, `LECTURA_CONSULTADA`) sin riesgo de filtración en logs o tablas de auditoría.
- Mantiene el núcleo de negocio 100% agnóstico del proveedor criptográfico o KMS que se implemente en `apps/api`.

### Consideraciones para Fase de Infraestructura (`apps/api`)
- Implementar `AesGcmCipherService` (AES-256-GCM con IV aleatorio por nota y gestión segura de claves) y tablas dedicadas `notas_pastorales_confidenciales`, `accesos_compartidos_nota` y `auditoria_accesos_confidenciales` en Prisma, físicamente separadas de `seguimientos`.
