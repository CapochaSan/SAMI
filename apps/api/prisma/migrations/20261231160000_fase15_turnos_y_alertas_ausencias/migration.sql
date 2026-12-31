-- Fase 15 (v2.9.0): Turnos livianos sobre Agenda y Alertas por Ausencias Consecutivas
-- Migración 100% aditiva e idempotente

-- 1. Umbral configurable de ausencias consecutivas
ALTER TABLE "iglesias"
  ADD COLUMN IF NOT EXISTS "umbral_ausencias_consecutivas" INTEGER NOT NULL DEFAULT 3;

ALTER TABLE "celulas"
  ADD COLUMN IF NOT EXISTS "umbral_ausencias_consecutivas" INTEGER;

ALTER TABLE "subgrupos_ministerio"
  ADD COLUMN IF NOT EXISTS "umbral_ausencias_consecutivas" INTEGER;

-- 2. Enums
DO $$ BEGIN
  CREATE TYPE "EstadoAsignacionTurnoDb" AS ENUM ('PENDIENTE', 'CONFIRMADO', 'RECHAZADO');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE "AmbitoAlertaAusenciaDb" AS ENUM ('CELULA', 'SUBGRUPO');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE "AccionAlertaAusenciaDb" AS ENUM ('CONTACTADO_WHATSAPP', 'SEGUIMIENTO_RN04', 'ATENDIDA');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

-- 3. Tabla asignaciones_turno_reunion
CREATE TABLE IF NOT EXISTS "asignaciones_turno_reunion" (
  "id" TEXT NOT NULL,
  "iglesia_id" TEXT NOT NULL,
  "reunion_agenda_id" TEXT NOT NULL,
  "persona_id" TEXT NOT NULL,
  "rol_turno" VARCHAR(80) NOT NULL,
  "estado" "EstadoAsignacionTurnoDb" NOT NULL DEFAULT 'PENDIENTE',
  "notas" VARCHAR(255),
  "motivo_rechazo" VARCHAR(200),
  "asignado_por_usuario_id" TEXT NOT NULL,
  "confirmado_en" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "asignaciones_turno_reunion_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "asignaciones_turno_reunion_iglesia_id_fkey"
    FOREIGN KEY ("iglesia_id") REFERENCES "iglesias"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "asignaciones_turno_reunion_reunion_agenda_id_fkey"
    FOREIGN KEY ("reunion_agenda_id") REFERENCES "reuniones_agenda"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "asignaciones_turno_reunion_persona_id_fkey"
    FOREIGN KEY ("persona_id") REFERENCES "personas"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "asignaciones_turno_reunion_asignado_por_usuario_id_fkey"
    FOREIGN KEY ("asignado_por_usuario_id") REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "asignaciones_turno_reunion_reunion_agenda_id_persona_id_rol_key"
  ON "asignaciones_turno_reunion"("reunion_agenda_id", "persona_id", "rol_turno");

CREATE INDEX IF NOT EXISTS "asignaciones_turno_reunion_iglesia_id_persona_id_idx"
  ON "asignaciones_turno_reunion"("iglesia_id", "persona_id");

CREATE INDEX IF NOT EXISTS "asignaciones_turno_reunion_reunion_agenda_id_idx"
  ON "asignaciones_turno_reunion"("reunion_agenda_id");

-- 4. Tabla alertas_ausencia_gestion
CREATE TABLE IF NOT EXISTS "alertas_ausencia_gestion" (
  "id" TEXT NOT NULL,
  "iglesia_id" TEXT NOT NULL,
  "ambito" "AmbitoAlertaAusenciaDb" NOT NULL,
  "ambito_id" TEXT NOT NULL,
  "persona_id" TEXT NOT NULL,
  "ultimo_encuentro_evaluado_id" TEXT NOT NULL,
  "accion" "AccionAlertaAusenciaDb" NOT NULL,
  "nota_breve" VARCHAR(200),
  "gestionada_por_usuario_id" TEXT NOT NULL,
  "gestionada_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "alertas_ausencia_gestion_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "alertas_ausencia_gestion_iglesia_id_fkey"
    FOREIGN KEY ("iglesia_id") REFERENCES "iglesias"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "alertas_ausencia_gestion_persona_id_fkey"
    FOREIGN KEY ("persona_id") REFERENCES "personas"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "alertas_ausencia_gestion_gestionada_por_usuario_id_fkey"
    FOREIGN KEY ("gestionada_por_usuario_id") REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "alertas_ausencia_gestion_ambito_ambito_id_persona_id_key"
  ON "alertas_ausencia_gestion"("ambito", "ambito_id", "persona_id");

CREATE INDEX IF NOT EXISTS "alertas_ausencia_gestion_iglesia_id_ambito_ambito_id_idx"
  ON "alertas_ausencia_gestion"("iglesia_id", "ambito", "ambito_id");
