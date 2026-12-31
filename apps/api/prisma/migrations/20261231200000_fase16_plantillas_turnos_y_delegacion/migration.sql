-- Fase 16 (v2.10.0): Plantillas de Grupos de Tareas de Turnos, Lazy Materialization y Delegación Puntual

-- 1. Delegación puntual de gestión de turnos en asignaciones_ministerio
ALTER TABLE "asignaciones_ministerio"
  ADD COLUMN IF NOT EXISTS "puede_gestionar_turnos" BOOLEAN NOT NULL DEFAULT false;

-- 2. Bandera solo_turnos en reuniones_agenda + unicidad por ocurrencia fija
ALTER TABLE "reuniones_agenda"
  ADD COLUMN IF NOT EXISTS "solo_turnos" BOOLEAN NOT NULL DEFAULT false;

CREATE UNIQUE INDEX IF NOT EXISTS "reuniones_agenda_cronograma_origen_id_fecha_ocurrencia_orig_key"
  ON "reuniones_agenda"("cronograma_origen_id", "fecha_ocurrencia_original");

-- 3. Grupos de tareas repetitivas vinculados a ministerios
CREATE TABLE IF NOT EXISTS "grupos_tareas_turno" (
  "id" TEXT NOT NULL,
  "iglesia_id" TEXT NOT NULL,
  "ministerio_id" TEXT,
  "nombre" VARCHAR(100) NOT NULL,
  "descripcion" VARCHAR(200),
  "color_hex" VARCHAR(16),
  "orden" INTEGER NOT NULL DEFAULT 0,
  "activo" BOOLEAN NOT NULL DEFAULT true,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "grupos_tareas_turno_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "grupos_tareas_turno_iglesia_id_fkey"
    FOREIGN KEY ("iglesia_id") REFERENCES "iglesias"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "grupos_tareas_turno_ministerio_id_fkey"
    FOREIGN KEY ("ministerio_id") REFERENCES "ministerios"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "grupos_tareas_turno_iglesia_id_orden_idx"
  ON "grupos_tareas_turno"("iglesia_id", "orden");
CREATE INDEX IF NOT EXISTS "grupos_tareas_turno_ministerio_id_idx"
  ON "grupos_tareas_turno"("ministerio_id");

-- 4. Tareas repetitivas dentro de cada grupo con cupo configurable
CREATE TABLE IF NOT EXISTS "tareas_turno_plantilla" (
  "id" TEXT NOT NULL,
  "grupo_tareas_id" TEXT NOT NULL,
  "nombre" VARCHAR(100) NOT NULL,
  "cupo_maximo" INTEGER DEFAULT 1,
  "orden" INTEGER NOT NULL DEFAULT 0,
  "activa" BOOLEAN NOT NULL DEFAULT true,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "tareas_turno_plantilla_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "tareas_turno_plantilla_grupo_tareas_id_fkey"
    FOREIGN KEY ("grupo_tareas_id") REFERENCES "grupos_tareas_turno"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "tareas_turno_plantilla_grupo_tareas_id_orden_idx"
  ON "tareas_turno_plantilla"("grupo_tareas_id", "orden");

-- 5. Suscripciones por defecto de grupos a rutinas fijas (cronogramas_actividad)
CREATE TABLE IF NOT EXISTS "cronograma_grupos_tareas" (
  "id" TEXT NOT NULL,
  "cronograma_actividad_id" TEXT NOT NULL,
  "grupo_tareas_id" TEXT NOT NULL,
  "orden" INTEGER NOT NULL DEFAULT 0,
  CONSTRAINT "cronograma_grupos_tareas_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "cronograma_grupos_tareas_cronograma_actividad_id_fkey"
    FOREIGN KEY ("cronograma_actividad_id") REFERENCES "cronogramas_actividad"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "cronograma_grupos_tareas_grupo_tareas_id_fkey"
    FOREIGN KEY ("grupo_tareas_id") REFERENCES "grupos_tareas_turno"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "cronograma_grupos_tareas_cronograma_actividad_id_grupo_tare_key"
  ON "cronograma_grupos_tareas"("cronograma_actividad_id", "grupo_tareas_id");
CREATE INDEX IF NOT EXISTS "cronograma_grupos_tareas_grupo_tareas_id_idx"
  ON "cronograma_grupos_tareas"("grupo_tareas_id");

-- 6. Grupos asociados a una reunión concreta / ocurrencia materializada
CREATE TABLE IF NOT EXISTS "reunion_grupos_tareas" (
  "id" TEXT NOT NULL,
  "reunion_agenda_id" TEXT NOT NULL,
  "grupo_tareas_id" TEXT NOT NULL,
  "orden" INTEGER NOT NULL DEFAULT 0,
  CONSTRAINT "reunion_grupos_tareas_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "reunion_grupos_tareas_reunion_agenda_id_fkey"
    FOREIGN KEY ("reunion_agenda_id") REFERENCES "reuniones_agenda"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "reunion_grupos_tareas_grupo_tareas_id_fkey"
    FOREIGN KEY ("grupo_tareas_id") REFERENCES "grupos_tareas_turno"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "reunion_grupos_tareas_reunion_agenda_id_grupo_tareas_id_key"
  ON "reunion_grupos_tareas"("reunion_agenda_id", "grupo_tareas_id");
CREATE INDEX IF NOT EXISTS "reunion_grupos_tareas_grupo_tareas_id_idx"
  ON "reunion_grupos_tareas"("grupo_tareas_id");

-- 7. FKs aditivas en asignaciones_turno_reunion (preserva filas históricas con NULL)
ALTER TABLE "asignaciones_turno_reunion"
  ADD COLUMN IF NOT EXISTS "grupo_tareas_id" TEXT,
  ADD COLUMN IF NOT EXISTS "tarea_plantilla_id" TEXT;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'asignaciones_turno_reunion_grupo_tareas_id_fkey'
  ) THEN
    ALTER TABLE "asignaciones_turno_reunion"
      ADD CONSTRAINT "asignaciones_turno_reunion_grupo_tareas_id_fkey"
      FOREIGN KEY ("grupo_tareas_id") REFERENCES "grupos_tareas_turno"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'asignaciones_turno_reunion_tarea_plantilla_id_fkey'
  ) THEN
    ALTER TABLE "asignaciones_turno_reunion"
      ADD CONSTRAINT "asignaciones_turno_reunion_tarea_plantilla_id_fkey"
      FOREIGN KEY ("tarea_plantilla_id") REFERENCES "tareas_turno_plantilla"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS "asignaciones_turno_reunion_reunion_agenda_id_grupo_tareas_i_idx"
  ON "asignaciones_turno_reunion"("reunion_agenda_id", "grupo_tareas_id");
CREATE INDEX IF NOT EXISTS "asignaciones_turno_reunion_tarea_plantilla_id_idx"
  ON "asignaciones_turno_reunion"("tarea_plantilla_id");
