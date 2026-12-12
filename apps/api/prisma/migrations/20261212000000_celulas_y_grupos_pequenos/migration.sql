-- Módulo de Células / Grupos Pequeños de discipulado (opcionalmente vinculados a un Ministerio)

CREATE TYPE "FrecuenciaCelulaDb" AS ENUM ('SEMANAL', 'QUINCENAL', 'MENSUAL');
CREATE TYPE "RolEnCelulaDb" AS ENUM ('ENCARGADO', 'ASISTENTE');
CREATE TYPE "TipoSeguimientoCelulaDb" AS ENUM ('REUNION', 'SEGUIMIENTO_PERSONAL', 'ORACION', 'VISITA');

CREATE TABLE "celulas" (
    "id" TEXT NOT NULL,
    "iglesia_id" TEXT NOT NULL,
    "ministerio_id" TEXT,
    "nombre" VARCHAR(120) NOT NULL,
    "descripcion" TEXT NOT NULL DEFAULT '',
    "dia_semana" INTEGER,
    "horario" VARCHAR(10),
    "frecuencia" "FrecuenciaCelulaDb" NOT NULL DEFAULT 'SEMANAL',
    "lugar" VARCHAR(180) NOT NULL DEFAULT '',
    "color_acento" VARCHAR(16) NOT NULL DEFAULT '#005A70',
    "activa" BOOLEAN NOT NULL DEFAULT true,
    "creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "celulas_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "integrantes_celula" (
    "id" TEXT NOT NULL,
    "celula_id" TEXT NOT NULL,
    "persona_id" TEXT NOT NULL,
    "rol_en_celula" "RolEnCelulaDb" NOT NULL DEFAULT 'ASISTENTE',
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "fecha_ingreso" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "integrantes_celula_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "seguimientos_celula" (
    "id" TEXT NOT NULL,
    "celula_id" TEXT NOT NULL,
    "persona_id" TEXT,
    "autor_usuario_id" VARCHAR(64) NOT NULL,
    "autor_email" VARCHAR(254) NOT NULL,
    "tipo" "TipoSeguimientoCelulaDb" NOT NULL DEFAULT 'REUNION',
    "fecha" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "nota" TEXT NOT NULL,
    "creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "seguimientos_celula_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "celulas_iglesia_id_activa_idx" ON "celulas"("iglesia_id", "activa");
CREATE INDEX "celulas_ministerio_id_idx" ON "celulas"("ministerio_id");

CREATE UNIQUE INDEX "integrantes_celula_celula_id_persona_id_key" ON "integrantes_celula"("celula_id", "persona_id");
CREATE INDEX "integrantes_celula_celula_id_activo_idx" ON "integrantes_celula"("celula_id", "activo");
CREATE INDEX "integrantes_celula_persona_id_activo_idx" ON "integrantes_celula"("persona_id", "activo");

CREATE INDEX "seguimientos_celula_celula_id_fecha_idx" ON "seguimientos_celula"("celula_id", "fecha");
CREATE INDEX "seguimientos_celula_persona_id_idx" ON "seguimientos_celula"("persona_id");

ALTER TABLE "celulas"
  ADD CONSTRAINT "celulas_iglesia_id_fkey"
  FOREIGN KEY ("iglesia_id") REFERENCES "iglesias"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "celulas"
  ADD CONSTRAINT "celulas_ministerio_id_fkey"
  FOREIGN KEY ("ministerio_id") REFERENCES "ministerios"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "integrantes_celula"
  ADD CONSTRAINT "integrantes_celula_celula_id_fkey"
  FOREIGN KEY ("celula_id") REFERENCES "celulas"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "integrantes_celula"
  ADD CONSTRAINT "integrantes_celula_persona_id_fkey"
  FOREIGN KEY ("persona_id") REFERENCES "personas"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "seguimientos_celula"
  ADD CONSTRAINT "seguimientos_celula_celula_id_fkey"
  FOREIGN KEY ("celula_id") REFERENCES "celulas"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "seguimientos_celula"
  ADD CONSTRAINT "seguimientos_celula_persona_id_fkey"
  FOREIGN KEY ("persona_id") REFERENCES "personas"("id") ON DELETE SET NULL ON UPDATE CASCADE;
