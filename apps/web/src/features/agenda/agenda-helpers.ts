import { CronogramaActividadDto } from "../../shared/contracts";

export const DIAS_SEMANA_LABELS = [
  "Domingo",
  "Lunes",
  "Martes",
  "Miércoles",
  "Jueves",
  "Viernes",
  "Sábado"
] as const;

export const DIAS_SEMANA_CORTOS = [
  "Dom",
  "Lun",
  "Mar",
  "Mié",
  "Jue",
  "Vie",
  "Sáb"
] as const;

export const SEMANAS_MES_LABELS: Record<number, string> = {
  1: "1er",
  2: "2do",
  3: "3er",
  4: "4to",
  5: "Último"
};

const DIAS_SEMANA_PLURAL = [
  "domingos",
  "lunes",
  "martes",
  "miércoles",
  "jueves",
  "viernes",
  "sábados"
] as const;

function normalizarComparacionTexto(texto: string): string {
  return texto
    .trim()
    .toLocaleLowerCase("es")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

export function formatearEtiquetaSuscripcion(
  ministerioNombre: string,
  rolServicio?: string | null
): string {
  const nombreLimpio = ministerioNombre.trim();
  const rolLimpio = rolServicio?.trim() ?? "";
  if (!rolLimpio) return nombreLimpio;
  if (
    normalizarComparacionTexto(rolLimpio) ===
    normalizarComparacionTexto(nombreLimpio)
  ) {
    return nombreLimpio;
  }
  return `${nombreLimpio} (${rolLimpio})`;
}

export function formatearReglaCronograma(cron: CronogramaActividadDto): string {
  const dia = DIAS_SEMANA_LABELS[cron.diaSemana] ?? "Día";
  if (cron.frecuencia === "MENSUAL_ORDINAL" && cron.semanaDelMes) {
    const ord = SEMANAS_MES_LABELS[cron.semanaDelMes] ?? `${cron.semanaDelMes}°`;
    return `${ord} ${dia.toLowerCase()} de cada mes · ${cron.horaInicio} hs`;
  }
  const diaPlural = DIAS_SEMANA_PLURAL[cron.diaSemana] ?? dia.toLowerCase();
  return `Todos los ${diaPlural} · ${cron.horaInicio} hs`;
}

export function formatearYyyyMmDd(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function formatearDatetimeLocalInput(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  const h = String(d.getHours()).padStart(2, "0");
  const min = String(d.getMinutes()).padStart(2, "0");
  return `${y}-${m}-${day}T${h}:${min}`;
}

export function formatearFechaHoraLegible(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString("es-AR", {
    weekday: "short",
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit"
  });
}

export interface CeldaMes {
  fecha: string;
  diaNumero: number;
  esMesActual: boolean;
  esHoy: boolean;
}

export function construirGrillaMes(anio: number, mesCeroIndex: number): CeldaMes[] {
  const primero = new Date(anio, mesCeroIndex, 1);
  const ultimo = new Date(anio, mesCeroIndex + 1, 0);
  const hoyStr = formatearYyyyMmDd(new Date());

  const inicioGrilla = new Date(primero);
  inicioGrilla.setDate(primero.getDate() - primero.getDay());

  const finGrilla = new Date(ultimo);
  finGrilla.setDate(ultimo.getDate() + (6 - ultimo.getDay()));

  const celdas: CeldaMes[] = [];
  const cursor = new Date(inicioGrilla);
  while (cursor <= finGrilla) {
    const fecha = formatearYyyyMmDd(cursor);
    celdas.push({
      fecha,
      diaNumero: cursor.getDate(),
      esMesActual: cursor.getMonth() === mesCeroIndex,
      esHoy: fecha === hoyStr
    });
    cursor.setDate(cursor.getDate() + 1);
  }
  return celdas;
}

export function nombreMesAnio(anio: number, mesCeroIndex: number): string {
  const d = new Date(anio, mesCeroIndex, 1);
  const texto = d.toLocaleDateString("es-AR", {
    month: "long",
    year: "numeric"
  });
  return texto.charAt(0).toUpperCase() + texto.slice(1);
}
