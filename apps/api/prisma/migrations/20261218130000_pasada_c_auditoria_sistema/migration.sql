-- CreateTable
CREATE TABLE IF NOT EXISTS "auditoria_sistema" (
    "id" TEXT NOT NULL,
    "usuario_id" TEXT,
    "accion" VARCHAR(80) NOT NULL,
    "entidad" VARCHAR(60) NOT NULL,
    "entidad_id" VARCHAR(64),
    "resumen" TEXT NOT NULL,
    "metadata" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "auditoria_sistema_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX IF NOT EXISTS "auditoria_sistema_created_at_idx" ON "auditoria_sistema"("created_at");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "auditoria_sistema_usuario_id_idx" ON "auditoria_sistema"("usuario_id");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "auditoria_sistema_accion_idx" ON "auditoria_sistema"("accion");

-- AddForeignKey
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'auditoria_sistema_usuario_id_fkey'
    ) THEN
        ALTER TABLE "auditoria_sistema"
        ADD CONSTRAINT "auditoria_sistema_usuario_id_fkey"
        FOREIGN KEY ("usuario_id") REFERENCES "usuarios"("id")
        ON DELETE SET NULL ON UPDATE CASCADE;
    END IF;
END $$;
