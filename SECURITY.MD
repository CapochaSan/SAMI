# Política de Seguridad (Security Policy)

## Versiones Soportadas

| Versión | Estado |
| :--- | :--- |
| `v1.2.x` | Soportada con parches de seguridad |
| `v1.1.x` | Solo parches críticos |
| `< v1.1.0` | No soportada |

## Arquitectura de Privacidad
SAMI implementa aislamiento multi-iglesia (`iglesiaId`) en todas las consultas y cifrado **AES-256-GCM** en reposo para los registros de Consejería Confidencial (RN-06), sin persistencia en caché local ni almacenamiento offline.

## Reportar una Vulnerabilidad
Si detectás una vulnerabilidad de seguridad, fuga de aislamiento entre congregaciones o fallo de control de acceso (RBAC/ACL):

1. **No abras un Issue público.**
2. Enviá un reporte privado a través de la pestaña **Security → Advisories → Report a vulnerability** en este repositorio o contactá directamente al mantenedor del proyecto.
3. Incluí pasos para reproducir el problema, impacto estimado y versión afectada. Recibirás confirmación dentro de las 48 horas.
