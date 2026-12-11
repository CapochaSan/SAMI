-- Bloque 4D: Onboarding Multi-Acceso (Google + OTP Email), Modelo Iglesia e Invitaciones

CREATE TYPE "ProveedorAuthDb" AS ENUM ('LOCAL', 'GOOGLE');
CREATE TYPE "EstadoVinculacionDb" AS ENUM ('SIN_IGLESIA', 'ACTIVO_EN_IGLESIA');
CREATE TYPE "EstadoInvitacionDb" AS ENUM ('PENDIENTE', 'ACEPTADA', 'REVOCADA', 'EXPIRADA');

CREATE TABLE "iglesias" (
    "id" TEXT NOT NULL,
    "nombre" VARCHAR(160) NOT NULL,
    "localidad" VARCHAR(120) NOT NULL DEFAULT '',
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "iglesias_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "usuarios"
  ADD COLUMN "iglesia_id" TEXT,
  ADD COLUMN "proveedor_auth" "ProveedorAuthDb" NOT NULL DEFAULT 'LOCAL',
  ADD COLUMN "google_sub" VARCHAR(255),
  ADD COLUMN "estado_vinculacion" "EstadoVinculacionDb" NOT NULL DEFAULT 'SIN_IGLESIA';

CREATE TABLE "invitaciones_iglesia" (
    "id" TEXT NOT NULL,
    "email_invitado" VARCHAR(254) NOT NULL,
    "iglesia_id" TEXT NOT NULL,
    "rol_asignado" "RolSistemaDb" NOT NULL,
    "persona_id_opcional" TEXT,
    "invitado_por_usuario_id" TEXT NOT NULL,
    "token" VARCHAR(128) NOT NULL,
    "estado" "EstadoInvitacionDb" NOT NULL DEFAULT 'PENDIENTE',
    "fecha_expiracion" TIMESTAMP(3) NOT NULL,
    "creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "invitaciones_iglesia_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "codigos_verificacion_email" (
    "id" TEXT NOT NULL,
    "email" VARCHAR(254) NOT NULL,
    "codigo_hash" VARCHAR(255) NOT NULL,
    "expiracion" TIMESTAMP(3) NOT NULL,
    "intentos" INTEGER NOT NULL DEFAULT 0,
    "usado" BOOLEAN NOT NULL DEFAULT false,
    "creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "codigos_verificacion_email_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "usuarios_google_sub_key" ON "usuarios"("google_sub");
CREATE INDEX "iglesias_activo_idx" ON "iglesias"("activo");
CREATE INDEX "usuarios_iglesia_id_idx" ON "usuarios"("iglesia_id");
CREATE INDEX "usuarios_estado_vinculacion_idx" ON "usuarios"("estado_vinculacion");
CREATE UNIQUE INDEX "invitaciones_iglesia_token_key" ON "invitaciones_iglesia"("token");
CREATE INDEX "invitaciones_iglesia_email_invitado_estado_idx" ON "invitaciones_iglesia"("email_invitado", "estado");
CREATE INDEX "invitaciones_iglesia_iglesia_id_estado_idx" ON "invitaciones_iglesia"("iglesia_id", "estado");
CREATE INDEX "codigos_verificacion_email_email_creado_en_idx" ON "codigos_verificacion_email"("email", "creado_en");
CREATE INDEX "codigos_verificacion_email_email_usado_idx" ON "codigos_verificacion_email"("email", "usado");

ALTER TABLE "usuarios"
  ADD CONSTRAINT "usuarios_iglesia_id_fkey"
  FOREIGN KEY ("iglesia_id") REFERENCES "iglesias"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "invitaciones_iglesia"
  ADD CONSTRAINT "invitaciones_iglesia_iglesia_id_fkey"
  FOREIGN KEY ("iglesia_id") REFERENCES "iglesias"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "invitaciones_iglesia"
  ADD CONSTRAINT "invitaciones_iglesia_invitado_por_usuario_id_fkey"
  FOREIGN KEY ("invitado_por_usuario_id") REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Iglesia inicial por defecto y vinculación de usuarios ya existentes
INSERT INTO "iglesias" ("id", "nombre", "localidad", "activo", "creado_en", "actualizado_en")
VALUES (
  'iglesia-rio-de-vida-rio-ii',
  'Iglesia Cristiana Evangélica Río de Vida (Río II)',
  'Río Segundo, Córdoba',
  true,
  CURRENT_TIMESTAMP,
  CURRENT_TIMESTAMP
)
ON CONFLICT ("id") DO NOTHING;

UPDATE "usuarios"
SET "iglesia_id" = 'iglesia-rio-de-vida-rio-ii',
    "estado_vinculacion" = 'ACTIVO_EN_IGLESIA'
WHERE "iglesia_id" IS NULL;
