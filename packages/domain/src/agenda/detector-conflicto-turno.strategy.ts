export const MENSAJE_PERSONA_NO_HABILITADA_TURNO =
  "Esta persona no se encuentra habilitada para asignación de turnos en este momento.";

export const DURACION_FALLBACK_TURNO_MS = 2 * 60 * 60 * 1000;

export type EstadoTurnoDominio = "PENDIENTE" | "CONFIRMADO" | "RECHAZADO";

export interface EvaluarElegibilidadTurnoInput {
  eliminado: boolean;
  enDisciplina: boolean;
}

export interface ResultadoElegibilidadTurno {
  elegible: boolean;
  motivoNeutro: string | null;
}

export interface ReunionTurnoIntervaloInput {
  id: string;
  titulo?: string;
  fechaInicio: Date | string;
  fechaFin?: Date | string | null;
}

export interface AsignacionTurnoExistenteInput {
  id: string;
  reunionAgendaId: string;
  reunionTitulo: string;
  rolTurno: string;
  estado: EstadoTurnoDominio;
  fechaInicio: Date | string;
  fechaFin?: Date | string | null;
}

export interface ConflictoHorarioTurno {
  asignacionId: string;
  reunionAgendaId: string;
  reunionTitulo: string;
  rolTurno: string;
  estado: EstadoTurnoDominio;
  fechaInicio: string;
  fechaFin: string;
}

function toMs(val: Date | string): number {
  return val instanceof Date ? val.getTime() : Date.parse(val);
}

/**
 * Estrategia pura de dominio para validar elegibilidad silenciosa y detectar
 * solapamientos horarios entre turnos de servidores sobre `reuniones_agenda`.
 */
export class DetectorConflictoTurnoStrategy {
  public static evaluarElegibilidadPersona(
    input: EvaluarElegibilidadTurnoInput
  ): ResultadoElegibilidadTurno {
    if (input.eliminado || input.enDisciplina) {
      return {
        elegible: false,
        motivoNeutro: MENSAJE_PERSONA_NO_HABILITADA_TURNO
      };
    }
    return {
      elegible: true,
      motivoNeutro: null
    };
  }

  public static resolverIntervalo(params: {
    fechaInicio: Date | string;
    fechaFin?: Date | string | null;
  }): { inicioMs: number; finMs: number } {
    const inicioMs = toMs(params.fechaInicio);
    const finRaw = params.fechaFin ? toMs(params.fechaFin) : Number.NaN;
    const finMs =
      Number.isFinite(finRaw) && finRaw > inicioMs
        ? finRaw
        : inicioMs + DURACION_FALLBACK_TURNO_MS;
    return { inicioMs, finMs };
  }

  public static detectarConflictos(params: {
    reunionObjetivo: ReunionTurnoIntervaloInput;
    asignacionesExistentes: readonly AsignacionTurnoExistenteInput[];
  }): ConflictoHorarioTurno[] {
    const objetivo = DetectorConflictoTurnoStrategy.resolverIntervalo({
      fechaInicio: params.reunionObjetivo.fechaInicio,
      fechaFin: params.reunionObjetivo.fechaFin
    });

    if (!Number.isFinite(objetivo.inicioMs) || !Number.isFinite(objetivo.finMs)) {
      return [];
    }

    const conflictos: ConflictoHorarioTurno[] = [];

    for (const asig of params.asignacionesExistentes) {
      if (asig.reunionAgendaId === params.reunionObjetivo.id) continue;
      if (asig.estado === "RECHAZADO") continue;

      const otro = DetectorConflictoTurnoStrategy.resolverIntervalo({
        fechaInicio: asig.fechaInicio,
        fechaFin: asig.fechaFin
      });
      if (!Number.isFinite(otro.inicioMs) || !Number.isFinite(otro.finMs)) {
        continue;
      }

      // Solapamiento estricto: intervalos contiguos (10-12 y 12-14) NO chocan
      if (objetivo.inicioMs < otro.finMs && otro.inicioMs < objetivo.finMs) {
        conflictos.push({
          asignacionId: asig.id,
          reunionAgendaId: asig.reunionAgendaId,
          reunionTitulo: asig.reunionTitulo,
          rolTurno: asig.rolTurno,
          estado: asig.estado,
          fechaInicio: new Date(otro.inicioMs).toISOString(),
          fechaFin: new Date(otro.finMs).toISOString()
        });
      }
    }

    return conflictos;
  }
}
