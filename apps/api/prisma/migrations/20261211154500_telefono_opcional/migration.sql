-- Permitir teléfono opcional en personas (niños, adolescentes o miembros sin celular propio)
ALTER TABLE "public"."personas"
  ALTER COLUMN "telefono_normalizado" DROP NOT NULL;
