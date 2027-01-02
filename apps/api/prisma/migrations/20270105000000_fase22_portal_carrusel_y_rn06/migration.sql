-- Fase 22 (v2.18.0): Portal de Miembros ampliado, Carrusel con imágenes Web/Mobile,
-- Suscripciones públicas de Agenda y Solicitudes de Acompañamiento Pastoral (RN-06).
-- Migración 100% aditiva e idempotente.

-- 1. Enums nuevos
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'TipoObjetivoSuscripcionPortalDb') THEN
    CREATE TYPE "TipoObjetivoSuscripcionPortalDb" AS ENUM ('REUNIONES_GENERALES', 'MINISTERIO', 'CRONOGRAMA');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'TipoSolicitudAcompanamientoDb') THEN
    CREATE TYPE "TipoSolicitudAcompanamientoDb" AS ENUM ('ORACION', 'CHARLA_PERSONAL', 'CONSEJERIA', 'VISITA', 'OTRO');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'PreferenciaContactoAcompanamientoDb') THEN
    CREATE TYPE "PreferenciaContactoAcompanamientoDb" AS ENUM ('WHATSAPP', 'LLAMADA', 'PRESENCIAL');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'EstadoSolicitudAcompanamientoDb') THEN
    CREATE TYPE "EstadoSolicitudAcompanamientoDb" AS ENUM ('PENDIENTE', 'EN_CONTACTO', 'ATENDIDA', 'ARCHIVADA');
  END IF;
END $$;

-- 2. Ampliar contactos_iglesia (vínculo opcional a Persona + sync/override)
ALTER TABLE "contactos_iglesia"
  ADD COLUMN IF NOT EXISTS "persona_id" TEXT,
  ADD COLUMN IF NOT EXISTS "sincronizar_con_persona" BOOLEAN NOT NULL DEFAULT true;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'contactos_iglesia_persona_id_fkey'
  ) THEN
    ALTER TABLE "contactos_iglesia"
      ADD CONSTRAINT "contactos_iglesia_persona_id_fkey"
      FOREIGN KEY ("persona_id") REFERENCES "personas"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS "contactos_iglesia_persona_id_idx"
  ON "contactos_iglesia"("persona_id");

-- 3. Ampliar anuncios_iglesia (imágenes Web/Mobile, CTA, ministerio opcional)
ALTER TABLE "anuncios_iglesia"
  ADD COLUMN IF NOT EXISTS "ministerio_id" TEXT,
  ADD COLUMN IF NOT EXISTS "mostrar_en_portal_miembros" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS "imagen_web_url" TEXT,
  ADD COLUMN IF NOT EXISTS "imagen_web_path" TEXT,
  ADD COLUMN IF NOT EXISTS "imagen_mobile_url" TEXT,
  ADD COLUMN IF NOT EXISTS "imagen_mobile_path" TEXT,
  ADD COLUMN IF NOT EXISTS "cta_tipo" VARCHAR(20) NOT NULL DEFAULT 'NINGUNO',
  ADD COLUMN IF NOT EXISTS "cta_texto" VARCHAR(60),
  ADD COLUMN IF NOT EXISTS "cta_url" VARCHAR(500);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'anuncios_iglesia_ministerio_id_fkey'
  ) THEN
    ALTER TABLE "anuncios_iglesia"
      ADD CONSTRAINT "anuncios_iglesia_ministerio_id_fkey"
      FOREIGN KEY ("ministerio_id") REFERENCES "ministerios"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS "anuncios_iglesia_ministerio_id_visible_fijado_idx"
  ON "anuncios_iglesia"("ministerio_id", "visible", "fijado");

-- 4. Suscripciones públicas de Agenda del Portal
CREATE TABLE IF NOT EXISTS "suscripciones_agenda_portal" (
  "id" TEXT NOT NULL,
  "iglesia_id" TEXT NOT NULL,
  "usuario_id" TEXT NOT NULL,
  "tipo_objetivo" "TipoObjetivoSuscripcionPortalDb" NOT NULL,
  "objetivo_id" TEXT,
  "clave_objetivo" VARCHAR(80) NOT NULL,
  "recibir_push" BOOLEAN NOT NULL DEFAULT true,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "suscripciones_agenda_portal_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "suscripciones_agenda_portal_usuario_id_clave_objetivo_key"
  ON "suscripciones_agenda_portal"("usuario_id", "clave_objetivo");

CREATE INDEX IF NOT EXISTS "suscripciones_agenda_portal_iglesia_id_clave_objetivo_idx"
  ON "suscripciones_agenda_portal"("iglesia_id", "clave_objetivo");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'suscripciones_agenda_portal_iglesia_id_fkey'
  ) THEN
    ALTER TABLE "suscripciones_agenda_portal"
      ADD CONSTRAINT "suscripciones_agenda_portal_iglesia_id_fkey"
      FOREIGN KEY ("iglesia_id") REFERENCES "iglesias"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'suscripciones_agenda_portal_usuario_id_fkey'
  ) THEN
    ALTER TABLE "suscripciones_agenda_portal"
      ADD CONSTRAINT "suscripciones_agenda_portal_usuario_id_fkey"
      FOREIGN KEY ("usuario_id") REFERENCES "usuarios"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

-- 5. Solicitudes de Acompañamiento Pastoral (RN-06, cifrado AES-256-GCM en mensaje_cifrado)
CREATE TABLE IF NOT EXISTS "solicitudes_acompanamiento" (
  "id" TEXT NOT NULL,
  "iglesia_id" TEXT NOT NULL,
  "usuario_id" TEXT NOT NULL,
  "persona_id" TEXT,
  "tipo" "TipoSolicitudAcompanamientoDb" NOT NULL,
  "mensaje_cifrado" TEXT,
  "preferencia_contacto" "PreferenciaContactoAcompanamientoDb" NOT NULL,
  "disponibilidad_horaria" VARCHAR(200),
  "estado" "EstadoSolicitudAcompanamientoDb" NOT NULL DEFAULT 'PENDIENTE',
  "atendida_por_usuario_id" TEXT,
  "atendida_en" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "solicitudes_acompanamiento_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "solicitudes_acompanamiento_iglesia_id_estado_created_at_idx"
  ON "solicitudes_acompanamiento"("iglesia_id", "estado", "created_at");

CREATE INDEX IF NOT EXISTS "solicitudes_acompanamiento_usuario_id_created_at_idx"
  ON "solicitudes_acompanamiento"("usuario_id", "created_at");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'solicitudes_acompanamiento_iglesia_id_fkey'
  ) THEN
    ALTER TABLE "solicitudes_acompanamiento"
      ADD CONSTRAINT "solicitudes_acompanamiento_iglesia_id_fkey"
      FOREIGN KEY ("iglesia_id") REFERENCES "iglesias"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'solicitudes_acompanamiento_usuario_id_fkey'
  ) THEN
    ALTER TABLE "solicitudes_acompanamiento"
      ADD CONSTRAINT "solicitudes_acompanamiento_usuario_id_fkey"
      FOREIGN KEY ("usuario_id") REFERENCES "usuarios"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'solicitudes_acompanamiento_persona_id_fkey'
  ) THEN
    ALTER TABLE "solicitudes_acompanamiento"
      ADD CONSTRAINT "solicitudes_acompanamiento_persona_id_fkey"
      FOREIGN KEY ("persona_id") REFERENCES "personas"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'solicitudes_acompanamiento_atendida_por_usuario_id_fkey'
  ) THEN
    ALTER TABLE "solicitudes_acompanamiento"
      ADD CONSTRAINT "solicitudes_acompanamiento_atendida_por_usuario_id_fkey"
      FOREIGN KEY ("atendida_por_usuario_id") REFERENCES "usuarios"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;
