-- Fase 13 del Ecosistema Unificado (SAAC): Constructor Visual 2D (SVG) + Pines Personalizados
-- Migración 100% aditiva e idempotente sobre `camp_campamentos` y `camp_mapa_pines`.
-- Aislamiento estricto RN-06: cero FK o referencia a tablas confidenciales.

ALTER TYPE "TipoPinMapaPredio" ADD VALUE IF NOT EXISTS 'SUM';
ALTER TYPE "TipoPinMapaPredio" ADD VALUE IF NOT EXISTS 'PILETA';
ALTER TYPE "TipoPinMapaPredio" ADD VALUE IF NOT EXISTS 'CANCHA';
ALTER TYPE "TipoPinMapaPredio" ADD VALUE IF NOT EXISTS 'PERSONALIZADO';

ALTER TABLE "camp_campamentos"
  ADD COLUMN IF NOT EXISTS "mapa_modo" VARCHAR(20) NOT NULL DEFAULT 'IMAGEN',
  ADD COLUMN IF NOT EXISTS "mapa_elementos_json" JSONB,
  ADD COLUMN IF NOT EXISTS "mapa_config_json" JSONB;

ALTER TABLE "camp_mapa_pines"
  ADD COLUMN IF NOT EXISTS "icono_personalizado" VARCHAR(60),
  ADD COLUMN IF NOT EXISTS "color_hex" VARCHAR(16);
