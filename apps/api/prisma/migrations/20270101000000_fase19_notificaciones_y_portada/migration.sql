-- Fase 19 (v2.14.0): Centro de Notificaciones Híbrido + Promoción única de PORTADA_IGLESIA

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_type WHERE typname = 'TipoNotificacionUsuarioDb'
  ) THEN
    CREATE TYPE "TipoNotificacionUsuarioDb" AS ENUM (
      'MENSAJE_PASTORAL',
      'TURNO_ASIGNADO',
      'TURNO_RECHAZADO',
      'REUNION_ACTUALIZADA',
      'RECORDATORIO_SISTEMA'
    );
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS "notificaciones_usuario" (
  "id" TEXT NOT NULL,
  "iglesia_id" TEXT NOT NULL,
  "destinatario_usuario_id" TEXT NOT NULL,
  "emisor_usuario_id" TEXT,
  "tipo" "TipoNotificacionUsuarioDb" NOT NULL,
  "titulo" VARCHAR(120) NOT NULL,
  "cuerpo" VARCHAR(500) NOT NULL,
  "enlace_ruta" VARCHAR(255),
  "clave_dedupe" VARCHAR(120),
  "leida_en" TIMESTAMP(3),
  "archivada_en" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "notificaciones_usuario_pkey" PRIMARY KEY ("id")
);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'notificaciones_usuario_iglesia_id_fkey'
  ) THEN
    ALTER TABLE "notificaciones_usuario"
      ADD CONSTRAINT "notificaciones_usuario_iglesia_id_fkey"
      FOREIGN KEY ("iglesia_id") REFERENCES "iglesias"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'notificaciones_usuario_destinatario_usuario_id_fkey'
  ) THEN
    ALTER TABLE "notificaciones_usuario"
      ADD CONSTRAINT "notificaciones_usuario_destinatario_usuario_id_fkey"
      FOREIGN KEY ("destinatario_usuario_id") REFERENCES "usuarios"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'notificaciones_usuario_emisor_usuario_id_fkey'
  ) THEN
    ALTER TABLE "notificaciones_usuario"
      ADD CONSTRAINT "notificaciones_usuario_emisor_usuario_id_fkey"
      FOREIGN KEY ("emisor_usuario_id") REFERENCES "usuarios"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS "notificaciones_usuario_destinatario_usuario_id_archivada_en_created_at_idx"
  ON "notificaciones_usuario"("destinatario_usuario_id", "archivada_en", "created_at");

CREATE INDEX IF NOT EXISTS "notificaciones_usuario_iglesia_id_destinatario_usuario_id_leida_en_idx"
  ON "notificaciones_usuario"("iglesia_id", "destinatario_usuario_id", "leida_en");

-- Backfill SQL idempotente: promueve PORTADA_IGLESIA al índice 0 (visible) una sola vez
-- para todos los usuarios existentes con configuracion_dashboard guardada, preservando
-- el orden y visibilidad de todos los demás widgets y estampando portadaPromovidaV214: true.
UPDATE "usuarios" u
SET "configuracion_dashboard" = jsonb_set(
  jsonb_set(
    u."configuracion_dashboard"::jsonb,
    '{widgets}',
    COALESCE(
      (
        SELECT jsonb_build_array(
          jsonb_build_object('id', 'PORTADA_IGLESIA', 'visible', true, 'compacto', false)
        ) || COALESCE(
          jsonb_agg(elem ORDER BY ord),
          '[]'::jsonb
        )
        FROM jsonb_array_elements(
          CASE
            WHEN jsonb_typeof(u."configuracion_dashboard"::jsonb -> 'widgets') = 'array'
              THEN u."configuracion_dashboard"::jsonb -> 'widgets'
            ELSE '[]'::jsonb
          END
        ) WITH ORDINALITY AS t(elem, ord)
        WHERE elem ->> 'id' <> 'PORTADA_IGLESIA'
      ),
      jsonb_build_array(
        jsonb_build_object('id', 'PORTADA_IGLESIA', 'visible', true, 'compacto', false)
      )
    ),
    true
  ),
  '{portadaPromovidaV214}',
  'true'::jsonb,
  true
)
WHERE u."configuracion_dashboard" IS NOT NULL
  AND jsonb_typeof(u."configuracion_dashboard"::jsonb) = 'object'
  AND COALESCE(u."configuracion_dashboard"::jsonb ->> 'portadaPromovidaV214', 'false') <> 'true';
