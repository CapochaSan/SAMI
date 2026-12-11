-- Bloque 4B: Motor de búsqueda difusa tolerante a acentos, mayúsculas y errores tipográficos
-- Extensiones PostgreSQL: unaccent + pg_trgm
-- Seguridad RN-06: No se indexan notas_pastorales_confidenciales ni accesos_compartidos_nota.

CREATE EXTENSION IF NOT EXISTS unaccent;
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- Wrapper IMMUTABLE requerido por PostgreSQL para usar unaccent dentro de índices funcionales GIN
CREATE OR REPLACE FUNCTION public.immutable_unaccent(text)
RETURNS text
LANGUAGE sql
IMMUTABLE PARALLEL SAFE STRICT
AS $$
  SELECT public.unaccent('public.unaccent', $1);
$$;

-- Índices GIN trigram sobre Persona (nombre, apellido, nombre completo, teléfono)
CREATE INDEX IF NOT EXISTS idx_personas_nombre_trgm
  ON public.personas USING gin (public.immutable_unaccent(lower(nombre)) gin_trgm_ops);

CREATE INDEX IF NOT EXISTS idx_personas_apellido_trgm
  ON public.personas USING gin (public.immutable_unaccent(lower(apellido)) gin_trgm_ops);

CREATE INDEX IF NOT EXISTS idx_personas_nombre_completo_trgm
  ON public.personas USING gin (public.immutable_unaccent(lower(nombre || ' ' || apellido)) gin_trgm_ops);

CREATE INDEX IF NOT EXISTS idx_personas_telefono_trgm
  ON public.personas USING gin (telefono_normalizado gin_trgm_ops);

-- Índice GIN trigram sobre Ministerio (nombre)
CREATE INDEX IF NOT EXISTS idx_ministerios_nombre_trgm
  ON public.ministerios USING gin (public.immutable_unaccent(lower(nombre)) gin_trgm_ops);
