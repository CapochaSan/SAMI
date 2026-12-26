# 01 - Contexto del Sistema (C4 Nivel 1)

Diagrama de contexto de **SAMI `v1.7.0` ("Ecosistema")** y su integración con **SAAC `v1.0.0` ("Campamento Base")** dentro del **Ecosistema RDV** de Iglesia Cristiana Evangélica Río de Vida (Río II).

```mermaid
flowchart LR
    SuperAdmin["Super-Admin (esSuperAdmin)"]
    Pastor["Pastor / Anciano (RN-06)"]
    Lider["Líder de Ministerio / Célula"]
    Servidor["Servidor / Ujier"]

    subgraph SAMI ["SAMI v1.7.0 (Ecosistema RDV)"]
        Web["Portal Web PWA (Next.js 14)"]
        Mobile["App Móvil (Expo / RN)"]
        API["Core API (NestJS 10 + Prisma)"]
        DB[("PostgreSQL (Supabase)")]
    end

    subgraph SAAC ["SAAC v1.0.0 (Campamentos)"]
        SAAC_API["SAAC API (FastAPI)"]
        SAAC_UI["SAAC PWA (React + Vite)"]
    end

    External["Servicios Externos (Google OAuth, Brevo HTTPS, WhatsApp, Web/Expo Push, ICS)"]

    SuperAdmin -->|"Auditoría y rollback"| Web
    Pastor -->|"Membresía RN-02 y Consejería RN-06"| Web
    Lider -->|"Seguimiento, Células y Ministerios"| Web
    Lider -->|"Asistencia y Tareas"| Mobile
    Servidor -->|"Alta rápida RN-01"| Mobile

    Web -->|"HTTPS / JSON + JWT"| API
    Mobile -->|"HTTPS / JSON + JWT"| API
    API -->|"Prisma ORM"| DB

    SAAC_UI -->|"Proxy SSO / Sync"| SAAC_API
    SAAC_API <-->|"S2S X-Ecosistema-Key (sin RN-06)"| API
    Web -.->|"SSO Ticket 60s (pestaña externa)"| SAAC_UI
    API -.->|"OAuth, Correo, Push y Feed ICS"| External
```
