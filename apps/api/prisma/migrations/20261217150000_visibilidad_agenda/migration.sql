DO $$ BEGIN
  CREATE TYPE "VisibilidadAgendaDb" AS ENUM ('PUBLICO_CONGREGACION', 'SOLO_MINISTERIO');
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

ALTER TABLE "cronogramas_actividad"
  ADD COLUMN IF NOT EXISTS "visibilidad" "VisibilidadAgendaDb" NOT NULL DEFAULT 'PUBLICO_CONGREGACION';

ALTER TABLE "reuniones_agenda"
  ADD COLUMN IF NOT EXISTS "visibilidad" "VisibilidadAgendaDb" NOT NULL DEFAULT 'PUBLICO_CONGREGACION';
