-- Disciplina pastoral: suspensión reversible de servicio y nota de levantamiento obligatoria.
ALTER TABLE "asignaciones_ministerio"
  ADD COLUMN IF NOT EXISTS "suspendida_por_disciplina" BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE "integrantes_celula"
  ADD COLUMN IF NOT EXISTS "suspendida_por_disciplina" BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE "personas"
  ADD COLUMN IF NOT EXISTS "nota_levantamiento_disciplina" TEXT,
  ADD COLUMN IF NOT EXISTS "fecha_levantamiento_disciplina" DATE;
