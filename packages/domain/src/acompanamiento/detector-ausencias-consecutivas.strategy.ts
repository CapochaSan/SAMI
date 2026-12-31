export const UMBRAL_AUSENCIAS_MIN = 2;
export const UMBRAL_AUSENCIAS_MAX = 10;
export const UMBRAL_AUSENCIAS_DEFAULT = 3;

export const ESTADOS_EXCLUIDOS_ALERTA_AUSENCIA = new Set<string>([
  "INACTIVO",
  "TRASLADADO",
  "FALLECIDO"
]);

export interface PersonaAlertaAusenciaInput {
  id: string;
  eliminado: boolean;
  enDisciplina: boolean;
  estado: string;
}

export interface EncuentroAsistenciaEvaluacionInput {
  id: string;
  fecha: Date | string;
  totalAsistenciasRegistradas: number;
  /** `true` si estuvo presente, `false` o `null`/`undefined` si ausente en encuentro con asistencia tomada */
  presente: boolean | null | undefined;
}

export interface GestionAlertaAusenciaPreviaInput {
  ultimoEncuentroEvaluadoId: string;
}

export interface ResultadoEvaluacionAusencia {
  rachaAusencias: number;
  umbralAplicado: number;
  ultimoEncuentroId: string;
  ultimaFechaEncuentro: string;
  ultimaAsistenciaFecha: string | null;
}

function toIsoDateDay(val: Date | string): string {
  const dt = val instanceof Date ? val : new Date(val);
  if (Number.isNaN(dt.getTime())) return "";
  return dt.toISOString().slice(0, 10);
}

function toMs(val: Date | string): number {
  return val instanceof Date ? val.getTime() : Date.parse(val);
}

/**
 * Estrategia pura de dominio para detectar rachas de ausencias consecutivas
 * en células o subgrupos/clases (nunca en cultos generales).
 */
export class DetectorAusenciasConsecutivasStrategy {
  public static resolverUmbralEfectivo(params: {
    umbralEntidad?: number | null;
    umbralIglesia?: number | null;
  }): number {
    const raw =
      params.umbralEntidad ?? params.umbralIglesia ?? UMBRAL_AUSENCIAS_DEFAULT;
    if (!Number.isFinite(raw)) return UMBRAL_AUSENCIAS_DEFAULT;
    return Math.min(
      UMBRAL_AUSENCIAS_MAX,
      Math.max(UMBRAL_AUSENCIAS_MIN, Math.trunc(raw))
    );
  }

  public static evaluarIntegrante(params: {
    persona: PersonaAlertaAusenciaInput;
    fechaAlta: Date | string;
    encuentros: readonly EncuentroAsistenciaEvaluacionInput[];
    gestionPrevia?: GestionAlertaAusenciaPreviaInput | null;
    umbralEfectivo: number;
  }): ResultadoEvaluacionAusencia | null {
    const { persona, fechaAlta, encuentros, gestionPrevia } = params;
    const umbral = DetectorAusenciasConsecutivasStrategy.resolverUmbralEfectivo({
      umbralEntidad: params.umbralEfectivo
    });

    // Ocultamiento silencioso de disciplina, eliminados y estados de salida
    if (
      persona.eliminado ||
      persona.enDisciplina ||
      ESTADOS_EXCLUIDOS_ALERTA_AUSENCIA.has(persona.estado)
    ) {
      return null;
    }

    const altaDia = toIsoDateDay(fechaAlta);
    if (!altaDia) return null;

    // Solo encuentros con asistencia registrada y posteriores o iguales al día de alta
    const evaluables = encuentros
      .filter((enc) => {
        if (enc.totalAsistenciasRegistradas <= 0) return false;
        const encDia = toIsoDateDay(enc.fecha);
        return Boolean(encDia) && encDia >= altaDia;
      })
      .slice()
      .sort((a, b) => toMs(b.fecha) - toMs(a.fecha));

    if (evaluables.length === 0) return null;

    let rachaAusencias = 0;
    let ultimaAsistenciaFecha: string | null = null;

    for (const enc of evaluables) {
      if (enc.presente === true) {
        ultimaAsistenciaFecha = new Date(toMs(enc.fecha)).toISOString();
        break;
      }
      rachaAusencias += 1;
    }

    if (rachaAusencias < umbral) {
      return null;
    }

    const ultimoEncuentro = evaluables[0]!;
    // Anti-fatiga: si ya se gestionó exactamente con este último encuentro, suprimir
    // Se reactiva automáticamente ante un nuevo encuentro posterior con ausencia
    if (gestionPrevia?.ultimoEncuentroEvaluadoId === ultimoEncuentro.id) {
      return null;
    }

    return {
      rachaAusencias,
      umbralAplicado: umbral,
      ultimoEncuentroId: ultimoEncuentro.id,
      ultimaFechaEncuentro: new Date(toMs(ultimoEncuentro.fecha)).toISOString(),
      ultimaAsistenciaFecha
    };
  }
}
