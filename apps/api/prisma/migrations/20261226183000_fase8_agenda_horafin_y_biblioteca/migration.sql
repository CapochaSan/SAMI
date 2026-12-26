-- Fase 8: horaFin / fechaHoraFin en Agenda y Células + Biblioteca General de la Iglesia
-- Migración 100% idempotente compatible con bases pobladas.

-- 1. Horarios de finalización en Agenda y Células
ALTER TABLE "cronogramas_actividad" ADD COLUMN IF NOT EXISTS "hora_fin" VARCHAR(5);
ALTER TABLE "celulas" ADD COLUMN IF NOT EXISTS "hora_fin" VARCHAR(10);
ALTER TABLE "encuentros_celula" ADD COLUMN IF NOT EXISTS "fecha_hora_fin" TIMESTAMP(3);

-- 2. Biblioteca General: columnas unificadas en "materiales"
ALTER TABLE "materiales" ADD COLUMN IF NOT EXISTS "es_publico_iglesia" BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE "materiales" ADD COLUMN IF NOT EXISTS "solo_lideres" BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE "materiales" ADD COLUMN IF NOT EXISTS "categoria" VARCHAR(40);
ALTER TABLE "materiales" ADD COLUMN IF NOT EXISTS "autor_nombre" VARCHAR(140);

-- Backfill seguro e idempotente de materiales existentes
UPDATE "materiales"
SET "es_publico_iglesia" = TRUE
WHERE "visibilidad" = 'PUBLICO_IGLESIA'
  AND "alcance" = 'GLOBAL_IGLESIA'
  AND "es_publico_iglesia" = FALSE;

UPDATE "materiales"
SET "solo_lideres" = TRUE
WHERE "visibilidad" IN ('SOLO_LIDERES_CELULA', 'SOLO_PASTORES')
  AND "solo_lideres" = FALSE;

UPDATE "materiales"
SET "categoria" = CASE
  WHEN "tipo" = 'GUIA_CELULA' THEN 'GUIA_CELULA'
  WHEN "tipo" = 'ESTUDIO_BIBLICO' THEN 'ESTUDIO_BIBLICO'
  WHEN "tipo" = 'ESCUELA_BIBLICA' THEN 'CAPACITACION'
  WHEN "tipo" = 'DISCIPULADO' THEN 'DEVOCIONAL'
  WHEN "tipo" IN ('VIDEO_ENLACE', 'RECURSO_AUDIO') THEN 'LIBRO_MEDIA'
  ELSE 'RECURSO_MINISTERIAL'
END
WHERE "categoria" IS NULL;

-- 3. Tabla pivote Material <-> Ministerio (gestión cruzada sin duplicar archivos)
CREATE TABLE IF NOT EXISTS "materiales_biblioteca_ministerio" (
  "id" TEXT NOT NULL,
  "material_id" TEXT NOT NULL,
  "ministerio_id" TEXT NOT NULL,
  "asignado_por_usuario_id" VARCHAR(64),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "materiales_biblioteca_ministerio_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "materiales_biblioteca_ministerio_material_id_fkey"
    FOREIGN KEY ("material_id") REFERENCES "materiales"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "materiales_biblioteca_ministerio_ministerio_id_fkey"
    FOREIGN KEY ("ministerio_id") REFERENCES "ministerios"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "materiales_biblioteca_ministerio_material_id_ministerio_id_key"
  ON "materiales_biblioteca_ministerio"("material_id", "ministerio_id");

CREATE INDEX IF NOT EXISTS "materiales_biblioteca_ministerio_ministerio_id_idx"
  ON "materiales_biblioteca_ministerio"("ministerio_id");

-- Backfill de ministerio_id existente hacia la tabla pivote
INSERT INTO "materiales_biblioteca_ministerio" ("id", "material_id", "ministerio_id")
SELECT md5("id" || ':' || "ministerio_id"), "id", "ministerio_id"
FROM "materiales"
WHERE "ministerio_id" IS NOT NULL
ON CONFLICT ("material_id", "ministerio_id") DO NOTHING;
