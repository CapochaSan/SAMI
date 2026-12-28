-- Fase 9: Catálogo de tarifas diferenciadas, motivo obligatorio para tarifa manual
-- y vínculo opcional de responsable inscripto en vehículos de transporte.
-- Migración 100% aditiva e idempotente.

CREATE TABLE IF NOT EXISTS "camp_tarifas_diferenciadas" (
  "id" TEXT NOT NULL,
  "campamento_id" TEXT NOT NULL,
  "nombre" VARCHAR(120) NOT NULL,
  "descripcion" VARCHAR(255),
  "monto" DECIMAL(12, 2) NOT NULL,
  "activa" BOOLEAN NOT NULL DEFAULT true,
  "creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "actualizado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "camp_tarifas_diferenciadas_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "camp_tarifas_diferenciadas_campamento_id_activa_idx"
  ON "camp_tarifas_diferenciadas" ("campamento_id", "activa");

DO $$ BEGIN
  ALTER TABLE "camp_tarifas_diferenciadas"
    ADD CONSTRAINT "camp_tarifas_diferenciadas_campamento_id_fkey"
    FOREIGN KEY ("campamento_id") REFERENCES "camp_campamentos"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

ALTER TABLE "camp_inscripciones"
  ADD COLUMN IF NOT EXISTS "tarifa_diferenciada_id" TEXT;

ALTER TABLE "camp_inscripciones"
  ADD COLUMN IF NOT EXISTS "motivo_costo_personalizado" VARCHAR(300);

CREATE INDEX IF NOT EXISTS "camp_inscripciones_tarifa_diferenciada_id_idx"
  ON "camp_inscripciones" ("tarifa_diferenciada_id");

DO $$ BEGIN
  ALTER TABLE "camp_inscripciones"
    ADD CONSTRAINT "camp_inscripciones_tarifa_diferenciada_id_fkey"
    FOREIGN KEY ("tarifa_diferenciada_id") REFERENCES "camp_tarifas_diferenciadas"("id")
    ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

ALTER TABLE "camp_vehiculos"
  ADD COLUMN IF NOT EXISTS "responsable_inscripcion_id" TEXT;

CREATE INDEX IF NOT EXISTS "camp_vehiculos_responsable_inscripcion_id_idx"
  ON "camp_vehiculos" ("responsable_inscripcion_id");

DO $$ BEGIN
  ALTER TABLE "camp_vehiculos"
    ADD CONSTRAINT "camp_vehiculos_responsable_inscripcion_id_fkey"
    FOREIGN KEY ("responsable_inscripcion_id") REFERENCES "camp_inscripciones"("id")
    ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;
