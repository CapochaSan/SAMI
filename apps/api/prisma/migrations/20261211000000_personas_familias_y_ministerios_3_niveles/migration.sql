-- Evolución Personas (sexo, estado civil), Grupos Familiares y Ministerios con 3 niveles de rol

-- 1. Nuevos enums para Persona y Grupos Familiares
CREATE TYPE "SexoDb" AS ENUM ('MASCULINO', 'FEMENINO');
CREATE TYPE "EstadoCivilDb" AS ENUM ('SOLTERO', 'CASADO', 'VIUDO', 'DIVORCIADO', 'UNION_DE_HECHO');
CREATE TYPE "RolFamiliarDb" AS ENUM ('PADRE', 'MADRE', 'HIJO', 'INTEGRANTE');

-- 2. Ampliar TipoSeguimientoDb con trazabilidad de edición de datos personales (RN-04)
ALTER TYPE "TipoSeguimientoDb" ADD VALUE IF NOT EXISTS 'ACTUALIZACION_DATOS';

-- 3. Migrar RolEnMinisterioDb de 2 niveles a 3 niveles preservando registros existentes
ALTER TYPE "RolEnMinisterioDb" RENAME VALUE 'SERVIDOR_EQUIPO' TO 'SERVIDOR_COLABORADOR';
ALTER TYPE "RolEnMinisterioDb" ADD VALUE IF NOT EXISTS 'ASISTENTE_MINISTERIO';

-- 4. Nuevas columnas en personas
ALTER TABLE "personas"
  ADD COLUMN "sexo" "SexoDb",
  ADD COLUMN "estado_civil" "EstadoCivilDb";

CREATE INDEX "personas_sexo_idx" ON "personas"("sexo");

-- 5. Tablas de Grupos Familiares
CREATE TABLE "grupos_familiares" (
  "id" TEXT NOT NULL,
  "apellido_familia" VARCHAR(120) NOT NULL,
  "notas" TEXT,
  "creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "actualizado_en" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "grupos_familiares_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "grupos_familiares_apellido_familia_idx" ON "grupos_familiares"("apellido_familia");

CREATE TABLE "integrantes_familia" (
  "id" TEXT NOT NULL,
  "grupo_familiar_id" TEXT NOT NULL,
  "persona_id" TEXT NOT NULL,
  "rol_familiar" "RolFamiliarDb" NOT NULL DEFAULT 'INTEGRANTE',
  "fecha_vinculacion" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "integrantes_familia_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "integrantes_familia_grupo_familiar_id_persona_id_key"
  ON "integrantes_familia"("grupo_familiar_id", "persona_id");

CREATE INDEX "integrantes_familia_persona_id_idx"
  ON "integrantes_familia"("persona_id");

ALTER TABLE "integrantes_familia"
  ADD CONSTRAINT "integrantes_familia_grupo_familiar_id_fkey"
  FOREIGN KEY ("grupo_familiar_id") REFERENCES "grupos_familiares"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "integrantes_familia"
  ADD CONSTRAINT "integrantes_familia_persona_id_fkey"
  FOREIGN KEY ("persona_id") REFERENCES "personas"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;
