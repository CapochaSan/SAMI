# Guía de Contribución a SAMI

¡Gracias por colaborar con **SAMI** (*Software de Administración de Miembros para Iglesias*)!

## Requisitos Previos
- **Node.js** >= 20 LTS y **pnpm** >= 9
- **Docker** (para PostgreSQL local en puerto `5433`)

## Flujo de Desarrollo Local
1. Hacé fork o creá una rama desde `main` (`feat/nombre-corto`, `fix/nombre-corto`, `docs/nombre-corto`).
2. Levantá la base de datos e instalá dependencias:
   ```bash
   docker compose up -d
   pnpm install
   pnpm --filter @sami/api exec prisma migrate dev
3. Ejecutá los servidores de desarrollo:
    ```bash
    pnpm --filter @sami/api dev
    pnpm --filter @sami/web dev

## Estándares de Código y Arquitectura
- **Clean Architecture**: La lógica de negocio debe residir en packages/domain y packages/application, nunca acoplada a componentes UI ni controladores HTTP.
- **Privacidad (RN-06)**: Ningún dato de Consejería Confidencial debe guardarse en localStorage, sessionStorage, IndexedDB ni caché del Service Worker.
- **Accesibilidad (+30 UX)**: Controles interactivos con área táctil mínima de 44px–48px, tipografía base legible (>= 16px en inputs móviles) y etiquetas visibles acompañando íconos.
- **Conventional Commits**: Usá prefijos estándar (feat:, fix:, refactor:, docs:, test:, chore:).

## Verificación antes de abrir un Pull Request
    
    pnpm --filter @sami/domain test
    pnpm build