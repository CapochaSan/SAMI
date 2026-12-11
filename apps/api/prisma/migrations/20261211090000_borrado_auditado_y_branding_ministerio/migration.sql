-- Borrado lógico auditado de Persona (por error con nota obligatoria) y personalización de Ministerios (color y logo)

ALTER TABLE "personas"
  ADD COLUMN "eliminado" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "motivo_eliminacion" TEXT,
  ADD COLUMN "eliminado_por_id" VARCHAR(64),
  ADD COLUMN "fecha_eliminacion" TIMESTAMP(3);

CREATE INDEX "personas_eliminado_idx" ON "personas"("eliminado");

ALTER TABLE "ministerios"
  ADD COLUMN "color_acento" VARCHAR(16) NOT NULL DEFAULT '#005A70',
  ADD COLUMN "logo_url" VARCHAR(500);
