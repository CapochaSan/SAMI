# 01 - Diagrama de Contexto del Sistema (C4 Nivel 1)

Este documento describe el contexto global de **SAMI** (*Software de Administración de Miembros para Iglesias*), sus actores principales, los canales cliente y los límites de seguridad entre la operación pastoral diaria (RBAC + RN-04) y la bóveda de confidencialidad pastoral (ACL individual revocable + RN-06).

## Diagrama de Contexto (C4 - Nivel 1)

```mermaid
flowchart TB
    subgraph Actores["Actores de la Iglesia"]
        PASTOR["Pastor / Anciano\n(ADMIN_PASTOR · esAncianoOPastor=true)\nGobierno pastoral, membresías y secreto pastoral"]
        ADMIN["Administrador Técnico\n(ADMIN_PASTOR · esAncianoOPastor=false)\nGestión de cuentas, ministerios y excepciones RN-03\nSin acceso a notas confidenciales ajenas"]
        LIDER["Líder de Ministerio\n(LIDER_MINISTERIO)\nSeguimiento, promoción a miembro y equipos"]
        SERVIDOR["Servidor de Recepción\n(SERVIDOR)\nAlta rápida de visitantes nuevos RN-01"]
    end

    subgraph Canales["Canales Cliente (Monorepo apps/)"]
        WEB["SAMI Web (apps/web)\nNext.js App Router + Tailwind CSS\nPanel administrativo UX +30"]
        MOBILE["SAMI Mobile (apps/mobile)\nReact Native + Expo\nRecepción en puerta y seguimiento móvil"]
    end

    subgraph Core["Sistema SAMI Backend (apps/api + packages/*)"]
        API["SAMI API (apps/api · NestJS + Swagger)\nJWT Auth + RBAC Guards + Validación Zod"]
        APP["Capa de Aplicación (packages/application)\nCasos de Uso + IUnitOfWork + ICipherService"]
        DOM["Núcleo de Dominio Puro (packages/domain)\nEntidades, State Machine, Factory, ACL RN-06"]
    end

    subgraph Persistencia["Infraestructura de Datos"]
        PG_OP[("PostgreSQL 16 — Esquema Operativo\npersonas, usuarios, ministerios,\nasignaciones_ministerio, seguimientos_operativos")]
        PG_CONF[("PostgreSQL 16 — Bóveda Confidencial RN-06\nnotas_pastorales_confidenciales (cifradas),\naccesos_compartidos_nota, auditoria_accesos_confidenciales")]
    end

    PASTOR -->|HTTPS / JWT| WEB
    PASTOR -->|HTTPS / JWT| MOBILE
    ADMIN -->|HTTPS / JWT| WEB
    LIDER -->|HTTPS / JWT| WEB
    LIDER -->|HTTPS / JWT| MOBILE
    SERVIDOR -->|HTTPS / JWT| MOBILE

    WEB -->|REST JSON /api/v1| API
    MOBILE -->|REST JSON /api/v1| API

    API --> APP
    APP --> DOM
    API -->|Prisma ORM — Transacción Atómica| PG_OP
    API -->|Prisma ORM — Cifrado + Auditoría Ciega| PG_CONF
```

## Resumen de Responsabilidades por Contenedor

| Elemento | Rol en el sistema | Controles de seguridad clave |
| :--- | :--- | :--- |
| **SAMI Web (`apps/web`)** | Administración general, membresías, ministerios y gestión de notas confidenciales para pastores. | Contratos compartidos `@sami/contracts`, mensajes en español natural (+30 UX). |
| **SAMI Mobile (`apps/mobile`)** | Alta rápida en recepción dominical (RN-01) y consulta ágil para líderes y servidores. | Autenticación JWT de corta duración (`accessToken` + `refreshToken`). |
| **SAMI API (`apps/api`)** | Expone endpoints REST `/api/v1/*` documentados en Swagger (`/api/docs`). | `JwtAuthGuard`, `RolesGuard`, `DomainExceptionFilter` en español y cifrado de bóveda RN-06. |
| **Dominio y Aplicación (`packages/*`)** | Reglas pastorales puras (RN-01 a RN-06), State Pattern, Factory y `IUnitOfWork`. | Cero dependencias externas en `packages/domain`; propiedad exclusiva y filtrado silencioso en RN-06. |
| **PostgreSQL 16** | Almacenamiento relacional único con separación física de tablas operativas y confidenciales. | Borrado lógico e historial inmutable (`ON DELETE RESTRICT`) para ACL y auditoría ciega. |
