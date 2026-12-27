-- SAMI v2.0.0 Fase 2: Columnas e índices únicos aditivos para ETL idempotente SAAC -> SAMI

ALTER TABLE "camp_campamentos"
  ADD COLUMN IF NOT EXISTS "ubicacion_url" VARCHAR(500),
  ADD COLUMN IF NOT EXISTS "coordenadas" VARCHAR(80),
  ADD COLUMN IF NOT EXISTS "es_general_iglesia" BOOLEAN NOT NULL DEFAULT true;

ALTER TABLE "camp_inscripciones"
  ADD COLUMN IF NOT EXISTS "estado_inscripcion" VARCHAR(40) NOT NULL DEFAULT 'PENDIENTE',
  ADD COLUMN IF NOT EXISTS "menu_especial" VARCHAR(200);

ALTER TABLE "camp_movimientos_caja"
  ADD COLUMN IF NOT EXISTS "inscripcion_id" TEXT,
  ADD COLUMN IF NOT EXISTS "legacy_tabla" VARCHAR(40);

DO $$ BEGIN
  ALTER TABLE "camp_movimientos_caja"
    ADD CONSTRAINT "camp_movimientos_caja_inscripcion_id_fkey"
    FOREIGN KEY ("inscripcion_id") REFERENCES "camp_inscripciones"("id")
    ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

ALTER TABLE "camp_grupos"
  ADD COLUMN IF NOT EXISTS "legacy_clave" VARCHAR(240);

ALTER TABLE "camp_pasajeros_vehiculos"
  ADD COLUMN IF NOT EXISTS "viaja_ida" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "viaja_vuelta" BOOLEAN NOT NULL DEFAULT false;

-- Índices únicos para idempotencia estricta en re-ejecuciones del ETL
CREATE UNIQUE INDEX IF NOT EXISTS "camp_planes_cuotas_legacy_saac_id_key" ON "camp_planes_cuotas"("legacy_saac_id");
CREATE UNIQUE INDEX IF NOT EXISTS "camp_inscripciones_legacy_saac_id_key" ON "camp_inscripciones"("legacy_saac_id");
CREATE UNIQUE INDEX IF NOT EXISTS "camp_pagos_legacy_saac_id_key" ON "camp_pagos"("legacy_saac_id");
CREATE UNIQUE INDEX IF NOT EXISTS "camp_movimientos_caja_legacy_tabla_legacy_saac_id_key" ON "camp_movimientos_caja"("legacy_tabla", "legacy_saac_id");
CREATE INDEX IF NOT EXISTS "camp_movimientos_caja_inscripcion_id_idx" ON "camp_movimientos_caja"("inscripcion_id");
CREATE UNIQUE INDEX IF NOT EXISTS "camp_grupos_legacy_clave_key" ON "camp_grupos"("legacy_clave");
CREATE UNIQUE INDEX IF NOT EXISTS "camp_vehiculos_legacy_saac_id_key" ON "camp_vehiculos"("legacy_saac_id");
CREATE UNIQUE INDEX IF NOT EXISTS "camp_cronograma_categorias_legacy_saac_id_key" ON "camp_cronograma_categorias"("legacy_saac_id");
CREATE UNIQUE INDEX IF NOT EXISTS "camp_cronograma_actividades_legacy_saac_id_key" ON "camp_cronograma_actividades"("legacy_saac_id");
