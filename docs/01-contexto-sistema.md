flowchart TB
    %% Actores
    Pastor["<b>Pastor / Anciano</b><br/>Supervisión, membresía y<br/>consejería confidencial"]
    Lider["<b>Líder de Ministerio</b><br/>Gestión de equipos y<br/>seguimiento operativo"]
    Servidor["<b>Servidor / Ujier</b><br/>Recepción en puerta y<br/>asistencia general"]
    Miembro["<b>Miembro Colaborador</b><br/>Lectura puntual de notas<br/>compartidas por ACL"]

    %% Sistema Central
    subgraph SAMI ["<b>Sistema SAMI</b> (Monorepo Clean Architecture)"]
        Mobile["<b>App Móvil (Expo)</b><br/>Recepción rápida &<br/>bandeja de llamadas"]
        Web["<b>Portal Web (Next.js)</b><br/>Tablero pastoral, ACL<br/>confidencial y ministerios"]
        API["<b>Core API (NestJS)</b><br/>Reglas de Dominio, RBAC,<br/>ACL y Cifrado AES-256"]
        DB[("<b>PostgreSQL</b><br/>Persistencia relacional y<br/>auditoría ciega")]
    end

    %% Sistemas Externos
    WhatsApp["<b>WhatsApp / Mensajería</b><br/>Contacto pastoral externo"]

    %% Relaciones
    Servidor -->|"Alta rápida RN-01"| Mobile
    Lider -->|"Seguimiento RN-04"| Mobile
    Lider -->|"Gestión de equipo"| Web
    Pastor -->|"Membresía RN-02 y<br/>Notas Confidenciales RN-06"| Web
    Miembro -.->|"Lectura autorizada<br/>revocable (ACL)"| Web

    Mobile & Web <-->|"HTTPS / JSON + JWT"| API
    API <-->|"Prisma ORM"| DB
    Mobile -.->|"Deep link de llamada/chat"| WhatsApp
