const PREPOSICIONES_IGN = new Set([
  "de",
  "del",
  "la",
  "las",
  "los",
  "el",
  "y",
  "e",
  "para",
  "por",
  "en",
  "a",
  "al"
]);

/**
 * Genera hasta 2 iniciales significativas ignorando preposiciones/artículos comunes
 * (ej. "Ministerio de Niños" -> "MN").
 */
export function obtenerInicialesMinisterio(nombre: string): string {
  const palabras = nombre.split(/\s+/).filter(Boolean);
  const significativas = palabras.filter(
    (p) => !PREPOSICIONES_IGN.has(p.toLowerCase())
  );
  const fuente = significativas.length >= 2 ? significativas : palabras;
  const iniciales = fuente
    .slice(0, 2)
    .map((p) => p[0] ?? "")
    .join("")
    .toUpperCase();
  return iniciales || "MN";
}
