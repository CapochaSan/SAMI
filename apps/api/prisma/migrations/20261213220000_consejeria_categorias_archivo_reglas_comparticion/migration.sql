-- Bloque 3: Evolución de Consejería Confidencial (RN-06):
-- 1) Catálogo cerrado de 5 categorías de nota
-- 2) Estado de archivo (archivada, fecha_archivado)
-- 3) Reglas de compartición granular (reglas_comparticion_consejeria)
-- 4) Compromiso explícito de confidencialidad y nuevos eventos de auditoría ciega

-- 1. Reemplazar enum CategoriaNotaConfidencialDb reconvirtiendo valores existentes
CREATE TYPE "CategoriaNotaConfidencialDb_new" AS ENUM (
  'ACOMPANAMIENTO',
  'MATRIMONIAL_FAMILIAR',
  'CRISIS_SALUD',
  'DISCIPLINA',
  'SEGUIMIENTO_PASTORAL'
);

ALTER TABLE "notas_pastorales_confidenciales"
  ALTER COLUMN "categoria" DROP DEFAULT;

ALTER TABLE "notas_pastorales_confidenciales"
  ALTER COLUMN "categoria" TYPE "CategoriaNotaConfidencialDb_new"
  USING (
    CASE "categoria"::text
      WHEN 'CONSEJERIA_PASTORAL' THEN 'ACOMPANAMIENTO'
      WHEN 'FAMILIAR' THEN 'MATRIMONIAL_FAMILIAR'
      WHEN 'SALUD_EMOCIONAL' THEN 'CRISIS_SALUD'
      WHEN 'DISCIPLINA_RESTAURACION' THEN 'DISCIPLINA'
      WHEN 'OTRA' THEN 'SEGUIMIENTO_PASTORAL'
      ELSE 'ACOMPANAMIENTO'
    END
  )::"CategoriaNotaConfidencialDb_new";

DROP TYPE "CategoriaNotaConfidencialDb";
ALTER TYPE "CategoriaNotaConfidencialDb_new" RENAME TO "CategoriaNotaConfidencialDb";
ALTER TABLE "notas_pastorales_confidenciales"
  ALTER COLUMN "categoria" SET DEFAULT 'ACOMPANAMIENTO'::"CategoriaNotaConfidencialDb";

-- 2. Ampliar TipoEventoAuditoriaConfidencialDb
ALTER TYPE "TipoEventoAuditoriaConfidencialDb" ADD VALUE IF NOT EXISTS 'NOTA_ARCHIVADA';
ALTER TYPE "TipoEventoAuditoriaConfidencialDb" ADD VALUE IF NOT EXISTS 'NOTA_DESARCHIVADA';
ALTER TYPE "TipoEventoAuditoriaConfidencialDb" ADD VALUE IF NOT EXISTS 'CONFIDENCIALIDAD_ACEPTADA';

-- 3. Crear enum TipoAlcanceComparticionDb y tabla reglas_comparticion_consejeria
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'TipoAlcanceComparticionDb') THEN
    CREATE TYPE "TipoAlcanceComparticionDb" AS ENUM ('INDIVIDUAL', 'PERSONA', 'LOTE_FILTRO');
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS "reglas_comparticion_consejeria" (
  "id" TEXT NOT NULL,
  "autor_usuario_id" TEXT NOT NULL,
  "destinatario_usuario_id" TEXT NOT NULL,
  "tipo_alcance" "TipoAlcanceComparticionDb" NOT NULL DEFAULT 'INDIVIDUAL',
  "persona_id" TEXT,
  "ministerio_id" TEXT,
  "etiqueta_resumen" VARCHAR(180) NOT NULL,
  "incluir_futuras_notas" BOOLEAN NOT NULL DEFAULT false,
  "motivo" TEXT NOT NULL,
  "activa" BOOLEAN NOT NULL DEFAULT true,
  "fecha_creacion" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "fecha_revocacion" TIMESTAMP(3),
  "revocado_por_usuario_id" VARCHAR(64),
  "motivo_revocacion" TEXT,
  "fecha_aceptacion_confidencialidad" TIMESTAMP(3),
  CONSTRAINT "reglas_comparticion_consejeria_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "reglas_comparticion_consejeria_autor_usuario_id_fkey"
    FOREIGN KEY ("autor_usuario_id") REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "reglas_comparticion_consejeria_destinatario_usuario_id_fkey"
    FOREIGN KEY ("destinatario_usuario_id") REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "reglas_comparticion_autor_activa_idx"
  ON "reglas_comparticion_consejeria"("autor_usuario_id", "activa");
CREATE INDEX IF NOT EXISTS "reglas_comparticion_dest_activa_idx"
  ON "reglas_comparticion_consejeria"("destinatario_usuario_id", "activa");
CREATE INDEX IF NOT EXISTS "reglas_comparticion_futuras_idx"
  ON "reglas_comparticion_consejeria"("autor_usuario_id", "persona_id", "incluir_futuras_notas", "activa");

-- 4. Columnas de archivo en notas_pastorales_confidenciales
ALTER TABLE "notas_pastorales_confidenciales"
  ADD COLUMN IF NOT EXISTS "archivada" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "fecha_archivado" TIMESTAMP(3);

CREATE INDEX IF NOT EXISTS "notas_pastorales_autor_archivada_idx"
  ON "notas_pastorales_confidenciales"("autor_usuario_id", "archivada");

-- 5. Columnas de regla y aceptación de confidencialidad en accesos_compartidos_nota
ALTER TABLE "accesos_compartidos_nota"
  ADD COLUMN IF NOT EXISTS "regla_comparticion_id" TEXT,
  ADD COLUMN IF NOT EXISTS "fecha_aceptacion_confidencialidad" TIMESTAMP(3);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'accesos_compartidos_nota_regla_comparticion_id_fkey'
  ) THEN
    ALTER TABLE "accesos_compartidos_nota"
      ADD CONSTRAINT "accesos_compartidos_nota_regla_comparticion_id_fkey"
      FOREIGN KEY ("regla_comparticion_id") REFERENCES "reglas_comparticion_consejeria"("id")
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS "accesos_compartidos_nota_regla_idx"
  ON "accesos_compartidos_nota"("regla_comparticion_id");
