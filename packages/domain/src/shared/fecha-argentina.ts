export interface FechaCalendarioArgentina {
  anio: number;
  /** Mes 1..12 en horario de Argentina (UTC-3). */
  mes: number;
  /** Mes 0..11 equivalente a Date.getMonth(). */
  mesIndice: number;
  dia: number;
}

const FORMATTER_FECHA_AR = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/Argentina/Cordoba",
  year: "numeric",
  month: "2-digit",
  day: "2-digit"
});

/**
 * Obtiene año, mes y día calendario en zona horaria de Argentina (America/Argentina/Cordoba, UTC-3),
 * evitando desfases de día después de las 21:00 hs respecto a UTC.
 */
export function obtenerFechaHoyArgentina(
  referencia: Date = new Date()
): FechaCalendarioArgentina {
  const parts = FORMATTER_FECHA_AR.formatToParts(referencia);
  const anio = Number(parts.find((p) => p.type === "year")?.value ?? 1970);
  const mes = Number(parts.find((p) => p.type === "month")?.value ?? 1);
  const dia = Number(parts.find((p) => p.type === "day")?.value ?? 1);
  return {
    anio,
    mes,
    mesIndice: mes - 1,
    dia
  };
}
