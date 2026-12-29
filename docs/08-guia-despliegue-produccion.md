# Guía de Despliegue en Producción (Supabase + Render + Vercel)

> **Arquitectura de despliegue (`v2.5.0 · "Ecosistema Unificado"`, Variante C.1):**  
> - **Base de datos PostgreSQL única:** Supabase (Core + Biblioteca + 13+ tablas `camp_*`)  
> - **Backend único (`@sami/api`):** Render (Web Service Node.js)  
> - **Frontend SAMI (`@sami/web`):** Vercel (Next.js App Router)  
> - **Frontend SAAC (`@sami/saac`):** Vercel (Vite PWA con SPA fallback `vercel.json`)

SAMI puede convivir en paralelo con otra aplicación dentro de las mismas cuentas gratuitas de **Vercel**, **Supabase** (hasta 2 proyectos activos gratis) y **Render** (750 horas/mes compartidas entre servicios gratuitos que se duermen tras 15 min de inactividad).

---

## Paso 1: Base de datos en Supabase

1. Ingresá a [supabase.com](https://supabase.com) y creá un **New Project** (ej. `sami-riodevida`) en la región más cercana (ej. `South America (São Paulo)` o `US East`).
2. Guardá la contraseña de base de datos que elijas.
3. **Importante:** **NO** habilites manualmente `unaccent` ni `pg_trgm` desde el panel de Supabase antes de correr las migraciones; la migración de Prisma las crea automáticamente en el esquema `public`.
4. Entrá a **Project Settings → Database → Connect (ORMs / Prisma)** y copiá ambas URLs:
   - **`DATABASE_URL`** (Transaction pooler, puerto `6543`, termina en `?pgbouncer=true`):
     ```text
     postgresql://postgres.[REF]:[PASSWORD]@aws-0-[REGION].pooler.supabase.com:6543/postgres?pgbouncer=true
     ```
   - **`DIRECT_URL`** (Session / Direct connection, puerto `5432`):
     ```text
     postgresql://postgres.[REF]:[PASSWORD]@aws-0-[REGION].pooler.supabase.com:5432/postgres
     ```

---

## Paso 2: Backend (`apps/api`) en Render

Podés usar el archivo [`render.yaml`](file:///c:/Users/Santiago/Documents/Santi/Proyectos/SAMI/render.yaml) incluido en la raíz (**New + → Blueprint**) o crear un **Web Service** manual apuntando a tu repositorio de GitHub:

- **Runtime:** `Node`
- **Root Directory:** *(dejar vacío, raíz del monorepo)*
- **Build Command:**
  ```bash
  npm install -g pnpm@9.15.4 && NODE_ENV=development pnpm install --frozen-lockfile && pnpm --filter @sami/api prisma:generate && pnpm --filter @sami/domain build && pnpm --filter @sami/contracts build && pnpm --filter @sami/application build && pnpm --filter @sami/api build
  ```
- **Start Command:**
  ```bash
  pnpm --filter @sami/api prisma:deploy && pnpm --filter @sami/api start
  ```
- **Health Check Path:** `/api/v1/health`

### Variables de entorno obligatorias en Render

| Variable | Valor recomendado |
| :--- | :--- |
| `NODE_ENV` | `production` |
| `NODE_VERSION` | `20.19.0` |
| `FORCE_HTTPS` | `true` |
| `ENABLE_SWAGGER` | `false` |
| `DATABASE_URL` | URL Transaction Pooler de Supabase (puerto `6543`) |
| `DIRECT_URL` | URL Directa/Session de Supabase (puerto `5432`) |
| `JWT_SECRET` | Secreto aleatorio de **mínimo 32 caracteres** |
| `JWT_REFRESH_SECRET` | Otro secreto aleatorio distinto de **mínimo 32 caracteres** |
| `JWT_ACCESS_EXPIRES_IN_SECONDS` | `604800` (7 días) |
| `JWT_REFRESH_EXPIRES_IN_SECONDS` | `2592000` (30 días) |
| `ENCRYPTION_MASTER_KEY` | **64 caracteres hexadecimales** (generar con `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`) — **¡Guardala en un lugar seguro! Si se pierde, las notas cifradas RN-06 no se pueden recuperar.** |
| `CORS_ORIGIN` | Ambas URLs de Vercel separadas por coma: `https://sami-riodevida.vercel.app,https://saac-gules.vercel.app` |
| `WEB_APP_URL` | Misma URL exacta de Vercel (`https://sami-riodevida.vercel.app`) |
| `GOOGLE_CLIENT_ID` | Tu Client ID de Google Cloud Console |
| `BREVO_API_KEY` | API Key de Brevo (`xkeysib-...`, desde *SMTP & API → API Keys*). Se usa por HTTPS (puerto 443) porque Render Free bloquea los puertos SMTP salientes (25/465/587) |
| `SMTP_FROM` | `SAMI · Iglesia Río de Vida <tu-remitente-verificado@dominio.com>` |
| `SUPABASE_URL` | URL del proyecto Supabase (usada por Storage para `avatars` y `materiales`) |
| `SUPABASE_SERVICE_ROLE_KEY` | Clave de servicio exclusiva de backend para métricas/limpieza de Storage Super-Admin (jamás exponer al cliente) |
| `SUPABASE_STORAGE_LIMIT_MB` | Límite de cuota de referencia para el Monitor de Almacenamiento (ej. `1024`) |
| `SUPABASE_STORAGE_BUCKETS` | Buckets auditados separados por coma (`materiales,avatars`) |

> **Nota (Fase 5B — Post-Cutover):** Las variables legacy `ECOSISTEMA_API_KEY` y `SAAC_API_URL` fueron retiradas tras eliminar el puente S2S `integracion-saac`. No deben configurarse en Render ni en Vercel.

> **Primera carga (opcional):** Una vez que Render levante y aplique las 12 migraciones, si querés crear el primer usuario `ADMIN_PASTOR` y la iglesia inicial, podés ejecutar una única vez desde tu PC apuntando `DATABASE_URL` y `DIRECT_URL` a Supabase (o desde Render Shell):  
> `pnpm --filter @sami/api prisma:seed`  
> (o simplemente registrarte desde la web y usar el botón **"Crear nueva iglesia"**).

---

## Paso 3: Frontend (`apps/web`) en Vercel

1. En [vercel.com](https://vercel.com), hacé clic en **Add New → Project** e importá el repositorio de SAMI.
2. Configurá:
   - **Framework Preset:** `Next.js`
   - **Root Directory:** `apps/web`
   - **Install Command:** `pnpm install --frozen-lockfile` *(Vercel detecta `pnpm` y el monorepo automáticamente).*
3. Agregá estas **3 variables de entorno** en Vercel:

| Variable | Valor |
| :--- | :--- |
| `NEXT_PUBLIC_API_BASE_URL` | `https://TU-SERVICIO.onrender.com/api/v1` (sin barra final) |
| `NEXT_PUBLIC_APP_URL` | `https://TU-PROYECTO.vercel.app` (sin barra final) |
| `NEXT_PUBLIC_GOOGLE_CLIENT_ID` | El mismo `GOOGLE_CLIENT_ID` configurado en Render |
| `NEXT_PUBLIC_SAAC_URL` | URL del frontend de SAAC (`https://saac-gules.vercel.app`) para accesos directos y SSO |

4. Hacé clic en **Deploy**. Cuando Vercel te entregue la URL definitiva (`https://...vercel.app`), verificá que esa misma URL esté cargada en `CORS_ORIGIN` y `WEB_APP_URL` dentro de Render.

---

## Paso 3B: Segundo Frontend (`apps/saac` — Campamentos PWA) en Vercel

1. En Vercel, hacé clic en **Add New → Project** e importá **el mismo repositorio de SAMI**.
2. Configurá:
   - **Framework Preset:** `Vite`
   - **Root Directory:** `apps/saac`
   - **Install Command:** `pnpm install --frozen-lockfile`
   - **Build Command:** `pnpm --filter @sami/saac build` *(ejecuta `@sami/contracts` automáticamente vía Turborepo / alias).*
   - **Output Directory:** `dist`
3. Variables de entorno en Vercel (`apps/saac`):
   - `VITE_API_BASE_URL` = `https://TU-SERVICIO.onrender.com/api/v1`
   - `VITE_SAMI_WEB_URL` = `https://TU-PROYECTO-SAMI.vercel.app`
   - `VITE_GOOGLE_CLIENT_ID` = el mismo `GOOGLE_CLIENT_ID` configurado en Render.
4. Agregá la URL definitiva de SAAC en `CORS_ORIGIN` de Render (separada por coma junto con la de `apps/web`).

---

## Paso 4: Habilitar ambos dominios en Google Cloud Console (Login con Google)

1. Entrá a **Google Cloud Console → APIs y servicios → Credenciales** y abrí tu **ID de cliente de OAuth 2.0**.
2. En **Orígenes autorizados de JavaScript**, agregá **ambos** dominios:
   - `https://TU-PROYECTO-SAMI.vercel.app` (y tu dominio personalizado si tenés uno).
   - `https://TU-PROYECTO-SAAC.vercel.app` (ej. `https://saac-gules.vercel.app`).
3. Guardá los cambios (puede demorar unos 5 minutos en propagarse).

### Checklist resumido de Cutover (Fase 5)
1. Respaldar ambas BD de producción (Supabase SAMI y PostgreSQL SAAC) y congelar escrituras en SAAC v1.
2. Ejecutar `pnpm --filter @sami/api prisma:deploy` en Render/Supabase.
3. Correr `etl:dry-run`, revisar `MATCH_BY_NAME_ONLY` / `personasACrear`, y ejecutar `etl:apply` + `etl:reconcile` verificando 0 centavos de diferencia.
4. Apuntar el dominio de SAAC en Vercel al proyecto `apps/saac` (`VITE_API_BASE_URL` → Render NestJS) y validar SSO desde `apps/web`.
5. *(Completado en Fase 5B)* Backend FastAPI y puente S2S legacy (`integracion-saac`, `ECOSISTEMA_API_KEY`, `SAAC_API_URL`) retirados definitivamente.

---

## Verificación Post-Despliegue

1. Abrí `https://TU-SERVICIO.onrender.com/api/v1/health` → debe responder `{"status":"ok","servicio":"sami-api",...}`.
2. Abrí `https://TU-PROYECTO.vercel.app/robots.txt` y `/sitemap.xml` → deben reflejar tu dominio real.
3. Probá iniciar sesión con correo o con Google y creá un visitante de prueba sin teléfono para validar la conexión punta a punta.

---

## Runbook de Migración ETL (`SAAC → SAMI v2.0.0`, Variante C.1)

Antes de ejecutar contra producción, probar **obligatoriamente** en local con backups restaurados de SAAC y SAMI (sin apuntar a Supabase ni Render).

### 1. Variables de entorno requeridas
```bash
export SAAC_SOURCE_DATABASE_URL="postgresql://user:pass@host:5432/saac_backup"
export DATABASE_URL="postgresql://user:pass@host:5432/sami_v2"
export DIRECT_URL="postgresql://user:pass@host:5432/sami_v2"
# Opcionales:
export ETL_IGLESIA_ID="iglesia-rio-de-vida-rio-ii"
export ETL_LEGACY_ADMIN_EMAIL="santyvagnich@gmail.com"
```

### 2. Aplicar migraciones de esquema en SAMI
```bash
pnpm --filter @sami/api prisma:deploy
```

### 3. Ejecutar simulación (`--dry-run`, cero escrituras)
```bash
pnpm --filter @sami/api etl:dry-run
```
- Revisar el reporte generado en `apps/api/prisma/scripts/reports/etl-dry-run-<timestamp>.md` (ignorado por Git).
- Verificar todos los casos **`MATCH_BY_NAME_ONLY`** y los conflictos no destructivos. Si hace falta resolver casos dudosos manualmente, crear `overrides.json`:
  ```json
  { "42": { "action": "LINK", "samiPersonaId": "uuid-sami" }, "55": { "action": "CREATE" } }
  ```

### 4. Ejecutar migración idempotente (`--apply`)
```bash
pnpm --filter @sami/api etl:apply -- --overrides ./overrides.json
```
*(Si ya se verificó y se desea aceptar coincidencias únicas por nombre sin overrides, usar `--allow-name-only-match`.)*
- Al finalizar, `--apply` ejecuta automáticamente `etl:reconcile` y valida:
  - Conteo de campamentos, inscripciones y asistentes.
  - Sumas exactas al centavo (`Pagos`, `Ventas`, `Ofrendas`, `Subsidios`, `Egresos` y `Saldo en Caja`).
  - Balance acampante por acampante (`tarifa`, `pagado`, `saldo` con **0 centavos de tolerancia**).
  - Conteos de grupos, transporte y cronograma.
  - Integridad de seguridad (**RN-06** intacto, 0 teléfonos `.0`, 0 usuarios `SOLO_CAMPAMENTO` privilegiados).

### 5. Verificación independiente y prueba de idempotencia
```bash
pnpm --filter @sami/api etl:reconcile
# Correr --apply una segunda vez debe arrojar exactamente los mismos conteos y sumas (exit 0)
pnpm --filter @sami/api etl:apply -- --overrides ./overrides.json
```
