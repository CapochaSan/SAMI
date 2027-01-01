-- Fase 20 (v2.15.0): Plan de Lectura Anual Personal (365 días, lectura parcial NT/AT/Complementario)

CREATE TABLE IF NOT EXISTS "plan_lectura_dias" (
  "dia_del_anio" INTEGER NOT NULL,
  "mes" INTEGER NOT NULL,
  "dia" INTEGER NOT NULL,
  "pasaje_nt" VARCHAR(80) NOT NULL,
  "pasaje_at" VARCHAR(80) NOT NULL,
  "pasaje_complementario" VARCHAR(80) NOT NULL,

  CONSTRAINT "plan_lectura_dias_pkey" PRIMARY KEY ("dia_del_anio")
);

CREATE UNIQUE INDEX IF NOT EXISTS "plan_lectura_dias_mes_dia_key"
  ON "plan_lectura_dias"("mes", "dia");

CREATE TABLE IF NOT EXISTS "plan_lectura_progreso" (
  "id" TEXT NOT NULL,
  "usuario_id" TEXT NOT NULL,
  "anio" INTEGER NOT NULL,
  "dia_del_anio" INTEGER NOT NULL,
  "nt_leido" BOOLEAN NOT NULL DEFAULT false,
  "at_leido" BOOLEAN NOT NULL DEFAULT false,
  "complementario_leido" BOOLEAN NOT NULL DEFAULT false,
  "completado_en" TIMESTAMP(3),
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "plan_lectura_progreso_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "plan_lectura_progreso_usuario_id_anio_dia_del_anio_key"
  ON "plan_lectura_progreso"("usuario_id", "anio", "dia_del_anio");

CREATE INDEX IF NOT EXISTS "plan_lectura_progreso_usuario_id_anio_idx"
  ON "plan_lectura_progreso"("usuario_id", "anio");

CREATE TABLE IF NOT EXISTS "plan_lectura_preferencias" (
  "id" TEXT NOT NULL,
  "usuario_id" TEXT NOT NULL,
  "recordatorio_activo" BOOLEAN NOT NULL DEFAULT false,
  "hora_recordatorio" VARCHAR(5) NOT NULL DEFAULT '08:00',
  "ultimo_recordatorio_fecha" VARCHAR(10),
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "plan_lectura_preferencias_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "plan_lectura_preferencias_usuario_id_key"
  ON "plan_lectura_preferencias"("usuario_id");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'plan_lectura_progreso_usuario_id_fkey'
  ) THEN
    ALTER TABLE "plan_lectura_progreso"
      ADD CONSTRAINT "plan_lectura_progreso_usuario_id_fkey"
      FOREIGN KEY ("usuario_id") REFERENCES "usuarios"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'plan_lectura_progreso_dia_del_anio_fkey'
  ) THEN
    ALTER TABLE "plan_lectura_progreso"
      ADD CONSTRAINT "plan_lectura_progreso_dia_del_anio_fkey"
      FOREIGN KEY ("dia_del_anio") REFERENCES "plan_lectura_dias"("dia_del_anio") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'plan_lectura_preferencias_usuario_id_fkey'
  ) THEN
    ALTER TABLE "plan_lectura_preferencias"
      ADD CONSTRAINT "plan_lectura_preferencias_usuario_id_fkey"
      FOREIGN KEY ("usuario_id") REFERENCES "usuarios"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;
