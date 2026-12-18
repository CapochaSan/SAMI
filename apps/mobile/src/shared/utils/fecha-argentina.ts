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

const MESES_ES = [
  "enero",
  "febrero",
  "marzo",
  "abril",
  "mayo",
  "junio",
  "julio",
  "agosto",
  "septiembre",
  "octubre",
  "noviembre",
  "diciembre"
];

function capitalizarPrimeraLetra(texto: string): string {
  if (!texto) return texto;
  return texto.charAt(0).toUpperCase() + texto.slice(1);
}

export function obtenerAnioMesArgentina(referencia: Date = new Date()): {
  anio: number;
  mesIndice: number;
} {
  const iso = obtenerFechaHoyArgentinaIso(referencia);
  const [anioStr, mesStr] = iso.split("-");
  return {
    anio: Number(anioStr),
    mesIndice: Math.max(0, Math.min(11, Number(mesStr) - 1))
  };
}

export function obtenerRangoMesArgentina(
  anio: number,
  mesIndice: number
): {
  desde: string;
  hasta: string;
  diasEnMes: number;
  primerDiaSemana: number;
} {
  const diasEnMes = new Date(Date.UTC(anio, mesIndice + 1, 0)).getUTCDate();
  const primerDiaSemana = new Date(Date.UTC(anio, mesIndice, 1)).getUTCDay();
  const mesPad = String(mesIndice + 1).padStart(2, "0");
  const diasPad = String(diasEnMes).padStart(2, "0");
  return {
    desde: `${anio}-${mesPad}-01`,
    hasta: `${anio}-${mesPad}-${diasPad}`,
    diasEnMes,
    primerDiaSemana
  };
}

export function formatearMesAnioEs(anio: number, mesIndice: number): string {
  const mes = MESES_ES[mesIndice] ?? "enero";
  return `${capitalizarPrimeraLetra(mes)} de ${anio}`;
}

export function formatearFechaLargaEs(iso: string): string {
  const [anioStr, mesStr, diaStr] = iso.slice(0, 10).split("-");
  const anio = Number(anioStr);
  const mesIndice = Number(mesStr) - 1;
  const dia = Number(diaStr);
  if (
    !Number.isFinite(anio) ||
    !Number.isFinite(mesIndice) ||
    !Number.isFinite(dia)
  ) {
    return iso;
  }
  const fechaUtc = new Date(Date.UTC(anio, mesIndice, dia));
  const nombreDia = DIAS_SEMANA[fechaUtc.getUTCDay()] ?? "";
  const nombreMes = MESES_ES[mesIndice] ?? "";
  return `${nombreDia}, ${dia} de ${nombreMes}`;
}

export function obtenerNombreDiaSemana(diaSemana: number): string {
  return DIAS_SEMANA[diaSemana] ?? "Día a definir";
}
