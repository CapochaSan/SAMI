/*
  Warnings:

  - You are about to drop the `seguimientos` table. If the table is not empty, all the data it contains will be lost.

*/
-- CreateEnum
CREATE TYPE "TipoIncorporacionDb" AS ENUM ('BAUTISMO_LOCAL', 'TRASLADO_CERTIFICADO');

-- CreateEnum
CREATE TYPE "RolEnMinisterioDb" AS ENUM ('TITULAR_LIDER', 'SERVIDOR_EQUIPO');

-- CreateEnum
CREATE TYPE "EstadoTareaSeguimientoDb" AS ENUM ('PENDIENTE', 'COMPLETADA', 'CANCELADA');

-- CreateEnum
CREATE TYPE "CategoriaNotaConfidencialDb" AS ENUM ('CONSEJERIA_PASTORAL', 'FAMILIAR', 'SALUD_EMOCIONAL', 'DISCIPLINA_RESTAURACION', 'OTRA');

-- CreateEnum
CREATE TYPE "TipoEventoAuditoriaConfidencialDb" AS ENUM ('CREACION', 'ACCESO_OTORGADO', 'ACCESO_REVOCADO', 'LECTURA_CONSULTADA');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "TipoSeguimientoDb" ADD VALUE 'REINGRESO_VISITA';
ALTER TYPE "TipoSeguimientoDb" ADD VALUE 'ASIGNACION_MINISTERIO';

-- DropForeignKey
ALTER TABLE "seguimientos" DROP CONSTRAINT "seguimientos_persona_id_fkey";

-- AlterTable
ALTER TABLE "ministerios" ADD COLUMN     "es_sensible" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "personas" ADD COLUMN     "iglesia_origen" VARCHAR(150),
ADD COLUMN     "tipo_incorporacion" "TipoIncorporacionDb";

-- AlterTable
ALTER TABLE "usuarios" ADD COLUMN     "es_anciano_o_pastor" BOOLEAN NOT NULL DEFAULT false;

-- DropTable
DROP TABLE "seguimientos";

-- CreateTable
CREATE TABLE "asignaciones_ministerio" (
    "id" TEXT NOT NULL,
    "persona_id" TEXT NOT NULL,
    "ministerio_id" TEXT NOT NULL,
    "rol_en_ministerio" "RolEnMinisterioDb" NOT NULL,
    "activa" BOOLEAN NOT NULL DEFAULT true,
    "fecha_asignacion" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "asignado_por_id" VARCHAR(64) NOT NULL,
    "es_excepcion_autorizada" BOOLEAN NOT NULL DEFAULT false,
    "autorizado_por_admin_id" VARCHAR(64),
    "justificacion_excepcion" TEXT,
    "fecha_baja" TIMESTAMP(3),

    CONSTRAINT "asignaciones_ministerio_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "seguimientos_operativos" (
    "id" TEXT NOT NULL,
    "persona_id" TEXT NOT NULL,
    "tipo" "TipoSeguimientoDb" NOT NULL,
    "estado_tarea" "EstadoTareaSeguimientoDb" NOT NULL DEFAULT 'PENDIENTE',
    "fecha" TIMESTAMP(3) NOT NULL,
    "autor_id" VARCHAR(64) NOT NULL,
    "nota" TEXT NOT NULL,
    "estado_anterior" "EstadoPersonaDb",
    "estado_nuevo" "EstadoPersonaDb",
    "fecha_completado" TIMESTAMP(3),
    "creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "seguimientos_operativos_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "notas_pastorales_confidenciales" (
    "id" TEXT NOT NULL,
    "persona_id" TEXT NOT NULL,
    "autor_usuario_id" TEXT NOT NULL,
    "categoria" "CategoriaNotaConfidencialDb" NOT NULL DEFAULT 'CONSEJERIA_PASTORAL',
    "contenido_cifrado" TEXT NOT NULL,
    "fecha_creacion" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizado_en" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "notas_pastorales_confidenciales_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "accesos_compartidos_nota" (
    "id" TEXT NOT NULL,
    "nota_id" TEXT NOT NULL,
    "usuario_destinatario_id" TEXT NOT NULL,
    "otorgado_por_usuario_id" TEXT NOT NULL,
    "motivo" TEXT NOT NULL,
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "fecha_otorgamiento" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "fecha_revocacion" TIMESTAMP(3),
    "motivo_revocacion" TEXT,

    CONSTRAINT "accesos_compartidos_nota_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "auditoria_accesos_confidenciales" (
    "id" TEXT NOT NULL,
    "nota_id" TEXT NOT NULL,
    "persona_id" TEXT NOT NULL,
    "actor_usuario_id" TEXT NOT NULL,
    "destinatario_usuario_id" TEXT,
    "tipo_evento" "TipoEventoAuditoriaConfidencialDb" NOT NULL,
    "fecha_evento" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "motivo_operacion" TEXT,

    CONSTRAINT "auditoria_accesos_confidenciales_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "asignaciones_ministerio_persona_id_ministerio_id_activa_idx" ON "asignaciones_ministerio"("persona_id", "ministerio_id", "activa");

-- CreateIndex
CREATE INDEX "asignaciones_ministerio_ministerio_id_activa_idx" ON "asignaciones_ministerio"("ministerio_id", "activa");

-- CreateIndex
CREATE INDEX "seguimientos_operativos_persona_id_idx" ON "seguimientos_operativos"("persona_id");

-- CreateIndex
CREATE INDEX "seguimientos_operativos_estado_tarea_idx" ON "seguimientos_operativos"("estado_tarea");

-- CreateIndex
CREATE INDEX "seguimientos_operativos_fecha_idx" ON "seguimientos_operativos"("fecha");

-- CreateIndex
CREATE INDEX "notas_pastorales_confidenciales_persona_id_idx" ON "notas_pastorales_confidenciales"("persona_id");

-- CreateIndex
CREATE INDEX "notas_pastorales_confidenciales_autor_usuario_id_idx" ON "notas_pastorales_confidenciales"("autor_usuario_id");

-- CreateIndex
CREATE INDEX "accesos_compartidos_nota_nota_id_usuario_destinatario_id_ac_idx" ON "accesos_compartidos_nota"("nota_id", "usuario_destinatario_id", "activo");

-- CreateIndex
CREATE INDEX "auditoria_accesos_confidenciales_nota_id_idx" ON "auditoria_accesos_confidenciales"("nota_id");

-- CreateIndex
CREATE INDEX "auditoria_accesos_confidenciales_fecha_evento_idx" ON "auditoria_accesos_confidenciales"("fecha_evento");

-- CreateIndex
CREATE INDEX "usuarios_es_anciano_o_pastor_idx" ON "usuarios"("es_anciano_o_pastor");

-- AddForeignKey
ALTER TABLE "asignaciones_ministerio" ADD CONSTRAINT "asignaciones_ministerio_persona_id_fkey" FOREIGN KEY ("persona_id") REFERENCES "personas"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "asignaciones_ministerio" ADD CONSTRAINT "asignaciones_ministerio_ministerio_id_fkey" FOREIGN KEY ("ministerio_id") REFERENCES "ministerios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "seguimientos_operativos" ADD CONSTRAINT "seguimientos_operativos_persona_id_fkey" FOREIGN KEY ("persona_id") REFERENCES "personas"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notas_pastorales_confidenciales" ADD CONSTRAINT "notas_pastorales_confidenciales_persona_id_fkey" FOREIGN KEY ("persona_id") REFERENCES "personas"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notas_pastorales_confidenciales" ADD CONSTRAINT "notas_pastorales_confidenciales_autor_usuario_id_fkey" FOREIGN KEY ("autor_usuario_id") REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "accesos_compartidos_nota" ADD CONSTRAINT "accesos_compartidos_nota_nota_id_fkey" FOREIGN KEY ("nota_id") REFERENCES "notas_pastorales_confidenciales"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "accesos_compartidos_nota" ADD CONSTRAINT "accesos_compartidos_nota_usuario_destinatario_id_fkey" FOREIGN KEY ("usuario_destinatario_id") REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "accesos_compartidos_nota" ADD CONSTRAINT "accesos_compartidos_nota_otorgado_por_usuario_id_fkey" FOREIGN KEY ("otorgado_por_usuario_id") REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "auditoria_accesos_confidenciales" ADD CONSTRAINT "auditoria_accesos_confidenciales_nota_id_fkey" FOREIGN KEY ("nota_id") REFERENCES "notas_pastorales_confidenciales"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "auditoria_accesos_confidenciales" ADD CONSTRAINT "auditoria_accesos_confidenciales_actor_usuario_id_fkey" FOREIGN KEY ("actor_usuario_id") REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "auditoria_accesos_confidenciales" ADD CONSTRAINT "auditoria_accesos_confidenciales_destinatario_usuario_id_fkey" FOREIGN KEY ("destinatario_usuario_id") REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
