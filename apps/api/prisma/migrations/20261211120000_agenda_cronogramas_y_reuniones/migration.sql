-- Fase 5: Agenda, Cronogramas Recurrentes, Suscripciones de Ministerios, Reuniones de Equipo y Notas

CREATE TYPE "FrecuenciaCronogramaDb" AS ENUM ('SEMANAL', 'MENSUAL_ORDINAL');
CREATE TYPE "TipoEventoAgendaDb" AS ENUM (
  'REUNION_EQUIPO',
  'ACTIVIDAD_ESPECIAL',
  'REPROGRAMACION',
  'SUSPENSION',
  'SUSPENSION_GLOBAL'
);
CREATE TYPE "EstadoEventoAgendaDb" AS ENUM (
  'PROGRAMADA',
  'REPROGRAMADA',
  'CANCELADA',
  'REALIZADA'
);

CREATE TABLE "cronogramas_actividad" (
  "id" TEXT NOT NULL,
  "iglesia_id" TEXT NOT NULL,
  "ministerio_id" TEXT,
  "titulo" VARCHAR(140) NOT NULL,
  "descripcion" TEXT NOT NULL DEFAULT '',
  "frecuencia" "FrecuenciaCronogramaDb" NOT NULL DEFAULT 'SEMANAL',
  "dia_semana" INTEGER NOT NULL,
  "semana_del_mes" INTEGER,
  "hora_inicio" VARCHAR(5) NOT NULL,
  "duracion_minutos" INTEGER NOT NULL DEFAULT 90,
  "lugar" VARCHAR(140) NOT NULL DEFAULT '',
  "activo" BOOLEAN NOT NULL DEFAULT true,
  "creado_por_id" VARCHAR(64) NOT NULL,
  "creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "actualizado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "cronogramas_actividad_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "cronogramas_actividad_iglesia_id_fkey"
    FOREIGN KEY ("iglesia_id") REFERENCES "iglesias"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "cronogramas_actividad_ministerio_id_fkey"
    FOREIGN KEY ("ministerio_id") REFERENCES "ministerios"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "cronogramas_actividad_iglesia_id_activo_idx"
  ON "cronogramas_actividad"("iglesia_id", "activo");
CREATE INDEX "cronogramas_actividad_ministerio_id_activo_idx"
  ON "cronogramas_actividad"("ministerio_id", "activo");

CREATE TABLE "suscripciones_ministerio_cronograma" (
  "id" TEXT NOT NULL,
  "cronograma_id" TEXT NOT NULL,
  "ministerio_id" TEXT NOT NULL,
  "rol_servicio" VARCHAR(140) NOT NULL DEFAULT '',
  "creado_por_id" VARCHAR(64) NOT NULL,
  "creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "suscripciones_ministerio_cronograma_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "suscripciones_ministerio_cronograma_cronograma_id_fkey"
    FOREIGN KEY ("cronograma_id") REFERENCES "cronogramas_actividad"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "suscripciones_ministerio_cronograma_ministerio_id_fkey"
    FOREIGN KEY ("ministerio_id") REFERENCES "ministerios"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "suscripciones_ministerio_cronograma_cronograma_id_ministerio_id_key"
  ON "suscripciones_ministerio_cronograma"("cronograma_id", "ministerio_id");
CREATE INDEX "suscripciones_ministerio_cronograma_ministerio_id_idx"
  ON "suscripciones_ministerio_cronograma"("ministerio_id");

CREATE TABLE "reuniones_agenda" (
  "id" TEXT NOT NULL,
  "iglesia_id" TEXT NOT NULL,
  "ministerio_id" TEXT,
  "cronograma_origen_id" TEXT,
  "fecha_ocurrencia_original" DATE,
  "tipo" "TipoEventoAgendaDb" NOT NULL DEFAULT 'REUNION_EQUIPO',
  "estado" "EstadoEventoAgendaDb" NOT NULL DEFAULT 'PROGRAMADA',
  "titulo" VARCHAR(160) NOT NULL,
  "descripcion" TEXT NOT NULL DEFAULT '',
  "fecha_inicio" TIMESTAMP(3) NOT NULL,
  "fecha_fin" TIMESTAMP(3),
  "lugar" VARCHAR(140) NOT NULL DEFAULT '',
  "motivo_cambio" TEXT,
  "creado_por_id" VARCHAR(64) NOT NULL,
  "creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "actualizado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "reuniones_agenda_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "reuniones_agenda_iglesia_id_fkey"
    FOREIGN KEY ("iglesia_id") REFERENCES "iglesias"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "reuniones_agenda_ministerio_id_fkey"
    FOREIGN KEY ("ministerio_id") REFERENCES "ministerios"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "reuniones_agenda_cronograma_origen_id_fkey"
    FOREIGN KEY ("cronograma_origen_id") REFERENCES "cronogramas_actividad"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE INDEX "reuniones_agenda_iglesia_id_fecha_inicio_idx"
  ON "reuniones_agenda"("iglesia_id", "fecha_inicio");
CREATE INDEX "reuniones_agenda_ministerio_id_fecha_inicio_idx"
  ON "reuniones_agenda"("ministerio_id", "fecha_inicio");
CREATE INDEX "reuniones_agenda_cronograma_origen_id_fecha_ocurrencia_original_idx"
  ON "reuniones_agenda"("cronograma_origen_id", "fecha_ocurrencia_original");

CREATE TABLE "notas_reunion" (
  "id" TEXT NOT NULL,
  "reunion_id" TEXT NOT NULL,
  "autor_usuario_id" VARCHAR(64) NOT NULL,
  "autor_email" VARCHAR(254) NOT NULL,
  "titulo" VARCHAR(160) NOT NULL DEFAULT '',
  "contenido" TEXT NOT NULL,
  "creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "actualizado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "notas_reunion_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "notas_reunion_reunion_id_fkey"
    FOREIGN KEY ("reunion_id") REFERENCES "reuniones_agenda"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "notas_reunion_reunion_id_idx" ON "notas_reunion"("reunion_id");
