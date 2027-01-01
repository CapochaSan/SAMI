import { z } from "zod";

export const EstadoDiaLecturaSchema = z.enum([
  "PENDIENTE",
  "PARCIAL",
  "COMPLETO"
]);
export type EstadoDiaLecturaDto = z.infer<typeof EstadoDiaLecturaSchema>;

export const ReadingPlanModeSchema = z.enum(["calendar", "from_day_1"]);
export type ReadingPlanModeDto = z.infer<typeof ReadingPlanModeSchema>;

export const EstadoCicloPlanLecturaSchema = z.enum([
  "PROGRAMADO",
  "EN_CURSO",
  "COMPLETADO_PLAZO"
]);
export type EstadoCicloPlanLecturaDto = z.infer<
  typeof EstadoCicloPlanLecturaSchema
>;

function esFechaCalendarioValida(iso: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return false;
  const anio = Number(m[1]);
  const mes = Number(m[2]);
  const dia = Number(m[3]);
  const dt = new Date(Date.UTC(anio, mes - 1, dia));
  return (
    dt.getUTCFullYear() === anio &&
    dt.getUTCMonth() + 1 === mes &&
    dt.getUTCDate() === dia
  );
}

export const ActualizarProgresoLecturaSchema = z.object({
  anio: z.number().int().min(2025).max(2100),
  diaDelAnio: z.number().int().min(1).max(365),
  ntLeido: z.boolean(),
  atLeido: z.boolean(),
  complementarioLeido: z.boolean()
});
export type ActualizarProgresoLecturaDto = z.infer<
  typeof ActualizarProgresoLecturaSchema
>;

export const ActualizarPreferenciaLecturaSchema = z
  .object({
    recordatorioActivo: z.boolean(),
    horaRecordatorio: z
      .string()
      .trim()
      .regex(
        /^([01]\d|2[0-3]):00$/,
        "La hora del recordatorio debe tener formato HH:00 (ej. 08:00)."
      ),
    readingPlanMode: ReadingPlanModeSchema.optional().default("calendar"),
    readingPlanStartDate: z
      .string()
      .trim()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "Usá formato AAAA-MM-DD.")
      .nullable()
      .optional()
  })
  .superRefine((data, ctx) => {
    if (data.readingPlanStartDate && !esFechaCalendarioValida(data.readingPlanStartDate)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["readingPlanStartDate"],
        message: "La fecha de inicio seleccionada no es una fecha calendario válida."
      });
    }
    if (data.readingPlanMode === "from_day_1" && !data.readingPlanStartDate) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["readingPlanStartDate"],
        message: "Elegí una fecha de inicio para comenzar desde el Día 1."
      });
    }
  });
export type ActualizarPreferenciaLecturaDto = z.infer<
  typeof ActualizarPreferenciaLecturaSchema
>;

export interface ProgresoDiaLecturaDto {
  ntLeido: boolean;
  atLeido: boolean;
  complementarioLeido: boolean;
  estado: EstadoDiaLecturaDto;
}

export interface LecturaDiaItemDto {
  diaDelAnio: number;
  mes: number;
  dia: number;
  pasajeNt: string;
  pasajeAt: string;
  pasajeComplementario: string;
  progreso: ProgresoDiaLecturaDto;
  esHoy: boolean;
  fechaAsignadaIso?: string | null;
}

export interface PlanLecturaEstadisticasDto {
  completados: number;
  parciales: number;
  pasajesCompletadosTotal: number;
  total: number;
  porcentaje: number;
  rachaActual: number;
  diasAtrasadosCount: number;
  primerosAtrasados: Array<{
    diaDelAnio: number;
    mes: number;
    dia: number;
    pasajeNt: string;
    pasajeAt: string;
    pasajeComplementario: string;
    progreso: ProgresoDiaLecturaDto;
    fechaAsignadaIso?: string | null;
  }>;
}

export interface PlanLecturaPreferenciaDto {
  recordatorioActivo: boolean;
  horaRecordatorio: string;
  readingPlanMode: ReadingPlanModeDto;
  readingPlanStartDate: string | null;
}

export interface PlanLecturaResumenResponseDto {
  anio: number;
  hoy: {
    fechaIso: string;
    diaDelAnio: number;
    esBisiesto29Feb: boolean;
    estadoCiclo: EstadoCicloPlanLecturaDto;
    diasTranscurridos: number;
    fechaAsignadaIso?: string | null;
    lectura: {
      diaDelAnio: number;
      mes: number;
      dia: number;
      pasajeNt: string;
      pasajeAt: string;
      pasajeComplementario: string;
    };
    progreso: ProgresoDiaLecturaDto;
  };
  estadisticas: PlanLecturaEstadisticasDto;
  preferencia: PlanLecturaPreferenciaDto;
  progresoPorDia: Record<
    number,
    {
      ntLeido: boolean;
      atLeido: boolean;
      complementarioLeido: boolean;
    }
  >;
}

export interface PlanLecturaMesResponseDto {
  anio: number;
  mes: number;
  dias: LecturaDiaItemDto[];
}

export interface ActualizarProgresoLecturaResponseDto {
  anio: number;
  diaDelAnio: number;
  progreso: ProgresoDiaLecturaDto;
  estadisticas: Omit<PlanLecturaEstadisticasDto, "primerosAtrasados">;
}
