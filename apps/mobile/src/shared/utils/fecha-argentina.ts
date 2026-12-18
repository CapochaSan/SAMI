/**
 * Devuelve la fecha de hoy en formato YYYY-MM-DD según la zona horaria
 * America/Argentina/Cordoba (UTC-3), evitando desfase después de las 21:00 hs.
 */
export function obtenerFechaHoyArgentinaIso(referencia: Date = new Date()): string {
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Argentina/Cordoba",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  });
  const parts = formatter.formatToParts(referencia);
  const anio = parts.find((p) => p.type === "year")?.value ?? "2026";
  const mes = parts.find((p) => p.type === "month")?.value ?? "01";
  const dia = parts.find((p) => p.type === "day")?.value ?? "01";
  return `${anio}-${mes}-${dia}`;
}

const DIAS_SEMANA = [
  "Domingo",
  "Lunes",
  "Martes",
  "Miércoles",
  "Jueves",
  "Viernes",
  "Sábado"
];

export function formatearHorarioCelulaMobile(
  diaSemana: number | null,
  horario: string | null,
  frecuencia?: string
): string {
  const dia =
    diaSemana !== null && diaSemana >= 0 && diaSemana <= 6
      ? DIAS_SEMANA[diaSemana]
      : "Día a definir";
  const hora = horario ? `${horario} hs` : "Horario a definir";
  const freq =
    frecuencia === "QUINCENAL"
      ? " · Quincenal"
      : frecuencia === "MENSUAL"
        ? " · Mensual"
        : frecuencia === "SEMANAL"
          ? " · Semanal"
          : "";
  return `${dia} ${hora}${freq}`;
}
