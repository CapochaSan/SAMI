export type EstadoEfectivoReunion =
  | "PROGRAMADA"
  | "REPROGRAMADA"
  | "CANCELADA"
  | "FINALIZADA";

export interface ResolverEstadoEfectivoInput {
  estadoPersistido: string;
  fechaHoraInicio: Date;
  fechaHoraFin?: Date | null;
  duracionDefaultMinutos?: number;
  ahora?: Date;
}

export interface EstadoEfectivoReunionResult {
  estadoEfectivo: EstadoEfectivoReunion;
  autoFinalizada: boolean;
  enCurso: boolean;
  fechaHoraFinEfectiva: Date;
}

const DEFAULT_DURACION_MINUTOS = 120; // 2 horas por defecto para registros históricos sin horaFin

/**
 * Función pura de dominio (sin acoplar a Prisma ni UI) que determina
 * si una reunión/evento está programada, reprogramada, en curso, cancelada o finalizada.
 */
export function resolverEstadoEfectivoReunion(
  input: ResolverEstadoEfectivoInput
): EstadoEfectivoReunionResult {
  const ahora = input.ahora ?? new Date();
  const duracionMin =
    input.duracionDefaultMinutos && input.duracionDefaultMinutos > 0
      ? input.duracionDefaultMinutos
      : DEFAULT_DURACION_MINUTOS;

  const finEsValida =
    input.fechaHoraFin instanceof Date &&
    !Number.isNaN(input.fechaHoraFin.getTime()) &&
    input.fechaHoraFin.getTime() > input.fechaHoraInicio.getTime();

  const fechaHoraFinEfectiva = finEsValida
    ? input.fechaHoraFin!
    : new Date(input.fechaHoraInicio.getTime() + duracionMin * 60_000);

  const estado = (input.estadoPersistido || "PROGRAMADA").toUpperCase();

  if (estado === "CANCELADA" || estado === "SUSPENDIDA") {
    return {
      estadoEfectivo: "CANCELADA",
      autoFinalizada: false,
      enCurso: false,
      fechaHoraFinEfectiva
    };
  }

  if (estado === "FINALIZADA" || estado === "REALIZADA") {
    return {
      estadoEfectivo: "FINALIZADA",
      autoFinalizada: false,
      enCurso: false,
      fechaHoraFinEfectiva
    };
  }

  if (ahora.getTime() >= fechaHoraFinEfectiva.getTime()) {
    return {
      estadoEfectivo: "FINALIZADA",
      autoFinalizada: true,
      enCurso: false,
      fechaHoraFinEfectiva
    };
  }

  const enCurso =
    ahora.getTime() >= input.fechaHoraInicio.getTime() &&
    ahora.getTime() < fechaHoraFinEfectiva.getTime();

  return {
    estadoEfectivo: estado === "REPROGRAMADA" ? "REPROGRAMADA" : "PROGRAMADA",
    autoFinalizada: false,
    enCurso,
    fechaHoraFinEfectiva
  };
}

export function calcularDuracionDesdeHoras(
  horaInicio: string,
  horaFin: string
): number | null {
  const m1 = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(horaInicio.trim());
  const m2 = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(horaFin.trim());
  if (!m1 || !m2) return null;
  const start = Number(m1[1]) * 60 + Number(m1[2]);
  const end = Number(m2[1]) * 60 + Number(m2[2]);
  if (end <= start) return null;
  return end - start;
}

export function sumarMinutosAHora(horaInicio: string, minutos: number): string {
  const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(horaInicio.trim());
  if (!m) return "23:59";
  const total = Number(m[1]) * 60 + Number(m[2]) + Math.max(0, minutos);
  const clamped = ((total % 1440) + 1440) % 1440;
  const h = Math.floor(clamped / 60);
  const min = clamped % 60;
  return `${String(h).padStart(2, "0")}:${String(min).padStart(2, "0")}`;
}
