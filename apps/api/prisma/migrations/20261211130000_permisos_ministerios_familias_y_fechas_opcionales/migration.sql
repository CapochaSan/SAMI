-- Fase 5B: Permisos granulares por usuario/ministerio, roles Esposo/Esposa, requiere_seguimiento y fecha_visita opcional

ALTER TYPE "RolFamiliarDb" ADD VALUE IF NOT EXISTS 'ESPOSO';
ALTER TYPE "RolFamiliarDb" ADD VALUE IF NOT EXISTS 'ESPOSA';

ALTER TABLE "personas"
  ALTER COLUMN "fecha_visita" DROP NOT NULL;

ALTER TABLE "ministerios"
  ADD COLUMN IF NOT EXISTS "requiere_seguimiento" BOOLEAN NOT NULL DEFAULT true;

ALTER TABLE "usuarios"
  ADD COLUMN IF NOT EXISTS "ver_todos_ministerios" BOOLEAN NOT NULL DEFAULT false;

CREATE TYPE "NivelAccesoMinisterioDb" AS ENUM ('GESTION', 'SOLO_LECTURA');

CREATE TABLE "usuario_ministerios_acceso" (
  "id" TEXT NOT NULL,
  "usuario_id" TEXT NOT NULL,
  "ministerio_id" TEXT NOT NULL,
  "nivel_acceso" "NivelAccesoMinisterioDb" NOT NULL DEFAULT 'GESTION',
  "creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "usuario_ministerios_acceso_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "usuario_ministerios_acceso_usuario_id_fkey"
    FOREIGN KEY ("usuario_id") REFERENCES "usuarios"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "usuario_ministerios_acceso_ministerio_id_fkey"
    FOREIGN KEY ("ministerio_id") REFERENCES "ministerios"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "usuario_ministerios_acceso_usuario_id_ministerio_id_key"
  ON "usuario_ministerios_acceso"("usuario_id", "ministerio_id");
CREATE INDEX "usuario_ministerios_acceso_usuario_id_idx"
  ON "usuario_ministerios_acceso"("usuario_id");
CREATE INDEX "usuario_ministerios_acceso_ministerio_id_idx"
  ON "usuario_ministerios_acceso"("ministerio_id");
