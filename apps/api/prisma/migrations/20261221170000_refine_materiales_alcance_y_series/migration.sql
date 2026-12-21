-- CreateEnum
CREATE TYPE "AlcanceMaterial" AS ENUM ('GLOBAL_IGLESIA', 'CELULAS', 'MINISTERIO', 'CLASE_ESCUELA_BIBLICA');

-- CreateEnum
CREATE TYPE "EstadoPublicacionMaterial" AS ENUM ('BORRADOR', 'PUBLICADO');

-- AlterTable
ALTER TABLE "materiales"
  ADD COLUMN "alcance" "AlcanceMaterial" NOT NULL DEFAULT 'CELULAS',
  ADD COLUMN "tipo_personalizado" VARCHAR(80),
  ADD COLUMN "estado_publicacion" "EstadoPublicacionMaterial" NOT NULL DEFAULT 'PUBLICADO',
  ADD COLUMN "ministerio_id" TEXT,
  ADD COLUMN "clase_escuela_biblica_id" TEXT;

-- CreateTable
CREATE TABLE "materiales_celula" (
    "id" TEXT NOT NULL,
    "material_id" TEXT NOT NULL,
    "celula_id" TEXT NOT NULL,

    CONSTRAINT "materiales_celula_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "materiales_iglesia_id_alcance_estado_publicacion_idx" ON "materiales"("iglesia_id", "alcance", "estado_publicacion");

-- CreateIndex
CREATE INDEX "materiales_ministerio_id_idx" ON "materiales"("ministerio_id");

-- CreateIndex
CREATE INDEX "materiales_clase_escuela_biblica_id_idx" ON "materiales"("clase_escuela_biblica_id");

-- CreateIndex
CREATE UNIQUE INDEX "materiales_celula_material_id_celula_id_key" ON "materiales_celula"("material_id", "celula_id");

-- CreateIndex
CREATE INDEX "materiales_celula_celula_id_idx" ON "materiales_celula"("celula_id");

-- AddForeignKey
ALTER TABLE "materiales" ADD CONSTRAINT "materiales_ministerio_id_fkey" FOREIGN KEY ("ministerio_id") REFERENCES "ministerios"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "materiales" ADD CONSTRAINT "materiales_clase_escuela_biblica_id_fkey" FOREIGN KEY ("clase_escuela_biblica_id") REFERENCES "subgrupos_ministerio"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "materiales_celula" ADD CONSTRAINT "materiales_celula_material_id_fkey" FOREIGN KEY ("material_id") REFERENCES "materiales"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "materiales_celula" ADD CONSTRAINT "materiales_celula_celula_id_fkey" FOREIGN KEY ("celula_id") REFERENCES "celulas"("id") ON DELETE CASCADE ON UPDATE CASCADE;
