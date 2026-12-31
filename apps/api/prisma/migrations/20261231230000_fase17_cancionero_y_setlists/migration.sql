-- Fase 17 (v2.12.0): Cancionero Congregacional y Setlists por Reunión
-- Migración 100% aditiva e idempotente (aislada de RN-06).

CREATE TABLE IF NOT EXISTS "canciones" (
    "id" TEXT NOT NULL,
    "iglesia_id" TEXT NOT NULL,
    "origen_externo_id" VARCHAR(80),
    "titulo" VARCHAR(200) NOT NULL,
    "titulo_normalizado" VARCHAR(220) NOT NULL,
    "artista" VARCHAR(140),
    "autor" VARCHAR(140),
    "tonalidad_base" VARCHAR(16),
    "bpm" INTEGER,
    "compas" VARCHAR(16),
    "letra_limpia" TEXT NOT NULL DEFAULT '',
    "letra_con_acordes" TEXT,
    "formato_acordes" VARCHAR(20) NOT NULL DEFAULT 'LINEAS',
    "url_youtube" VARCHAR(500),
    "url_spotify" VARCHAR(500),
    "notas" TEXT,
    "etiquetas" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    "activa" BOOLEAN NOT NULL DEFAULT true,
    "creado_por_id" TEXT NOT NULL,
    "creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizado_en" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "canciones_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "reunion_canciones" (
    "id" TEXT NOT NULL,
    "reunion_agenda_id" TEXT NOT NULL,
    "cancion_id" TEXT NOT NULL,
    "orden" INTEGER NOT NULL DEFAULT 0,
    "tonalidad_fecha" VARCHAR(16),
    "notas_equipo" VARCHAR(300),
    "agregado_por_id" TEXT NOT NULL,
    "creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizado_en" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "reunion_canciones_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "canciones_iglesia_id_activa_titulo_normalizado_idx"
  ON "canciones"("iglesia_id", "activa", "titulo_normalizado");

CREATE INDEX IF NOT EXISTS "canciones_iglesia_id_origen_externo_id_idx"
  ON "canciones"("iglesia_id", "origen_externo_id");

CREATE INDEX IF NOT EXISTS "canciones_iglesia_id_tonalidad_base_idx"
  ON "canciones"("iglesia_id", "tonalidad_base");

CREATE INDEX IF NOT EXISTS "canciones_etiquetas_gin_idx"
  ON "canciones" USING GIN ("etiquetas");

CREATE INDEX IF NOT EXISTS "reunion_canciones_reunion_agenda_id_orden_idx"
  ON "reunion_canciones"("reunion_agenda_id", "orden");

CREATE INDEX IF NOT EXISTS "reunion_canciones_cancion_id_idx"
  ON "reunion_canciones"("cancion_id");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'canciones_iglesia_id_fkey'
  ) THEN
    ALTER TABLE "canciones"
      ADD CONSTRAINT "canciones_iglesia_id_fkey"
      FOREIGN KEY ("iglesia_id") REFERENCES "iglesias"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'canciones_creado_por_id_fkey'
  ) THEN
    ALTER TABLE "canciones"
      ADD CONSTRAINT "canciones_creado_por_id_fkey"
      FOREIGN KEY ("creado_por_id") REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'reunion_canciones_reunion_agenda_id_fkey'
  ) THEN
    ALTER TABLE "reunion_canciones"
      ADD CONSTRAINT "reunion_canciones_reunion_agenda_id_fkey"
      FOREIGN KEY ("reunion_agenda_id") REFERENCES "reuniones_agenda"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'reunion_canciones_cancion_id_fkey'
  ) THEN
    ALTER TABLE "reunion_canciones"
      ADD CONSTRAINT "reunion_canciones_cancion_id_fkey"
      FOREIGN KEY ("cancion_id") REFERENCES "canciones"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'reunion_canciones_agregado_por_id_fkey'
  ) THEN
    ALTER TABLE "reunion_canciones"
      ADD CONSTRAINT "reunion_canciones_agregado_por_id_fkey"
      FOREIGN KEY ("agregado_por_id") REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;

-- Índice trigrama opcional sobre título normalizado (resiliente si pg_trgm no está activo)
DO $$
BEGIN
  CREATE INDEX IF NOT EXISTS "canciones_titulo_trgm_idx"
    ON "canciones" USING GIN (public.immutable_unaccent(lower("titulo")) gin_trgm_ops);
EXCEPTION WHEN OTHERS THEN
  NULL;
END $$;
