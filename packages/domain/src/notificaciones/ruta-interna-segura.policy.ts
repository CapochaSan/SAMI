const RUTAS_RN06_PROHIBIDAS = [
  "/consejeria",
  "/notas-confidenciales",
  "/procesos-pastorales"
] as const;

const REGEX_RUTA_INTERNA_SEGURA = /^\/[a-zA-Z0-9\-_/?=&%#]*$/;

/**
 * Valida que una ruta de navegación interna para notificaciones sea segura:
 * - Debe comenzar con "/" y no con "//"
 * - Sin ".." ni "\\" ni esquemas externos ("http:", "https:", "javascript:", "data:")
 * - Nunca apunta a rutas de la bóveda RN-06 (/consejeria, /notas-confidenciales, /procesos-pastorales)
 */
export function esRutaInternaSegura(ruta: string): boolean {
  if (typeof ruta !== "string") return false;
  const trimmed = ruta.trim();
  if (!trimmed || !trimmed.startsWith("/") || trimmed.startsWith("//")) {
    return false;
  }
  if (trimmed.includes("..") || trimmed.includes("\\")) {
    return false;
  }
  const lower = trimmed.toLowerCase();
  if (
    lower.includes("http:") ||
    lower.includes("https:") ||
    lower.includes("javascript:") ||
    lower.includes("data:")
  ) {
    return false;
  }
  if (!REGEX_RUTA_INTERNA_SEGURA.test(trimmed)) {
    return false;
  }
  const pathSolo = lower.split(/[?#]/)[0] ?? "";
  for (const prohibida of RUTAS_RN06_PROHIBIDAS) {
    if (pathSolo === prohibida || pathSolo.startsWith(`${prohibida}/`)) {
      return false;
    }
  }
  return true;
}
