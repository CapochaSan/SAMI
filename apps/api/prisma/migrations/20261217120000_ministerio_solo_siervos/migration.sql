-- Ministerios de servicio exclusivo (solo siervos)
ALTER TABLE "ministerios"
  ADD COLUMN IF NOT EXISTS "solo_siervos" BOOLEAN NOT NULL DEFAULT false;
