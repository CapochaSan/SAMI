-- Fase 11: Favoritos y "En lectura" por usuario sobre materiales de Biblioteca
-- Migración 100% aditiva e idempotente

CREATE TABLE IF NOT EXISTS "materiales_usuario_estado" (
  "id" TEXT NOT NULL,
  "usuario_id" TEXT NOT NULL,
  "material_id" TEXT NOT NULL,
  "ministerio_id" TEXT,
  "es_favorito" BOOLEAN NOT NULL DEFAULT false,
  "en_lectura" BOOLEAN NOT NULL DEFAULT false,
  "actualizado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "materiales_usuario_estado_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "materiales_usuario_estado_usuario_id_material_id_key"
  ON "materiales_usuario_estado"("usuario_id", "material_id");

CREATE INDEX IF NOT EXISTS "materiales_usuario_estado_usuario_id_en_lectura_idx"
  ON "materiales_usuario_estado"("usuario_id", "en_lectura");

CREATE INDEX IF NOT EXISTS "materiales_usuario_estado_usuario_id_es_favorito_idx"
  ON "materiales_usuario_estado"("usuario_id", "es_favorito");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'materiales_usuario_estado_usuario_id_fkey'
  ) THEN
    ALTER TABLE "materiales_usuario_estado"
      ADD CONSTRAINT "materiales_usuario_estado_usuario_id_fkey"
      FOREIGN KEY ("usuario_id") REFERENCES "usuarios"("id")
      ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'materiales_usuario_estado_material_id_fkey'
  ) THEN
    ALTER TABLE "materiales_usuario_estado"
      ADD CONSTRAINT "materiales_usuario_estado_material_id_fkey"
      FOREIGN KEY ("material_id") REFERENCES "materiales"("id")
      ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'materiales_usuario_estado_ministerio_id_fkey'
  ) THEN
    ALTER TABLE "materiales_usuario_estado"
      ADD CONSTRAINT "materiales_usuario_estado_ministerio_id_fkey"
      FOREIGN KEY ("ministerio_id") REFERENCES "ministerios"("id")
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;
