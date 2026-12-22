-- Agregar flag es_super_admin en usuarios y extender preferencias_notificacion_admin
ALTER TABLE "usuarios"
ADD COLUMN IF NOT EXISTS "es_super_admin" BOOLEAN NOT NULL DEFAULT false;

UPDATE "usuarios"
SET "es_super_admin" = true
WHERE LOWER("email") = 'santyvagnich@gmail.com';

ALTER TABLE "preferencias_notificacion_admin"
ADD COLUMN IF NOT EXISTS "invitacion_canjeada_email" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN IF NOT EXISTS "invitacion_canjeada_push" BOOLEAN NOT NULL DEFAULT true;
