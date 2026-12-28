-- Fase 10: Colecciones y Series N:M (materiales_series) + alcance ministerial opcional en series_material
ALTER TABLE "series_material"
  ADD COLUMN IF NOT EXISTS "ministerio_id" TEXT;

CREATE INDEX IF NOT EXISTS "series_material_ministerio_id_idx"
  ON "series_material"("ministerio_id");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'series_material_ministerio_id_fkey'
  ) THEN
    ALTER TABLE "series_material"
      ADD CONSTRAINT "series_material_ministerio_id_fkey"
      FOREIGN KEY ("ministerio_id") REFERENCES "ministerios"("id")
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS "materiales_series" (
  "id" TEXT NOT NULL,
  "material_id" TEXT NOT NULL,
  "serie_id" TEXT NOT NULL,
  "orden_leccion" INTEGER,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "materiales_series_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "materiales_series_material_id_serie_id_key"
  ON "materiales_series"("material_id", "serie_id");

CREATE INDEX IF NOT EXISTS "materiales_series_serie_id_idx"
  ON "materiales_series"("serie_id");

CREATE INDEX IF NOT EXISTS "materiales_series_material_id_idx"
  ON "materiales_series"("material_id");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'materiales_series_material_id_fkey'
  ) THEN
    ALTER TABLE "materiales_series"
      ADD CONSTRAINT "materiales_series_material_id_fkey"
      FOREIGN KEY ("material_id") REFERENCES "materiales"("id")
      ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'materiales_series_serie_id_fkey'
  ) THEN
    ALTER TABLE "materiales_series"
      ADD CONSTRAINT "materiales_series_serie_id_fkey"
      FOREIGN KEY ("serie_id") REFERENCES "series_material"("id")
      ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

-- Backfill no destructivo de todas las relaciones legadas 1:N existentes
INSERT INTO "materiales_series" ("id", "material_id", "serie_id", "orden_leccion", "created_at")
SELECT
  md5("id" || ':' || "serie_id"),
  "id",
  "serie_id",
  NULLIF("orden_en_serie", 0),
  "created_at"
FROM "materiales"
WHERE "serie_id" IS NOT NULL
ON CONFLICT ("material_id", "serie_id") DO NOTHING;
