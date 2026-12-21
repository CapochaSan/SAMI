-- CreateTable
CREATE TABLE "preferencias_notificacion_admin" (
    "id" TEXT NOT NULL,
    "usuario_id" TEXT NOT NULL,
    "nuevo_usuario_email" BOOLEAN NOT NULL DEFAULT true,
    "nuevo_usuario_push" BOOLEAN NOT NULL DEFAULT true,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "preferencias_notificacion_admin_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "preferencias_notificacion_admin_usuario_id_key" ON "preferencias_notificacion_admin"("usuario_id");

-- AddForeignKey
ALTER TABLE "preferencias_notificacion_admin" ADD CONSTRAINT "preferencias_notificacion_admin_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "usuarios"("id") ON DELETE CASCADE ON UPDATE CASCADE;
