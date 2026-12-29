-- Pasada A de v2.6.0 (SAAC): Mapa Interactivo del Predio + Clonar Estructura de Campamento
-- Migración aditiva e idempotente sobre el Bounded Context `campamentos` (Variante C.1).
-- Aislamiento estricto RN-06: cero FK o referencia a tablas confidenciales.

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'TipoPinMapaPredio') THEN
    CREATE TYPE "TipoPinMapaPredio" AS ENUM (
      'HABITACION',
      'COMEDOR',
      'BOTIQUIN',
      'BANOS',
      'PUNTO_ENCUENTRO',
      'DEPORTES',
      'ACTIVIDAD',
      'RESTRINGIDA',
      'OTRO'
    );
  END IF;
END $$;

ALTER TABLE "camp_campamentos"
  ADD COLUMN IF NOT EXISTS "mapa_predio_url" TEXT,
  ADD COLUMN IF NOT EXISTS "mapa_predio_path" TEXT,
  ADD COLUMN IF NOT EXISTS "mapa_predio_actualizado_en" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "clonado_desde_campamento_id" TEXT;

CREATE INDEX IF NOT EXISTS "camp_campamentos_clonado_desde_campamento_id_idx"
  ON "camp_campamentos"("clonado_desde_campamento_id");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'camp_campamentos_clonado_desde_campamento_id_fkey'
  ) THEN
    ALTER TABLE "camp_campamentos"
      ADD CONSTRAINT "camp_campamentos_clonado_desde_campamento_id_fkey"
      FOREIGN KEY ("clonado_desde_campamento_id")
      REFERENCES "camp_campamentos"("id")
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS "camp_mapa_pines" (
  "id" TEXT NOT NULL,
  "campamento_id" TEXT NOT NULL,
  "tipo" "TipoPinMapaPredio" NOT NULL,
  "grupo_id" TEXT,
  "titulo" VARCHAR(100) NOT NULL,
  "nota" VARCHAR(255),
  "x_pct" DECIMAL(5,2) NOT NULL,
  "y_pct" DECIMAL(5,2) NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "camp_mapa_pines_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "camp_mapa_pines_campamento_id_fkey"
    FOREIGN KEY ("campamento_id")
    REFERENCES "camp_campamentos"("id")
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "camp_mapa_pines_grupo_id_fkey"
    FOREIGN KEY ("grupo_id")
    REFERENCES "camp_grupos"("id")
    ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "camp_mapa_pines_campamento_id_grupo_id_key"
  ON "camp_mapa_pines"("campamento_id", "grupo_id");

CREATE INDEX IF NOT EXISTS "camp_mapa_pines_campamento_id_idx"
  ON "camp_mapa_pines"("campamento_id");

CREATE INDEX IF NOT EXISTS "camp_mapa_pines_grupo_id_idx"
  ON "camp_mapa_pines"("grupo_id");
