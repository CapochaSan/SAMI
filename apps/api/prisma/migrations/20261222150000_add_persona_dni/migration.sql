-- Add DNI candidate key to personas for SAMI <-> SAAC integration
ALTER TABLE "personas" ADD COLUMN IF NOT EXISTS "dni" VARCHAR(20);
CREATE UNIQUE INDEX IF NOT EXISTS "personas_dni_key" ON "personas"("dni");
