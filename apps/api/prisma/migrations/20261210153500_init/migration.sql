-- CreateEnum
CREATE TYPE "EstadoPersonaDb" AS ENUM ('VISITANTE_NUEVO', 'ASISTENTE_RECURRENTE', 'EN_DISCIPULADO', 'MIEMBRO_BAUTIZADO', 'LIDER_ACTIVO', 'INACTIVO');

-- CreateEnum
CREATE TYPE "TipoSeguimientoDb" AS ENUM ('SEGUIMIENTO_INICIAL', 'CAMBIO_ESTADO', 'CONTACTO_PASTORAL', 'REACTIVACION');

-- CreateTable
CREATE TABLE "personas" (
    "id" TEXT NOT NULL,
    "nombre" VARCHAR(100) NOT NULL,
    "apellido" VARCHAR(100) NOT NULL,
    "telefono_normalizado" VARCHAR(20) NOT NULL,
    "email" VARCHAR(254),
    "fecha_visita" TIMESTAMP(3) NOT NULL,
    "fecha_nacimiento" DATE,
    "estado" "EstadoPersonaDb" NOT NULL DEFAULT 'VISITANTE_NUEVO',
    "estado_previo" "EstadoPersonaDb",
    "fecha_bautismo" DATE,
    "bautismo_aprobado_por_id" VARCHAR(64),
    "creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizado_en" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "personas_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ministerios" (
    "id" TEXT NOT NULL,
    "nombre" VARCHAR(120) NOT NULL,
    "descripcion" TEXT NOT NULL DEFAULT '',
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "titular_id" TEXT,
    "titular_es_excepcion_admin" BOOLEAN NOT NULL DEFAULT false,
    "excepcion_aprobada_por_admin_id" VARCHAR(64),
    "excepcion_motivo" TEXT,
    "creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizado_en" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ministerios_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "seguimientos" (
    "id" TEXT NOT NULL,
    "persona_id" TEXT NOT NULL,
    "tipo" "TipoSeguimientoDb" NOT NULL,
    "fecha" TIMESTAMP(3) NOT NULL,
    "autor_id" VARCHAR(64) NOT NULL,
    "nota" TEXT NOT NULL,
    "estado_anterior" "EstadoPersonaDb",
    "estado_nuevo" "EstadoPersonaDb",
    "completado" BOOLEAN NOT NULL DEFAULT false,
    "fecha_completado" TIMESTAMP(3),
    "creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "seguimientos_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "personas_email_key" ON "personas"("email");

-- CreateIndex
CREATE INDEX "personas_estado_idx" ON "personas"("estado");

-- CreateIndex
CREATE INDEX "personas_telefono_normalizado_idx" ON "personas"("telefono_normalizado");

-- CreateIndex
CREATE UNIQUE INDEX "ministerios_nombre_key" ON "ministerios"("nombre");

-- CreateIndex
CREATE INDEX "ministerios_activo_idx" ON "ministerios"("activo");

-- CreateIndex
CREATE INDEX "ministerios_titular_id_idx" ON "ministerios"("titular_id");

-- CreateIndex
CREATE INDEX "seguimientos_persona_id_idx" ON "seguimientos"("persona_id");

-- CreateIndex
CREATE INDEX "seguimientos_completado_idx" ON "seguimientos"("completado");

-- CreateIndex
CREATE INDEX "seguimientos_fecha_idx" ON "seguimientos"("fecha");

-- AddForeignKey
ALTER TABLE "ministerios" ADD CONSTRAINT "ministerios_titular_id_fkey" FOREIGN KEY ("titular_id") REFERENCES "personas"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "seguimientos" ADD CONSTRAINT "seguimientos_persona_id_fkey" FOREIGN KEY ("persona_id") REFERENCES "personas"("id") ON DELETE CASCADE ON UPDATE CASCADE;
