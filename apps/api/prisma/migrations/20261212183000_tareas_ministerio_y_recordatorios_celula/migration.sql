-- Recordatorio periódico de asistencia en células
ALTER TABLE "celulas"
  ADD COLUMN IF NOT EXISTS "ultimo_recordatorio_asistencia" TIMESTAMP(3);

-- Enum para estado de asignaciones de tareas de ministerio
DO $$ BEGIN
  CREATE TYPE "EstadoAsignacionTareaDb" AS ENUM ('PENDIENTE', 'CONFIRMADA', 'COMPLETADA', 'CANCELADA');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

-- Catálogo de tipos de tarea por ministerio
CREATE TABLE IF NOT EXISTS "tipos_tarea_ministerio" (
  "id" TEXT NOT NULL,
  "iglesia_id" TEXT NOT NULL,
  "ministerio_id" TEXT NOT NULL,
  "nombre" VARCHAR(100) NOT NULL,
  "descripcion" VARCHAR(300) NOT NULL DEFAULT '',
  "color" VARCHAR(16) NOT NULL DEFAULT '#005A70',
  "icono" VARCHAR(48) NOT NULL DEFAULT 'check-square',
  "activo" BOOLEAN NOT NULL DEFAULT true,
  "creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "actualizado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "tipos_tarea_ministerio_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "tipos_tarea_ministerio_iglesia_id_ministerio_id_activo_idx"
  ON "tipos_tarea_ministerio"("iglesia_id", "ministerio_id", "activo");

-- Asignaciones concretas de tareas de equipo por fecha
CREATE TABLE IF NOT EXISTS "asignaciones_tarea_ministerio" (
  "id" TEXT NOT NULL,
  "iglesia_id" TEXT NOT NULL,
  "ministerio_id" TEXT NOT NULL,
  "tipo_tarea_id" TEXT NOT NULL,
  "persona_id" TEXT NOT NULL,
  "fecha" DATE NOT NULL,
  "hora_inicio" VARCHAR(5),
  "titulo_evento" VARCHAR(140) NOT NULL DEFAULT '',
  "notas" TEXT NOT NULL DEFAULT '',
  "estado" "EstadoAsignacionTareaDb" NOT NULL DEFAULT 'PENDIENTE',
  "creado_por_id" VARCHAR(64) NOT NULL,
  "creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "actualizado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "asignaciones_tarea_ministerio_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "asignaciones_tarea_ministerio_tipo_tarea_id_fkey"
    FOREIGN KEY ("tipo_tarea_id") REFERENCES "tipos_tarea_ministerio"("id")
    ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "asignaciones_tarea_ministerio_iglesia_id_ministerio_id_fecha_idx"
  ON "asignaciones_tarea_ministerio"("iglesia_id", "ministerio_id", "fecha");
CREATE INDEX IF NOT EXISTS "asignaciones_tarea_ministerio_persona_id_fecha_idx"
  ON "asignaciones_tarea_ministerio"("persona_id", "fecha");
CREATE INDEX IF NOT EXISTS "asignaciones_tarea_ministerio_tipo_tarea_id_idx"
  ON "asignaciones_tarea_ministerio"("tipo_tarea_id");
