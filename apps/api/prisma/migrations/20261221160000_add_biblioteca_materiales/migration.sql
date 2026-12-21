-- CreateEnum
CREATE TYPE "TipoMaterial" AS ENUM ('GUIA_CELULA', 'DISCIPULADO', 'ESTUDIO_BIBLICO', 'ESCUELA_BIBLICA', 'VIDEO_ENLACE', 'RECURSO_AUDIO', 'OTRO');

-- CreateEnum
CREATE TYPE "FormatoMaterial" AS ENUM ('PDF', 'DOCX', 'IMAGEN', 'AUDIO', 'ENLACE_EXTERNO');

-- CreateEnum
CREATE TYPE "VisibilidadMaterial" AS ENUM ('PUBLICO_IGLESIA', 'SOLO_LIDERES_CELULA', 'SOLO_PASTORES');

-- CreateTable
CREATE TABLE "series_material" (
    "id" TEXT NOT NULL,
    "iglesia_id" TEXT NOT NULL,
    "titulo" VARCHAR(160) NOT NULL,
    "descripcion" TEXT,
    "orden" INTEGER NOT NULL DEFAULT 0,
    "activa" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "series_material_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "materiales" (
    "id" TEXT NOT NULL,
    "iglesia_id" TEXT NOT NULL,
    "serie_id" TEXT,
    "titulo" VARCHAR(180) NOT NULL,
    "descripcion" TEXT,
    "tipo" "TipoMaterial" NOT NULL DEFAULT 'GUIA_CELULA',
    "formato" "FormatoMaterial" NOT NULL,
    "visibilidad" "VisibilidadMaterial" NOT NULL DEFAULT 'SOLO_LIDERES_CELULA',
    "etiquetas" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "storage_path" TEXT,
    "url_externa" TEXT,
    "tamano_bytes" INTEGER,
    "orden_en_serie" INTEGER NOT NULL DEFAULT 0,
    "creado_por_id" VARCHAR(64) NOT NULL,
    "evento_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "materiales_pkey" PRIMARY KEY ("id")
);

-- AlterTable
ALTER TABLE "encuentros_celula" ADD COLUMN "material_id" TEXT;

-- CreateIndex
CREATE INDEX "series_material_iglesia_id_activa_orden_idx" ON "series_material"("iglesia_id", "activa", "orden");

-- CreateIndex
CREATE INDEX "materiales_iglesia_id_tipo_visibilidad_idx" ON "materiales"("iglesia_id", "tipo", "visibilidad");

-- CreateIndex
CREATE INDEX "materiales_serie_id_orden_en_serie_idx" ON "materiales"("serie_id", "orden_en_serie");

-- CreateIndex
CREATE INDEX "materiales_evento_id_idx" ON "materiales"("evento_id");

-- CreateIndex
CREATE INDEX "encuentros_celula_material_id_idx" ON "encuentros_celula"("material_id");

-- AddForeignKey
ALTER TABLE "encuentros_celula" ADD CONSTRAINT "encuentros_celula_material_id_fkey" FOREIGN KEY ("material_id") REFERENCES "materiales"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "materiales" ADD CONSTRAINT "materiales_serie_id_fkey" FOREIGN KEY ("serie_id") REFERENCES "series_material"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "materiales" ADD CONSTRAINT "materiales_evento_id_fkey" FOREIGN KEY ("evento_id") REFERENCES "reuniones_agenda"("id") ON DELETE SET NULL ON UPDATE CASCADE;
