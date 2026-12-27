-- SAMI v2.0.0 Fase 1: Bounded Context `campamentos` (Variante C.1)
-- Migración 100% aditiva e idempotente para PostgreSQL (Supabase).

-- 1. Nuevo valor en EstadoVinculacionDb para aislar colaboradores externos de campamentos
ALTER TYPE "EstadoVinculacionDb" ADD VALUE IF NOT EXISTS 'SOLO_CAMPAMENTO';

-- 2. Enums del Bounded Context campamentos
DO $$ BEGIN
  CREATE TYPE "EstadoCampamento" AS ENUM ('BORRADOR', 'ACTIVO', 'FINALIZADO', 'ARCHIVADO');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE "RolParticipanteCampamento" AS ENUM ('ACAMPANTE', 'PROFE', 'COCINA', 'ORGANIZADOR', 'INVITADO');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE "RolEquipoCampamento" AS ENUM ('ADMIN_CAMPAMENTO', 'TESORERO', 'PROFE', 'COCINA', 'LOGISTICA', 'SOLO_LECTURA');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE "TipoMovimientoCajaCampamento" AS ENUM ('VENTA', 'OFRENDA', 'EGRESO', 'AJUSTE');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

-- 3. Tablas camp_*
CREATE TABLE IF NOT EXISTS "camp_campamentos" (
  "id" TEXT NOT NULL,
  "iglesia_id" TEXT NOT NULL,
  "ministerio_id" TEXT,
  "reunion_agenda_id" TEXT,
  "nombre" VARCHAR(160) NOT NULL,
  "descripcion" TEXT NOT NULL DEFAULT '',
  "lugar" VARCHAR(200) NOT NULL DEFAULT '',
  "fecha_inicio" DATE NOT NULL,
  "fecha_fin" DATE NOT NULL,
  "hora_inicio" VARCHAR(5),
  "hora_fin" VARCHAR(5),
  "costo_base" DECIMAL(12,2) NOT NULL DEFAULT 0,
  "costo_profe" DECIMAL(12,2) NOT NULL DEFAULT 0,
  "estado" "EstadoCampamento" NOT NULL DEFAULT 'BORRADOR',
  "permitir_solapamiento_cronograma" BOOLEAN NOT NULL DEFAULT true,
  "hitos_cronograma_por_dia" JSONB,
  "legacy_saac_id" INTEGER,
  "creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "actualizado_en" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "camp_campamentos_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "camp_campamentos_reunion_agenda_id_key" UNIQUE ("reunion_agenda_id"),
  CONSTRAINT "camp_campamentos_legacy_saac_id_key" UNIQUE ("legacy_saac_id"),
  CONSTRAINT "camp_campamentos_iglesia_id_fkey" FOREIGN KEY ("iglesia_id") REFERENCES "iglesias"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "camp_campamentos_ministerio_id_fkey" FOREIGN KEY ("ministerio_id") REFERENCES "ministerios"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "camp_campamentos_reunion_agenda_id_fkey" FOREIGN KEY ("reunion_agenda_id") REFERENCES "reuniones_agenda"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "camp_campamentos_iglesia_id_estado_idx" ON "camp_campamentos"("iglesia_id", "estado");
CREATE INDEX IF NOT EXISTS "camp_campamentos_ministerio_id_idx" ON "camp_campamentos"("ministerio_id");
CREATE INDEX IF NOT EXISTS "camp_campamentos_fecha_inicio_fecha_fin_idx" ON "camp_campamentos"("fecha_inicio", "fecha_fin");

CREATE TABLE IF NOT EXISTS "camp_equipos_staff" (
  "id" TEXT NOT NULL,
  "campamento_id" TEXT NOT NULL,
  "usuario_id" TEXT NOT NULL,
  "rol_campamento" "RolEquipoCampamento" NOT NULL,
  "activo" BOOLEAN NOT NULL DEFAULT true,
  "creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "actualizado_en" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "camp_equipos_staff_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "camp_equipos_staff_campamento_id_usuario_id_key" UNIQUE ("campamento_id", "usuario_id"),
  CONSTRAINT "camp_equipos_staff_campamento_id_fkey" FOREIGN KEY ("campamento_id") REFERENCES "camp_campamentos"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "camp_equipos_staff_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "usuarios"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "camp_equipos_staff_usuario_id_activo_idx" ON "camp_equipos_staff"("usuario_id", "activo");

CREATE TABLE IF NOT EXISTS "camp_invitaciones_externas" (
  "id" TEXT NOT NULL,
  "campamento_id" TEXT NOT NULL,
  "email" VARCHAR(254) NOT NULL,
  "rol_campamento" "RolEquipoCampamento" NOT NULL,
  "token" VARCHAR(128) NOT NULL,
  "expira_en" TIMESTAMP(3) NOT NULL,
  "usada_en" TIMESTAMP(3),
  "revocada" BOOLEAN NOT NULL DEFAULT false,
  "creada_por_usuario_id" TEXT NOT NULL,
  "creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "camp_invitaciones_externas_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "camp_invitaciones_externas_token_key" UNIQUE ("token"),
  CONSTRAINT "camp_invitaciones_externas_campamento_id_fkey" FOREIGN KEY ("campamento_id") REFERENCES "camp_campamentos"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "camp_invitaciones_externas_creada_por_usuario_id_fkey" FOREIGN KEY ("creada_por_usuario_id") REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "camp_invitaciones_externas_campamento_id_email_idx" ON "camp_invitaciones_externas"("campamento_id", "email");
CREATE INDEX IF NOT EXISTS "camp_invitaciones_externas_expira_en_revocada_idx" ON "camp_invitaciones_externas"("expira_en", "revocada");

CREATE TABLE IF NOT EXISTS "camp_planes_cuotas" (
  "id" TEXT NOT NULL,
  "campamento_id" TEXT NOT NULL,
  "nombre" VARCHAR(120) NOT NULL,
  "descripcion" TEXT NOT NULL DEFAULT '',
  "cantidad_cuotas" INTEGER NOT NULL,
  "monto_total" DECIMAL(12,2) NOT NULL,
  "detalle_cuotas" JSONB,
  "activo" BOOLEAN NOT NULL DEFAULT true,
  "legacy_saac_id" INTEGER,
  "creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "actualizado_en" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "camp_planes_cuotas_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "camp_planes_cuotas_campamento_id_fkey" FOREIGN KEY ("campamento_id") REFERENCES "camp_campamentos"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "camp_planes_cuotas_campamento_id_activo_idx" ON "camp_planes_cuotas"("campamento_id", "activo");

CREATE TABLE IF NOT EXISTS "camp_inscripciones" (
  "id" TEXT NOT NULL,
  "campamento_id" TEXT NOT NULL,
  "persona_id" TEXT NOT NULL,
  "rol" "RolParticipanteCampamento" NOT NULL DEFAULT 'ACAMPANTE',
  "asiste" BOOLEAN NOT NULL DEFAULT true,
  "plan_cuotas_id" TEXT,
  "costo_personalizado" DECIMAL(12,2),
  "habitacion" VARCHAR(120),
  "restricciones_alimentarias" TEXT,
  "alergias" TEXT,
  "medicacion" TEXT,
  "obra_social" VARCHAR(160),
  "grupo_sanguineo" VARCHAR(20),
  "observaciones_medicas" TEXT,
  "contacto_emergencia_nombre" VARCHAR(200),
  "contacto_emergencia_telefono" VARCHAR(50),
  "legacy_saac_id" INTEGER,
  "creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "actualizado_en" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "camp_inscripciones_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "camp_inscripciones_campamento_id_persona_id_key" UNIQUE ("campamento_id", "persona_id"),
  CONSTRAINT "camp_inscripciones_campamento_id_fkey" FOREIGN KEY ("campamento_id") REFERENCES "camp_campamentos"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "camp_inscripciones_persona_id_fkey" FOREIGN KEY ("persona_id") REFERENCES "personas"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "camp_inscripciones_plan_cuotas_id_fkey" FOREIGN KEY ("plan_cuotas_id") REFERENCES "camp_planes_cuotas"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "camp_inscripciones_campamento_id_rol_idx" ON "camp_inscripciones"("campamento_id", "rol");
CREATE INDEX IF NOT EXISTS "camp_inscripciones_persona_id_idx" ON "camp_inscripciones"("persona_id");
CREATE INDEX IF NOT EXISTS "camp_inscripciones_plan_cuotas_id_idx" ON "camp_inscripciones"("plan_cuotas_id");
CREATE INDEX IF NOT EXISTS "camp_inscripciones_legacy_saac_id_idx" ON "camp_inscripciones"("legacy_saac_id");

CREATE TABLE IF NOT EXISTS "camp_pagos" (
  "id" TEXT NOT NULL,
  "campamento_id" TEXT NOT NULL,
  "inscripcion_id" TEXT NOT NULL,
  "monto" DECIMAL(12,2) NOT NULL,
  "fecha" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "medio_pago" VARCHAR(60),
  "concepto" VARCHAR(200),
  "cuota_numero" INTEGER,
  "comprobante" VARCHAR(200),
  "registrado_por_usuario_id" TEXT NOT NULL,
  "legacy_saac_id" INTEGER,
  "creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "camp_pagos_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "camp_pagos_campamento_id_fkey" FOREIGN KEY ("campamento_id") REFERENCES "camp_campamentos"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "camp_pagos_inscripcion_id_fkey" FOREIGN KEY ("inscripcion_id") REFERENCES "camp_inscripciones"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "camp_pagos_registrado_por_usuario_id_fkey" FOREIGN KEY ("registrado_por_usuario_id") REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "camp_pagos_campamento_id_fecha_idx" ON "camp_pagos"("campamento_id", "fecha");
CREATE INDEX IF NOT EXISTS "camp_pagos_inscripcion_id_idx" ON "camp_pagos"("inscripcion_id");
CREATE INDEX IF NOT EXISTS "camp_pagos_legacy_saac_id_idx" ON "camp_pagos"("legacy_saac_id");

CREATE TABLE IF NOT EXISTS "camp_movimientos_caja" (
  "id" TEXT NOT NULL,
  "campamento_id" TEXT NOT NULL,
  "tipo" "TipoMovimientoCajaCampamento" NOT NULL,
  "categoria" VARCHAR(80),
  "descripcion" TEXT NOT NULL,
  "monto" DECIMAL(12,2) NOT NULL,
  "fecha" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "medio_pago" VARCHAR(60),
  "registrado_por_usuario_id" TEXT NOT NULL,
  "legacy_saac_id" INTEGER,
  "creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "camp_movimientos_caja_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "camp_movimientos_caja_campamento_id_fkey" FOREIGN KEY ("campamento_id") REFERENCES "camp_campamentos"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "camp_movimientos_caja_registrado_por_usuario_id_fkey" FOREIGN KEY ("registrado_por_usuario_id") REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "camp_movimientos_caja_campamento_id_tipo_fecha_idx" ON "camp_movimientos_caja"("campamento_id", "tipo", "fecha");
CREATE INDEX IF NOT EXISTS "camp_movimientos_caja_legacy_saac_id_idx" ON "camp_movimientos_caja"("legacy_saac_id");

CREATE TABLE IF NOT EXISTS "camp_grupos" (
  "id" TEXT NOT NULL,
  "campamento_id" TEXT NOT NULL,
  "nombre" VARCHAR(120) NOT NULL,
  "tipo" VARCHAR(30) NOT NULL DEFAULT 'EQUIPO',
  "capacidad" INTEGER,
  "restriccion_sexo" VARCHAR(16),
  "color" VARCHAR(24),
  "descripcion" TEXT NOT NULL DEFAULT '',
  "legacy_saac_id" INTEGER,
  "creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "actualizado_en" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "camp_grupos_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "camp_grupos_campamento_id_fkey" FOREIGN KEY ("campamento_id") REFERENCES "camp_campamentos"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "camp_grupos_campamento_id_tipo_idx" ON "camp_grupos"("campamento_id", "tipo");
CREATE INDEX IF NOT EXISTS "camp_grupos_legacy_saac_id_idx" ON "camp_grupos"("legacy_saac_id");

CREATE TABLE IF NOT EXISTS "camp_inscripciones_grupos" (
  "id" TEXT NOT NULL,
  "inscripcion_id" TEXT NOT NULL,
  "grupo_id" TEXT NOT NULL,
  "es_capitan" BOOLEAN NOT NULL DEFAULT false,
  "creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "camp_inscripciones_grupos_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "camp_inscripciones_grupos_inscripcion_id_grupo_id_key" UNIQUE ("inscripcion_id", "grupo_id"),
  CONSTRAINT "camp_inscripciones_grupos_inscripcion_id_fkey" FOREIGN KEY ("inscripcion_id") REFERENCES "camp_inscripciones"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "camp_inscripciones_grupos_grupo_id_fkey" FOREIGN KEY ("grupo_id") REFERENCES "camp_grupos"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "camp_inscripciones_grupos_grupo_id_idx" ON "camp_inscripciones_grupos"("grupo_id");

CREATE TABLE IF NOT EXISTS "camp_vehiculos" (
  "id" TEXT NOT NULL,
  "campamento_id" TEXT NOT NULL,
  "nombre" VARCHAR(120) NOT NULL,
  "tipo" VARCHAR(30) NOT NULL DEFAULT 'COLECTIVO',
  "capacidad_asientos" INTEGER NOT NULL,
  "patente" VARCHAR(24),
  "tramo" VARCHAR(16) NOT NULL DEFAULT 'AMBOS',
  "responsable_nombre" VARCHAR(160),
  "responsable_telefono" VARCHAR(50),
  "observaciones" TEXT,
  "legacy_saac_id" INTEGER,
  "creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "actualizado_en" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "camp_vehiculos_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "camp_vehiculos_campamento_id_fkey" FOREIGN KEY ("campamento_id") REFERENCES "camp_campamentos"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "camp_vehiculos_campamento_id_idx" ON "camp_vehiculos"("campamento_id");
CREATE INDEX IF NOT EXISTS "camp_vehiculos_legacy_saac_id_idx" ON "camp_vehiculos"("legacy_saac_id");

CREATE TABLE IF NOT EXISTS "camp_pasajeros_vehiculos" (
  "id" TEXT NOT NULL,
  "vehiculo_id" TEXT NOT NULL,
  "inscripcion_id" TEXT NOT NULL,
  "presente_ida" BOOLEAN NOT NULL DEFAULT false,
  "presente_vuelta" BOOLEAN NOT NULL DEFAULT false,
  "creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "camp_pasajeros_vehiculos_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "camp_pasajeros_vehiculos_vehiculo_id_inscripcion_id_key" UNIQUE ("vehiculo_id", "inscripcion_id"),
  CONSTRAINT "camp_pasajeros_vehiculos_vehiculo_id_fkey" FOREIGN KEY ("vehiculo_id") REFERENCES "camp_vehiculos"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "camp_pasajeros_vehiculos_inscripcion_id_fkey" FOREIGN KEY ("inscripcion_id") REFERENCES "camp_inscripciones"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "camp_pasajeros_vehiculos_inscripcion_id_idx" ON "camp_pasajeros_vehiculos"("inscripcion_id");

CREATE TABLE IF NOT EXISTS "camp_cronograma_categorias" (
  "id" TEXT NOT NULL,
  "campamento_id" TEXT NOT NULL,
  "nombre" VARCHAR(80) NOT NULL,
  "color" VARCHAR(24) NOT NULL DEFAULT '#1F5E4B',
  "icono" VARCHAR(40),
  "orden" INTEGER NOT NULL DEFAULT 0,
  "legacy_saac_id" INTEGER,
  "creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "camp_cronograma_categorias_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "camp_cronograma_categorias_campamento_id_fkey" FOREIGN KEY ("campamento_id") REFERENCES "camp_campamentos"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "camp_cronograma_categorias_campamento_id_orden_idx" ON "camp_cronograma_categorias"("campamento_id", "orden");
CREATE INDEX IF NOT EXISTS "camp_cronograma_categorias_legacy_saac_id_idx" ON "camp_cronograma_categorias"("legacy_saac_id");

CREATE TABLE IF NOT EXISTS "camp_cronograma_actividades" (
  "id" TEXT NOT NULL,
  "campamento_id" TEXT NOT NULL,
  "categoria_id" TEXT,
  "titulo" VARCHAR(160) NOT NULL,
  "descripcion" TEXT NOT NULL DEFAULT '',
  "lugar" VARCHAR(160) NOT NULL DEFAULT '',
  "fecha" DATE NOT NULL,
  "hora_inicio" VARCHAR(5) NOT NULL,
  "hora_fin" VARCHAR(5) NOT NULL,
  "responsable" VARCHAR(160),
  "legacy_saac_id" INTEGER,
  "creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "actualizado_en" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "camp_cronograma_actividades_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "camp_cronograma_actividades_campamento_id_fkey" FOREIGN KEY ("campamento_id") REFERENCES "camp_campamentos"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "camp_cronograma_actividades_categoria_id_fkey" FOREIGN KEY ("categoria_id") REFERENCES "camp_cronograma_categorias"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "camp_cronograma_actividades_campamento_id_fecha_hora_inicio_idx" ON "camp_cronograma_actividades"("campamento_id", "fecha", "hora_inicio");
CREATE INDEX IF NOT EXISTS "camp_cronograma_actividades_categoria_id_idx" ON "camp_cronograma_actividades"("categoria_id");
CREATE INDEX IF NOT EXISTS "camp_cronograma_actividades_legacy_saac_id_idx" ON "camp_cronograma_actividades"("legacy_saac_id");
