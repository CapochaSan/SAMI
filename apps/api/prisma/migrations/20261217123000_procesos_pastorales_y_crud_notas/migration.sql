-- Procesos Pastorales y CRUD lógico de notas confidenciales (RN-06)
DO $$ BEGIN
  CREATE TYPE "EstadoProcesoPastoralDb" AS ENUM ('EN_CURSO', 'CONCLUIDO');
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

ALTER TYPE "TipoAlcanceComparticionDb" ADD VALUE IF NOT EXISTS 'PROCESO';
ALTER TYPE "TipoEventoAuditoriaConfidencialDb" ADD VALUE IF NOT EXISTS 'NOTA_EDITADA';
ALTER TYPE "TipoEventoAuditoriaConfidencialDb" ADD VALUE IF NOT EXISTS 'NOTA_ELIMINADA';

CREATE TABLE IF NOT EXISTS "procesos_pastorales" (
  "id" TEXT NOT NULL,
  "iglesia_id" VARCHAR(80) NOT NULL DEFAULT 'iglesia-rio-de-vida-rio-ii',
  "autor_usuario_id" VARCHAR(64) NOT NULL,
  "titulo" VARCHAR(180) NOT NULL,
  "estado" "EstadoProcesoPastoralDb" NOT NULL DEFAULT 'EN_CURSO',
  "conclusion_cifrada" TEXT,
  "fecha_conclusion" TIMESTAMP(3),
  "creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "actualizado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "procesos_pastorales_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "procesos_pastorales_iglesia_id_autor_usuario_id_estado_idx"
  ON "procesos_pastorales"("iglesia_id", "autor_usuario_id", "estado");

CREATE TABLE IF NOT EXISTS "procesos_pastorales_participantes" (
  "id" TEXT NOT NULL,
  "proceso_id" TEXT NOT NULL,
  "persona_id" TEXT NOT NULL,
  CONSTRAINT "procesos_pastorales_participantes_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "procesos_pastorales_participantes_proceso_id_fkey"
    FOREIGN KEY ("proceso_id") REFERENCES "procesos_pastorales"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "procesos_pastorales_participantes_persona_id_fkey"
    FOREIGN KEY ("persona_id") REFERENCES "personas"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "procesos_pastorales_participantes_proceso_id_persona_id_key"
  ON "procesos_pastorales_participantes"("proceso_id", "persona_id");

CREATE INDEX IF NOT EXISTS "procesos_pastorales_participantes_persona_id_idx"
  ON "procesos_pastorales_participantes"("persona_id");

ALTER TABLE "notas_pastorales_confidenciales"
  ADD COLUMN IF NOT EXISTS "proceso_id" TEXT,
  ADD COLUMN IF NOT EXISTS "eliminada" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "fecha_eliminacion" TIMESTAMP(3);

CREATE INDEX IF NOT EXISTS "notas_pastorales_confidenciales_proceso_id_idx"
  ON "notas_pastorales_confidenciales"("proceso_id");

DO $$ BEGIN
  ALTER TABLE "notas_pastorales_confidenciales"
    ADD CONSTRAINT "notas_pastorales_confidenciales_proceso_id_fkey"
    FOREIGN KEY ("proceso_id") REFERENCES "procesos_pastorales"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;
