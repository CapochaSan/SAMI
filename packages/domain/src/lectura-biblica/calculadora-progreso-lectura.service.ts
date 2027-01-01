export const DIAS_POR_MES_PLAN = [
  31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31
] as const;

export const TOTAL_DIAS_PLAN_LECTURA = 365;

export type EstadoDiaLectura = "PENDIENTE" | "PARCIAL" | "COMPLETO";
export type ReadingPlanMode = "calendar" | "from_day_1";
export type EstadoCicloPlanLectura =
  | "PROGRAMADO"
  | "EN_CURSO"
  | "COMPLETADO_PLAZO";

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

export interface ContextoDiaObjetivoPlan {
  readingPlanMode: ReadingPlanMode;
  readingPlanStartDate: string | null;
  cicloAnio: number;
  diaObjetivoHoy: number;
  diasTranscurridos: number;
  estadoCiclo: EstadoCicloPlanLectura;
  esBisiesto29Feb: boolean;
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

const MS_POR_DIA = 86_400_000;

export class CalculadoraProgresoLecturaService {
  /**
   * Parsea una fecha ISO "YYYY-MM-DD" validando que sea una fecha calendario real.
   */
  public static parsearFechaIso(iso: string): FechaCalendarioSimple {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim());
    if (!match) {
      throw new RangeError(`Fecha ISO inválida: ${iso}`);
    }
    const anio = Number(match[1]);
    const mes = Number(match[2]);
    const dia = Number(match[3]);
    const check = new Date(Date.UTC(anio, mes - 1, dia));
    if (
      check.getUTCFullYear() !== anio ||
      check.getUTCMonth() + 1 !== mes ||
      check.getUTCDate() !== dia
    ) {
      throw new RangeError(`Fecha calendario inexistente: ${iso}`);
    }
    return { anio, mes, dia };
  }

  public static formatearFechaIso(fecha: FechaCalendarioSimple): string {
    return `${String(fecha.anio).padStart(4, "0")}-${String(fecha.mes).padStart(2, "0")}-${String(fecha.dia).padStart(2, "0")}`;
  }

  /**
   * Diferencia exacta en días calendario (sin DST usando Date.UTC).
   */
  public static diasCalendarioEntre(desdeIso: string, hastaIso: string): number {
    const d1 = this.parsearFechaIso(desdeIso);
    const d2 = this.parsearFechaIso(hastaIso);
    const utc1 = Date.UTC(d1.anio, d1.mes - 1, d1.dia);
    const utc2 = Date.UTC(d2.anio, d2.mes - 1, d2.dia);
    return Math.round((utc2 - utc1) / MS_POR_DIA);
  }

  /**
   * Suma días calendario exactos a una fecha "YYYY-MM-DD" (sin DST usando Date.UTC).
   */
  public static sumarDiasCalendario(desdeIso: string, dias: number): string {
    const d = this.parsearFechaIso(desdeIso);
    const target = new Date(Date.UTC(d.anio, d.mes - 1, d.dia) + dias * MS_POR_DIA);
    return this.formatearFechaIso({
      anio: target.getUTCFullYear(),
      mes: target.getUTCMonth() + 1,
      dia: target.getUTCDate()
    });
  }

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

  /**
   * Resuelve el día objetivo actual y el año de ciclo unificado según el modo del usuario:
   * - "calendar": sigue la fecha real del calendario (ej. 5 Mar -> Día 64).
   * - "from_day_1": arranca en el Día 1 desde `readingPlanStartDate`, manteniendo `cicloAnio = año(startDate)`
   *   para no perder progreso al cruzar de año.
   */
  public static resolverDiaObjetivoHoy(params: {
    fechaHoyIso: string;
    readingPlanMode?: ReadingPlanMode | null;
    readingPlanStartDate?: string | null;
  }): ContextoDiaObjetivoPlan {
    const hoy = this.parsearFechaIso(params.fechaHoyIso);
    const modo: ReadingPlanMode =
      params.readingPlanMode === "from_day_1" ? "from_day_1" : "calendar";

    if (modo === "calendar") {
      const { diaDelAnio, esBisiesto29Feb } = this.obtenerDiaDelAnio(
        hoy.mes,
        hoy.dia
      );
      return {
        readingPlanMode: "calendar",
        readingPlanStartDate: null,
        cicloAnio: hoy.anio,
        diaObjetivoHoy: diaDelAnio,
        diasTranscurridos: diaDelAnio,
        estadoCiclo: "EN_CURSO",
        esBisiesto29Feb
      };
    }

    const startDate = params.readingPlanStartDate?.trim() || params.fechaHoyIso;
    const startParsed = this.parsearFechaIso(startDate);
    const startIso = this.formatearFechaIso(startParsed);
    const diff = this.diasCalendarioEntre(startIso, params.fechaHoyIso);

    if (diff < 0) {
      return {
        readingPlanMode: "from_day_1",
        readingPlanStartDate: startIso,
        cicloAnio: startParsed.anio,
        diaObjetivoHoy: 1,
        diasTranscurridos: 0,
        estadoCiclo: "PROGRAMADO",
        esBisiesto29Feb: false
      };
    }

    if (diff >= TOTAL_DIAS_PLAN_LECTURA) {
      return {
        readingPlanMode: "from_day_1",
        readingPlanStartDate: startIso,
        cicloAnio: startParsed.anio,
        diaObjetivoHoy: TOTAL_DIAS_PLAN_LECTURA,
        diasTranscurridos: TOTAL_DIAS_PLAN_LECTURA,
        estadoCiclo: "COMPLETADO_PLAZO",
        esBisiesto29Feb: false
      };
    }

    const diaObjetivoHoy = diff + 1;
    return {
      readingPlanMode: "from_day_1",
      readingPlanStartDate: startIso,
      cicloAnio: startParsed.anio,
      diaObjetivoHoy,
      diasTranscurridos: diaObjetivoHoy,
      estadoCiclo: "EN_CURSO",
      esBisiesto29Feb: false
    };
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
    diaObjetivoHoy?: number;
    estadoCiclo?: EstadoCicloPlanLectura;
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

    // Modo explícito desacoplado (calendar o from_day_1)
    if (params.estadoCiclo !== undefined || params.diaObjetivoHoy !== undefined) {
      const estadoCiclo = params.estadoCiclo ?? "EN_CURSO";
      const diaObjetivo = Math.max(
        1,
        Math.min(
          TOTAL_DIAS_PLAN_LECTURA,
          params.diaObjetivoHoy ??
            this.obtenerDiaDelAnio(fechaHoyCordoba.mes, fechaHoyCordoba.dia)
              .diaDelAnio
        )
      );

      let rachaActual = 0;
      const diasAtrasados: number[] = [];

      if (estadoCiclo === "PROGRAMADO") {
        return {
          completados,
          parciales,
          pasajesCompletadosTotal,
          total: TOTAL_DIAS_PLAN_LECTURA,
          porcentaje,
          rachaActual: 0,
          diasAtrasados: []
        };
      }

      if (estadoCiclo === "COMPLETADO_PLAZO") {
        let cursor = TOTAL_DIAS_PLAN_LECTURA;
        while (cursor >= 1 && esCompleto(cursor)) {
          rachaActual += 1;
          cursor -= 1;
        }
        for (let d = 1; d <= TOTAL_DIAS_PLAN_LECTURA; d++) {
          if (!esCompleto(d)) diasAtrasados.push(d);
        }
      } else {
        let cursor = esCompleto(diaObjetivo) ? diaObjetivo : diaObjetivo - 1;
        while (cursor >= 1 && esCompleto(cursor)) {
          rachaActual += 1;
          cursor -= 1;
        }
        for (let d = 1; d < diaObjetivo; d++) {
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

    // Compatibilidad retroactiva para llamadas sin estadoCiclo/diaObjetivoHoy
    const diaHoy = this.obtenerDiaDelAnio(
      fechaHoyCordoba.mes,
      fechaHoyCordoba.dia
    ).diaDelAnio;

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
