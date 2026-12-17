DO $$ BEGIN
  CREATE TYPE "RolEnSubgrupoDb" AS ENUM ('ENCARGADO_CLASE', 'MAESTRO', 'ALUMNO');
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

ALTER TABLE "ministerios"
  ADD COLUMN IF NOT EXISTS "admite_subgrupos" BOOLEAN NOT NULL DEFAULT false;

CREATE TABLE IF NOT EXISTS "subgrupos_ministerio" (
  "id" TEXT NOT NULL,
  "iglesia_id" TEXT NOT NULL,
  "ministerio_id" TEXT NOT NULL,
  "nombre" VARCHAR(120) NOT NULL,
  "descripcion" TEXT NOT NULL DEFAULT '',
  "edad_minima" INTEGER,
  "edad_maxima" INTEGER,
  "espacio_comun_id" TEXT,
  "lugar_libre" VARCHAR(140) NOT NULL DEFAULT '',
  "activo" BOOLEAN NOT NULL DEFAULT true,
  "creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "actualizado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "subgrupos_ministerio_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "subgrupos_ministerio_iglesia_id_fkey" FOREIGN KEY ("iglesia_id") REFERENCES "iglesias"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "subgrupos_ministerio_ministerio_id_fkey" FOREIGN KEY ("ministerio_id") REFERENCES "ministerios"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "subgrupos_ministerio_espacio_comun_id_fkey" FOREIGN KEY ("espacio_comun_id") REFERENCES "espacios_comunes"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "subgrupos_ministerio_iglesia_id_ministerio_id_activo_idx"
  ON "subgrupos_ministerio"("iglesia_id", "ministerio_id", "activo");

CREATE TABLE IF NOT EXISTS "asignaciones_subgrupo" (
  "id" TEXT NOT NULL,
  "subgrupo_id" TEXT NOT NULL,
  "persona_id" TEXT NOT NULL,
  "rol" "RolEnSubgrupoDb" NOT NULL,
  "activo" BOOLEAN NOT NULL DEFAULT true,
  "suspendida_por_disciplina" BOOLEAN NOT NULL DEFAULT false,
  "fecha_alta" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "fecha_baja" TIMESTAMP(3),
  CONSTRAINT "asignaciones_subgrupo_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "asignaciones_subgrupo_subgrupo_id_fkey" FOREIGN KEY ("subgrupo_id") REFERENCES "subgrupos_ministerio"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "asignaciones_subgrupo_persona_id_fkey" FOREIGN KEY ("persona_id") REFERENCES "personas"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "asignaciones_subgrupo_subgrupo_id_persona_id_rol_key"
  ON "asignaciones_subgrupo"("subgrupo_id", "persona_id", "rol");
CREATE INDEX IF NOT EXISTS "asignaciones_subgrupo_persona_id_activo_idx"
  ON "asignaciones_subgrupo"("persona_id", "activo");

CREATE TABLE IF NOT EXISTS "encuentros_subgrupo" (
  "id" TEXT NOT NULL,
  "subgrupo_id" TEXT NOT NULL,
  "fecha" TIMESTAMP(3) NOT NULL,
  "tema_biblico" VARCHAR(200) NOT NULL DEFAULT '',
  "nota_general" TEXT NOT NULL DEFAULT '',
  "creado_por_id" VARCHAR(64) NOT NULL,
  "creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "encuentros_subgrupo_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "encuentros_subgrupo_subgrupo_id_fkey" FOREIGN KEY ("subgrupo_id") REFERENCES "subgrupos_ministerio"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "encuentros_subgrupo_subgrupo_id_fecha_idx"
  ON "encuentros_subgrupo"("subgrupo_id", "fecha");

CREATE TABLE IF NOT EXISTS "asistencias_subgrupo" (
  "id" TEXT NOT NULL,
  "encuentro_id" TEXT NOT NULL,
  "persona_id" TEXT NOT NULL,
  "presente" BOOLEAN NOT NULL,
  CONSTRAINT "asistencias_subgrupo_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "asistencias_subgrupo_encuentro_id_fkey" FOREIGN KEY ("encuentro_id") REFERENCES "encuentros_subgrupo"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "asistencias_subgrupo_persona_id_fkey" FOREIGN KEY ("persona_id") REFERENCES "personas"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "asistencias_subgrupo_encuentro_id_persona_id_key"
  ON "asistencias_subgrupo"("encuentro_id", "persona_id");
