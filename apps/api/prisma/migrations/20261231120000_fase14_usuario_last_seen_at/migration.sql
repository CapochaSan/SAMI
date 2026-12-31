-- Fase 14: Presencia en tiempo real (Super-Admin)
-- Migración aditiva e idempotente

ALTER TABLE "usuarios"
  ADD COLUMN IF NOT EXISTS "last_seen_at" TIMESTAMP(3);

CREATE INDEX IF NOT EXISTS "usuarios_iglesia_id_last_seen_at_idx"
  ON "usuarios"("iglesia_id", "last_seen_at");
