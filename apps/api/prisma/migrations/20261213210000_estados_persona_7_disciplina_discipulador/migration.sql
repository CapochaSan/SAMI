-- Bloque 2: Ciclo de vida de Persona de 7 estados (elimina LIDER_ACTIVO, agrega TRASLADADO y FALLECIDO),
-- campos barrio_zona, discipulador_id y bandera pastoral de disciplina (en_disciplina, fecha_inicio_disciplina, motivo_disciplina).

-- 1. Crear el nuevo enum de 7 estados
CREATE TYPE "EstadoPersonaDb_new" AS ENUM (
  'VISITANTE_NUEVO',
  'ASISTENTE_RECURRENTE',
  'EN_DISCIPULADO',
  'MIEMBRO_BAUTIZADO',
  'INACTIVO',
  'TRASLADADO',
  'FALLECIDO'
);

-- 2. Quitar default temporalmente en personas.estado
ALTER TABLE "personas" ALTER COLUMN "estado" DROP DEFAULT;

-- 3. Migrar valores existentes (LIDER_ACTIVO -> MIEMBRO_BAUTIZADO) en personas y seguimientos_operativos
ALTER TABLE "personas"
  ALTER COLUMN "estado" TYPE "EstadoPersonaDb_new"
  USING (
    CASE
      WHEN "estado"::text = 'LIDER_ACTIVO' THEN 'MIEMBRO_BAUTIZADO'
      ELSE "estado"::text
    END
  )::"EstadoPersonaDb_new";

ALTER TABLE "personas"
  ALTER COLUMN "estado_previo" TYPE "EstadoPersonaDb_new"
  USING (
    CASE
      WHEN "estado_previo" IS NULL THEN NULL
      WHEN "estado_previo"::text = 'LIDER_ACTIVO' THEN 'MIEMBRO_BAUTIZADO'
      ELSE "estado_previo"::text
    END
  )::"EstadoPersonaDb_new";

ALTER TABLE "seguimientos_operativos"
  ALTER COLUMN "estado_anterior" TYPE "EstadoPersonaDb_new"
  USING (
    CASE
      WHEN "estado_anterior" IS NULL THEN NULL
      WHEN "estado_anterior"::text = 'LIDER_ACTIVO' THEN 'MIEMBRO_BAUTIZADO'
      ELSE "estado_anterior"::text
    END
  )::"EstadoPersonaDb_new";

ALTER TABLE "seguimientos_operativos"
  ALTER COLUMN "estado_nuevo" TYPE "EstadoPersonaDb_new"
  USING (
    CASE
      WHEN "estado_nuevo" IS NULL THEN NULL
      WHEN "estado_nuevo"::text = 'LIDER_ACTIVO' THEN 'MIEMBRO_BAUTIZADO'
      ELSE "estado_nuevo"::text
    END
  )::"EstadoPersonaDb_new";

-- 4. Reemplazar el tipo enum anterior y restaurar el default
DROP TYPE "EstadoPersonaDb";
ALTER TYPE "EstadoPersonaDb_new" RENAME TO "EstadoPersonaDb";
ALTER TABLE "personas" ALTER COLUMN "estado" SET DEFAULT 'VISITANTE_NUEVO'::"EstadoPersonaDb";

-- 5. Nuevas columnas en personas (barrio_zona, discipulador_id, disciplina pastoral)
ALTER TABLE "personas"
  ADD COLUMN IF NOT EXISTS "barrio_zona" VARCHAR(120),
  ADD COLUMN IF NOT EXISTS "discipulador_id" VARCHAR(64),
  ADD COLUMN IF NOT EXISTS "en_disciplina" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "fecha_inicio_disciplina" DATE,
  ADD COLUMN IF NOT EXISTS "motivo_disciplina" TEXT;

-- 6. Clave foránea auto-referencial e índice para discipulador_id
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'personas_discipulador_id_fkey'
  ) THEN
    ALTER TABLE "personas"
      ADD CONSTRAINT "personas_discipulador_id_fkey"
      FOREIGN KEY ("discipulador_id")
      REFERENCES "personas"("id")
      ON DELETE SET NULL
      ON UPDATE CASCADE;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS "personas_discipulador_id_idx" ON "personas"("discipulador_id");
