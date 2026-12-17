ALTER TABLE "procesos_pastorales"
  ADD COLUMN IF NOT EXISTS "fecha_inicio" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "fecha_fin" TIMESTAMP(3);
