ALTER TABLE "public"."personas"
  ADD COLUMN IF NOT EXISTS "domicilio" VARCHAR(255),
  ADD COLUMN IF NOT EXISTS "tutor_nombre" VARCHAR(200),
  ADD COLUMN IF NOT EXISTS "telefono_emergencia" VARCHAR(50);
