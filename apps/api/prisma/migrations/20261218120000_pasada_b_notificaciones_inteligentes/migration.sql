-- AlterTable
ALTER TABLE "usuarios" ADD COLUMN IF NOT EXISTS "preferencias_notificaciones" JSONB;

-- CreateTable
CREATE TABLE IF NOT EXISTS "logs_notificaciones" (
    "id" TEXT NOT NULL,
    "iglesia_id" VARCHAR(80) NOT NULL,
    "tipo" VARCHAR(60) NOT NULL,
    "entidad_tipo" VARCHAR(40) NOT NULL,
    "entidad_id" VARCHAR(64) NOT NULL,
    "enviado_por_id" VARCHAR(64),
    "destinatarios_count" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "logs_notificaciones_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX IF NOT EXISTS "logs_notificaciones_tipo_entidad_tipo_entidad_id_created_at_idx" ON "logs_notificaciones"("tipo", "entidad_tipo", "entidad_id", "created_at");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "logs_notificaciones_iglesia_id_created_at_idx" ON "logs_notificaciones"("iglesia_id", "created_at");
