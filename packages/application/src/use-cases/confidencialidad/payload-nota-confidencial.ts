const ENVELOPE_MARKER = "__SAMI_RN06_V1__";

interface NotaPayloadEnvelope {
  marker: typeof ENVELOPE_MARKER;
  tituloResumen: string | null;
  contenido: string;
}

/**
 * Empaqueta el título resumen neutro junto al contenido antes de cifrarlo,
 * garantizando que ambos queden protegidos en reposo con AES-256-GCM y
 * manteniendo retrocompatibilidad con notas cifradas previamente como texto simple.
 */
export function empaquetarContenidoConfidencial(
  contenido: string,
  tituloResumen?: string | null
): string {
  const tituloLimpio = tituloResumen?.trim() || null;
  if (!tituloLimpio) {
    return contenido;
  }

  const envelope: NotaPayloadEnvelope = {
    marker: ENVELOPE_MARKER,
    tituloResumen: tituloLimpio,
    contenido
  };
  return JSON.stringify(envelope);
}

export function desempaquetarContenidoConfidencial(plainText: string): {
  tituloResumen: string | null;
  contenido: string;
} {
  if (plainText.startsWith("{")) {
    try {
      const parsed = JSON.parse(plainText) as Partial<NotaPayloadEnvelope>;
      if (
        parsed.marker === ENVELOPE_MARKER &&
        typeof parsed.contenido === "string"
      ) {
        return {
          tituloResumen:
            typeof parsed.tituloResumen === "string"
              ? parsed.tituloResumen
              : null,
          contenido: parsed.contenido
        };
      }
    } catch {
      // No es un sobre JSON; devolver texto plano directo
    }
  }

  return {
    tituloResumen: null,
    contenido: plainText
  };
}
