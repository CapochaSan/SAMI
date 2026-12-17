CREATE TABLE IF NOT EXISTS "espacios_comunes" (
  "id" TEXT NOT NULL,
  "iglesia_id" TEXT NOT NULL,
  "nombre" VARCHAR(120) NOT NULL,
  "capacidad" INTEGER,
  "activo" BOOLEAN NOT NULL DEFAULT true,
  "creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "actualizado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "espacios_comunes_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "espacios_comunes_iglesia_id_fkey" FOREIGN KEY ("iglesia_id") REFERENCES "iglesias"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "espacios_comunes_iglesia_id_activo_idx" ON "espacios_comunes"("iglesia_id", "activo");

CREATE TABLE IF NOT EXISTS "periodos_receso" (
  "id" TEXT NOT NULL,
  "iglesia_id" TEXT NOT NULL,
  "ministerio_id" TEXT,
  "celula_id" TEXT,
  "titulo" VARCHAR(160) NOT NULL,
  "fecha_inicio" DATE NOT NULL,
  "fecha_fin" DATE NOT NULL,
  "creado_por_id" VARCHAR(64) NOT NULL,
  "creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "periodos_receso_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "periodos_receso_iglesia_id_fkey" FOREIGN KEY ("iglesia_id") REFERENCES "iglesias"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "periodos_receso_ministerio_id_fkey" FOREIGN KEY ("ministerio_id") REFERENCES "ministerios"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "periodos_receso_iglesia_id_fecha_inicio_fecha_fin_idx" ON "periodos_receso"("iglesia_id", "fecha_inicio", "fecha_fin");

ALTER TABLE "cronogramas_actividad"
  ADD COLUMN IF NOT EXISTS "semanas_excluidas" VARCHAR(40) NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS "espacio_comun_id" TEXT,
  ADD COLUMN IF NOT EXISTS "lugar_libre" VARCHAR(140) NOT NULL DEFAULT '';

ALTER TABLE "reuniones_agenda"
  ADD COLUMN IF NOT EXISTS "espacio_comun_id" TEXT,
  ADD COLUMN IF NOT EXISTS "lugar_libre" VARCHAR(140) NOT NULL DEFAULT '';
