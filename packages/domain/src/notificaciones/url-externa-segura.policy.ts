const REGEX_HTTPS_HOST =
  /^https:\/\/([a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)*)(?::\d{1,5})?(?:[/?#].*)?$/i;

/**
 * Valida que una URL externa (por ejemplo, enlace de Google Maps) sea estrictamente
 * una URL HTTPS válida, rechazando http:// inseguro, javascript:, data:, vbscript:,
 * rutas relativas o protocol-relative (//...).
 * Implementado sin APIs globales para mantener 0 dependencias en @sami/domain.
 */
export function esUrlExternaSegura(url: string): boolean {
  if (typeof url !== "string") return false;
  const trimmed = url.trim();
  if (!trimmed) return false;
  if (/[\u0000-\u001F\u007F\s]/.test(trimmed)) {
    return false;
  }
  if (!trimmed.toLowerCase().startsWith("https://")) {
    return false;
  }
  const match = REGEX_HTTPS_HOST.exec(trimmed);
  if (!match || !match[1]) {
    return false;
  }
  return true;
}
