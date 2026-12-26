ALTER TABLE "reuniones_agenda" ADD COLUMN IF NOT EXISTS "saac_event_id" VARCHAR(80);
CREATE UNIQUE INDEX IF NOT EXISTS "reuniones_agenda_saac_event_id_key" ON "reuniones_agenda"("saac_event_id");
