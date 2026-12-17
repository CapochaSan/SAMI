ALTER TYPE "RolSistemaDb" ADD VALUE IF NOT EXISTS 'ADMIN_SISTEMA';
ALTER TYPE "RolSistemaDb" ADD VALUE IF NOT EXISTS 'PASTOR_ANCIANO';
ALTER TYPE "EstadoVinculacionDb" ADD VALUE IF NOT EXISTS 'PENDIENTE_APROBACION';

CREATE TABLE IF NOT EXISTS "codigos_union_iglesia" (
  "id" TEXT NOT NULL,
  "iglesia_id" TEXT NOT NULL,
  "codigo" VARCHAR(24) NOT NULL,
  "creado_por_id" VARCHAR(64) NOT NULL,
  "expira_en" TIMESTAMP(3) NOT NULL,
  "max_usos" INTEGER,
  "usos_actuales" INTEGER NOT NULL DEFAULT 0,
  "requiere_aprobacion" BOOLEAN NOT NULL DEFAULT false,
  "activo" BOOLEAN NOT NULL DEFAULT true,
  "creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "codigos_union_iglesia_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "codigos_union_iglesia_codigo_key" UNIQUE ("codigo"),
  CONSTRAINT "codigos_union_iglesia_iglesia_id_fkey" FOREIGN KEY ("iglesia_id") REFERENCES "iglesias"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "codigos_union_iglesia_iglesia_id_activo_idx" ON "codigos_union_iglesia"("iglesia_id", "activo");
