-- Migración idempotente: saneamiento de teléfonos con sufijos decimales (.0/.00) o caracteres sucios
-- Tabla real según schema.prisma: "personas" ("telefono_normalizado", "telefono_emergencia")

UPDATE "personas"
SET "telefono_normalizado" = CASE
  WHEN regexp_replace(
    regexp_replace(btrim("telefono_normalizado"), '[.,]0+$', ''),
    '[^0-9]',
    '',
    'g'
  ) = '' THEN NULL
  WHEN btrim("telefono_normalizado") LIKE '+%' THEN
    '+' || regexp_replace(
      regexp_replace(btrim("telefono_normalizado"), '[.,]0+$', ''),
      '[^0-9]',
      '',
      'g'
    )
  ELSE regexp_replace(
    regexp_replace(btrim("telefono_normalizado"), '[.,]0+$', ''),
    '[^0-9]',
    '',
    'g'
  )
END
WHERE "telefono_normalizado" IS NOT NULL
  AND (
    "telefono_normalizado" ~ '[.,]0+$'
    OR "telefono_normalizado" ~ '[^0-9+]'
    OR "telefono_normalizado" ~ '^\s|\s$'
  );

UPDATE "personas"
SET "telefono_emergencia" = CASE
  WHEN regexp_replace(
    regexp_replace(btrim("telefono_emergencia"), '[.,]0+$', ''),
    '[^0-9]',
    '',
    'g'
  ) = '' THEN NULL
  WHEN btrim("telefono_emergencia") LIKE '+%' THEN
    '+' || regexp_replace(
      regexp_replace(btrim("telefono_emergencia"), '[.,]0+$', ''),
      '[^0-9]',
      '',
      'g'
    )
  ELSE regexp_replace(
    regexp_replace(btrim("telefono_emergencia"), '[.,]0+$', ''),
    '[^0-9]',
    '',
    'g'
  )
END
WHERE "telefono_emergencia" IS NOT NULL
  AND (
    "telefono_emergencia" ~ '[.,]0+$'
    OR "telefono_emergencia" ~ '[^0-9+]'
    OR "telefono_emergencia" ~ '^\s|\s$'
  );
