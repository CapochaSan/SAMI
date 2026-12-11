-- Suscripciones voluntarias de seguimiento pastoral operativo (cada líder acompaña solo a quienes se suscribe)
CREATE TABLE IF NOT EXISTS "public"."suscripciones_seguimiento" (
  "id" TEXT NOT NULL,
  "iglesia_id" TEXT NOT NULL,
  "usuario_id" TEXT NOT NULL,
  "persona_id" TEXT NOT NULL,
  "creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "suscripciones_seguimiento_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "suscripciones_seguimiento_usuario_id_persona_id_key"
  ON "public"."suscripciones_seguimiento"("usuario_id", "persona_id");

CREATE INDEX IF NOT EXISTS "suscripciones_seguimiento_usuario_id_idx"
  ON "public"."suscripciones_seguimiento"("usuario_id");

CREATE INDEX IF NOT EXISTS "suscripciones_seguimiento_persona_id_idx"
  ON "public"."suscripciones_seguimiento"("persona_id");

CREATE INDEX IF NOT EXISTS "suscripciones_seguimiento_iglesia_id_idx"
  ON "public"."suscripciones_seguimiento"("iglesia_id");
