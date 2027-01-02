-- Fase 21 (v2.17.0): Portal de Miembros (Anuncios, Contactos e Info Institucional)
-- Migración 100% aditiva e idempotente.

ALTER TABLE "iglesias"
  ADD COLUMN IF NOT EXISTS "info_portal_json" JSONB;

CREATE TABLE IF NOT EXISTS "anuncios_iglesia" (
  "id" TEXT NOT NULL,
  "iglesia_id" TEXT NOT NULL,
  "titulo" VARCHAR(140) NOT NULL,
  "cuerpo" VARCHAR(1000) NOT NULL,
  "fijado" BOOLEAN NOT NULL DEFAULT false,
  "visible" BOOLEAN NOT NULL DEFAULT true,
  "expira_en" TIMESTAMP(3),
  "enlace_ruta" VARCHAR(255),
  "creado_por_usuario_id" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "anuncios_iglesia_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "anuncios_iglesia_iglesia_id_visible_fijado_created_at_idx"
  ON "anuncios_iglesia"("iglesia_id", "visible", "fijado", "created_at");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'anuncios_iglesia_iglesia_id_fkey'
  ) THEN
    ALTER TABLE "anuncios_iglesia"
      ADD CONSTRAINT "anuncios_iglesia_iglesia_id_fkey"
      FOREIGN KEY ("iglesia_id") REFERENCES "iglesias"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'anuncios_iglesia_creado_por_usuario_id_fkey'
  ) THEN
    ALTER TABLE "anuncios_iglesia"
      ADD CONSTRAINT "anuncios_iglesia_creado_por_usuario_id_fkey"
      FOREIGN KEY ("creado_por_usuario_id") REFERENCES "usuarios"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS "contactos_iglesia" (
  "id" TEXT NOT NULL,
  "iglesia_id" TEXT NOT NULL,
  "area" VARCHAR(80) NOT NULL,
  "nombre" VARCHAR(100),
  "telefono" VARCHAR(40),
  "whatsapp" VARCHAR(40),
  "email" VARCHAR(120),
  "descripcion" VARCHAR(200),
  "orden" INTEGER NOT NULL DEFAULT 0,
  "visible" BOOLEAN NOT NULL DEFAULT true,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "contactos_iglesia_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "contactos_iglesia_iglesia_id_visible_orden_idx"
  ON "contactos_iglesia"("iglesia_id", "visible", "orden");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'contactos_iglesia_iglesia_id_fkey'
  ) THEN
    ALTER TABLE "contactos_iglesia"
      ADD CONSTRAINT "contactos_iglesia_iglesia_id_fkey"
      FOREIGN KEY ("iglesia_id") REFERENCES "iglesias"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;
