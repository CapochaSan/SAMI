-- Fase 21 (v2.16.0): Desacoplamiento de fecha de inicio en Plan de Lectura Anual Personal
-- 100% aditiva y retrocompatible sobre plan_lectura_preferencias (cero tablas RN-06).

ALTER TABLE "plan_lectura_preferencias"
  ADD COLUMN IF NOT EXISTS "modo_inicio" VARCHAR(20) NOT NULL DEFAULT 'calendar',
  ADD COLUMN IF NOT EXISTS "fecha_inicio_personalizada" VARCHAR(10);
