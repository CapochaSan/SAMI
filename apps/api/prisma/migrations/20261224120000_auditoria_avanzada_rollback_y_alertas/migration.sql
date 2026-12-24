-- Fase 5 A.4: Auditoría avanzada, soporte de reversión y reglas de alerta configurables
ALTER TABLE "auditoria_sistema"
ADD COLUMN IF NOT EXISTS "reversible" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN IF NOT EXISTS "revertido" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN IF NOT EXISTS "revertido_en" TIMESTAMP(3),
ADD COLUMN IF NOT EXISTS "revertido_por_usuario_id" VARCHAR(64),
ADD COLUMN IF NOT EXISTS "evento_reversion_id" VARCHAR(64);

CREATE INDEX IF NOT EXISTS "auditoria_sistema_revertido_idx" ON "auditoria_sistema"("revertido");
CREATE INDEX IF NOT EXISTS "auditoria_sistema_entidad_entidad_id_idx" ON "auditoria_sistema"("entidad", "entidad_id");

ALTER TABLE "preferencias_notificacion_admin"
ADD COLUMN IF NOT EXISTS "reglas_auditoria" JSONB;
