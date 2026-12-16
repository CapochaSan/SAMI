## Descripción del Cambio
<!-- Explicá brevemente qué problema resuelve o qué funcionalidad incorpora este PR -->

## Tipo de Cambio
- [ ] `feat`: Nueva funcionalidad
- [ ] `fix`: Corrección de error
- [ ] `refactor`: Mejora interna sin cambio funcional
- [ ] `docs`: Actualización de documentación o arquitectura

## Checklist de Calidad y Seguridad
- [ ] El build completo pasa sin errores (`pnpm build`).
- [ ] Los tests de dominio pasan en verde (`pnpm --filter @sami/domain test`).
- [ ] Se respeta el aislamiento por `iglesiaId` y RBAC en endpoints nuevos o modificados.
- [ ] **RN-06:** Ningún dato confidencial de consejería se almacena en caché local u offline.
- [ ] Se actualizó la documentación en `/docs` si hubo cambios de esquema o reglas de negocio.
