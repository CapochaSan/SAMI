-- Fase 16B (v2.10.1): Diferenciación de tareas y cupos por rutina fija (almacenamiento esparcido)

CREATE TABLE IF NOT EXISTS "cronograma_grupo_tareas_config" (
  "id" TEXT NOT NULL,
  "cronograma_grupo_tareas_id" TEXT NOT NULL,
  "tarea_plantilla_id" TEXT NOT NULL,
  "habilitada" BOOLEAN NOT NULL DEFAULT true,
  "cupo_maximo_override" INTEGER,
  CONSTRAINT "cronograma_grupo_tareas_config_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "cronograma_grupo_tareas_config_cronograma_grupo_tareas_id_fkey"
    FOREIGN KEY ("cronograma_grupo_tareas_id") REFERENCES "cronograma_grupos_tareas"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "cronograma_grupo_tareas_config_tarea_plantilla_id_fkey"
    FOREIGN KEY ("tarea_plantilla_id") REFERENCES "tareas_turno_plantilla"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "cronograma_grupo_tareas_config_cronograma_grupo_tareas_id_t_key"
  ON "cronograma_grupo_tareas_config"("cronograma_grupo_tareas_id", "tarea_plantilla_id");
CREATE INDEX IF NOT EXISTS "cronograma_grupo_tareas_config_cronograma_grupo_tareas_id_idx"
  ON "cronograma_grupo_tareas_config"("cronograma_grupo_tareas_id");
