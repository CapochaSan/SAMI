-- SAMI v2.0.0 Fase 3: Backend completo de campamentos (roles MEDICO/PIEZAS, sync agenda, ficha emergencia)

ALTER TYPE "RolEquipoCampamento" ADD VALUE IF NOT EXISTS 'MEDICO';
ALTER TYPE "RolEquipoCampamento" ADD VALUE IF NOT EXISTS 'PIEZAS';

ALTER TABLE "camp_campamentos"
  ADD COLUMN IF NOT EXISTS "sincronizar_agenda_sami" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "emergencia_info" JSONB;
