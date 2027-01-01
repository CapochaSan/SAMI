export const DIAS_POR_MES_PLAN = [
  31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31
] as const;

export const TOTAL_DIAS_PLAN_LECTURA = 365;

export type EstadoDiaLectura = "PENDIENTE" | "PARCIAL" | "COMPLETO";

export interface ProgresoDiaLecturaInput {
  ntLeido: boolean;
  atLeido: boolean;
  complementarioLeido: boolean;
}

export type AccionToggleLectura =
  | { tipo: "TOGGLE_DIA" }
  | { tipo: "TOGGLE_PASAJE"; pasaje: "NT" | "AT" | "COMPLEMENTARIO" };

export interface FechaCalendarioSimple {
  anio: number;
  mes: number;
  dia: number;
}

export interface ResultadoEstadisticasLectura {
  completados: number;
  parciales: number;
  pasajesCompletadosTotal: number;
  total: number;
  porcentaje: number;
  rachaActual: number;
  diasAtrasados: number[];
}

export class CalculadoraProgresoLecturaService {
  /**
   * Mapea (mes 1..12, día 1..31) al índice 1..365 del plan anual.
   * En años bisiestos, el 29 de febrero se vincula al día 59 (28 Feb)
   * marcando `esBisiesto29Feb: true` para no crashear ni romper rachas.
   */
  public static obtenerDiaDelAnio(
    mes: number,
    dia: number
  ): { diaDelAnio: number; esBisiesto29Feb: boolean } {
    if (!Number.isInteger(mes) || mes < 1 || mes > 12) {
      throw new RangeError(`Mes inválido para el plan de lectura: ${mes}`);
    }
    if (mes === 2 && dia === 29) {
      return { diaDelAnio: 59, esBisiesto29Feb: true };
    }
    const maxDia = DIAS_POR_MES_PLAN[mes - 1]!;
    if (!Number.isInteger(dia) || dia < 1 || dia > maxDia) {
      throw new RangeError(
        `Día inválido (${dia}) para el mes ${mes} del plan de lectura.`
      );
    }
    let acumulado = 0;
    for (let i = 0; i < mes - 1; i++) {
      acumulado += DIAS_POR_MES_PLAN[i]!;
    }
    return { diaDelAnio: acumulado + dia, esBisiesto29Feb: false };
  }

  public static derivarEstadoDia(
    p?: ProgresoDiaLecturaInput | null
  ): EstadoDiaLectura {
    if (!p) return "PENDIENTE";
    const count =
      (p.ntLeido ? 1 : 0) +
      (p.atLeido ? 1 : 0) +
      (p.complementarioLeido ? 1 : 0);
    if (count === 3) return "COMPLETO";
    if (count > 0) return "PARCIAL";
    return "PENDIENTE";
  }

  public static aplicarToggleLecturaDia(
    actual: ProgresoDiaLecturaInput,
    accion: AccionToggleLectura
  ): ProgresoDiaLecturaInput {
    if (accion.tipo === "TOGGLE_DIA") {
      const estaCompleto =
        actual.ntLeido && actual.atLeido && actual.complementarioLeido;
      if (estaCompleto) {
        return {
          ntLeido: false,
          atLeido: false,
          complementarioLeido: false
        };
      }
      return {
        ntLeido: true,
        atLeido: true,
        complementarioLeido: true
      };
    }

    if (accion.pasaje === "NT") {
      return { ...actual, ntLeido: !actual.ntLeido };
    }
    if (accion.pasaje === "AT") {
      return { ...actual, atLeido: !actual.atLeido };
    }
    return { ...actual, complementarioLeido: !actual.complementarioLeido };
  }

  public static calcularEstadisticas(params: {
    anio: number;
    fechaHoyCordoba: FechaCalendarioSimple;
    progresoPorDia: Record<number, ProgresoDiaLecturaInput>;
  }): ResultadoEstadisticasLectura {
    const { anio, fechaHoyCordoba, progresoPorDia } = params;
    let completados = 0;
    let parciales = 0;
    let pasajesCompletadosTotal = 0;

    const esCompleto = (dia: number): boolean =>
      this.derivarEstadoDia(progresoPorDia[dia]) === "COMPLETO";

    for (let d = 1; d <= TOTAL_DIAS_PLAN_LECTURA; d++) {
      const p = progresoPorDia[d];
      if (!p) continue;
      pasajesCompletadosTotal +=
        (p.ntLeido ? 1 : 0) +
        (p.atLeido ? 1 : 0) +
        (p.complementarioLeido ? 1 : 0);
      const estado = this.derivarEstadoDia(p);
      if (estado === "COMPLETO") completados += 1;
      else if (estado === "PARCIAL") parciales += 1;
    }

    const porcentaje =
      Math.round((completados / TOTAL_DIAS_PLAN_LECTURA) * 1000) / 10;

    const diaHoy = this.obtenerDiaDelAnio(
      fechaHoyCordoba.mes,
      fechaHoyCordoba.dia
    ).diaDelAnio;

    // Racha consecutiva (tolerando que hoy aún no se haya marcado si ayer sí se leyó)
    let rachaActual = 0;
    if (anio === fechaHoyCordoba.anio) {
      let cursor = esCompleto(diaHoy) ? diaHoy : diaHoy - 1;
      while (cursor >= 1 && esCompleto(cursor)) {
        rachaActual += 1;
        cursor -= 1;
      }
    } else if (anio < fechaHoyCordoba.anio) {
      let cursor = TOTAL_DIAS_PLAN_LECTURA;
      while (cursor >= 1 && esCompleto(cursor)) {
        rachaActual += 1;
        cursor -= 1;
      }
    }

    const diasAtrasados: number[] = [];
    if (anio === fechaHoyCordoba.anio) {
      for (let d = 1; d < diaHoy; d++) {
        if (!esCompleto(d)) diasAtrasados.push(d);
      }
    } else if (anio < fechaHoyCordoba.anio) {
      for (let d = 1; d <= TOTAL_DIAS_PLAN_LECTURA; d++) {
        if (!esCompleto(d)) diasAtrasados.push(d);
      }
    }

    return {
      completados,
      parciales,
      pasajesCompletadosTotal,
      total: TOTAL_DIAS_PLAN_LECTURA,
      porcentaje,
      rachaActual,
      diasAtrasados
    };
  }
}
