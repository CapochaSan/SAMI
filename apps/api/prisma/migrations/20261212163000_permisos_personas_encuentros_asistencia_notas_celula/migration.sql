-- Nuevos permisos de usuario (modificar personas y lectura de células),
-- encuentros de célula con asistencia por miembro y notas personales cifradas compartibles.

ALTER TABLE "usuarios"
  ADD COLUMN IF NOT EXISTS "puede_modificar_personas" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "ver_todas_celulas" BOOLEAN NOT NULL DEFAULT false;

CREATE TABLE "encuentros_celula" (
    "id" TEXT NOT NULL,
    "celula_id" TEXT NOT NULL,
    "iglesia_id" TEXT NOT NULL,
    "fecha" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "tema" VARCHAR(180) NOT NULL DEFAULT '',
    "lugar" VARCHAR(180) NOT NULL DEFAULT '',
    "notas_generales" TEXT NOT NULL DEFAULT '',
    "creado_por_id" VARCHAR(64) NOT NULL,
    "creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "encuentros_celula_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "asistencias_encuentro_celula" (
    "id" TEXT NOT NULL,
    "encuentro_id" TEXT NOT NULL,
    "persona_id" TEXT NOT NULL,
    "presente" BOOLEAN NOT NULL DEFAULT true,
    "nota" VARCHAR(240) NOT NULL DEFAULT '',
    "actualizado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "asistencias_encuentro_celula_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "notas_personales_celula" (
    "id" TEXT NOT NULL,
    "celula_id" TEXT NOT NULL,
    "persona_id" TEXT NOT NULL,
    "autor_usuario_id" TEXT NOT NULL,
    "titulo_resumen" VARCHAR(160) NOT NULL,
    "contenido_cifrado" TEXT NOT NULL,
    "creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "notas_personales_celula_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "accesos_nota_celula" (
    "id" TEXT NOT NULL,
    "nota_id" TEXT NOT NULL,
    "usuario_destinatario_id" TEXT NOT NULL,
    "otorgado_por_usuario_id" TEXT NOT NULL,
    "motivo" VARCHAR(300) NOT NULL,
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "fecha_otorgamiento" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "fecha_revocacion" TIMESTAMP(3),

    CONSTRAINT "accesos_nota_celula_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "encuentros_celula_celula_id_fecha_idx" ON "encuentros_celula"("celula_id", "fecha");
CREATE INDEX "encuentros_celula_iglesia_id_fecha_idx" ON "encuentros_celula"("iglesia_id", "fecha");

CREATE UNIQUE INDEX "asistencias_encuentro_celula_encuentro_id_persona_id_key" ON "asistencias_encuentro_celula"("encuentro_id", "persona_id");
CREATE INDEX "asistencias_encuentro_celula_encuentro_id_idx" ON "asistencias_encuentro_celula"("encuentro_id");
CREATE INDEX "asistencias_encuentro_celula_persona_id_idx" ON "asistencias_encuentro_celula"("persona_id");

CREATE INDEX "notas_personales_celula_celula_id_persona_id_idx" ON "notas_personales_celula"("celula_id", "persona_id");
CREATE INDEX "notas_personales_celula_autor_usuario_id_idx" ON "notas_personales_celula"("autor_usuario_id");

CREATE INDEX "accesos_nota_celula_nota_id_usuario_destinatario_id_activo_idx" ON "accesos_nota_celula"("nota_id", "usuario_destinatario_id", "activo");
CREATE INDEX "accesos_nota_celula_usuario_destinatario_id_activo_idx" ON "accesos_nota_celula"("usuario_destinatario_id", "activo");

ALTER TABLE "encuentros_celula"
  ADD CONSTRAINT "encuentros_celula_celula_id_fkey"
  FOREIGN KEY ("celula_id") REFERENCES "celulas"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "asistencias_encuentro_celula"
  ADD CONSTRAINT "asistencias_encuentro_celula_encuentro_id_fkey"
  FOREIGN KEY ("encuentro_id") REFERENCES "encuentros_celula"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "asistencias_encuentro_celula"
  ADD CONSTRAINT "asistencias_encuentro_celula_persona_id_fkey"
  FOREIGN KEY ("persona_id") REFERENCES "personas"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "notas_personales_celula"
  ADD CONSTRAINT "notas_personales_celula_celula_id_fkey"
  FOREIGN KEY ("celula_id") REFERENCES "celulas"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "notas_personales_celula"
  ADD CONSTRAINT "notas_personales_celula_persona_id_fkey"
  FOREIGN KEY ("persona_id") REFERENCES "personas"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "notas_personales_celula"
  ADD CONSTRAINT "notas_personales_celula_autor_usuario_id_fkey"
  FOREIGN KEY ("autor_usuario_id") REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "accesos_nota_celula"
  ADD CONSTRAINT "accesos_nota_celula_nota_id_fkey"
  FOREIGN KEY ("nota_id") REFERENCES "notas_personales_celula"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "accesos_nota_celula"
  ADD CONSTRAINT "accesos_nota_celula_usuario_destinatario_id_fkey"
  FOREIGN KEY ("usuario_destinatario_id") REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "accesos_nota_celula"
  ADD CONSTRAINT "accesos_nota_celula_otorgado_por_usuario_id_fkey"
  FOREIGN KEY ("otorgado_por_usuario_id") REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
