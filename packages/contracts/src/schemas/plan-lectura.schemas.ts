import { z } from "zod";

export const EstadoDiaLecturaSchema = z.enum([
  "PENDIENTE",
  "PARCIAL",
  "COMPLETO"
]);
export type EstadoDiaLecturaDto = z.infer<typeof EstadoDiaLecturaSchema>;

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

export const ActualizarPreferenciaLecturaSchema = z.object({
  recordatorioActivo: z.boolean(),
  horaRecordatorio: z
    .string()
    .trim()
    .regex(
      /^([01]\d|2[0-3]):00$/,
      "La hora del recordatorio debe tener formato HH:00 (ej. 08:00)."
    )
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
  }>;
}

export interface PlanLecturaPreferenciaDto {
  recordatorioActivo: boolean;
  horaRecordatorio: string;
}

export interface PlanLecturaResumenResponseDto {
  anio: number;
  hoy: {
    fechaIso: string;
    diaDelAnio: number;
    esBisiesto29Feb: boolean;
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
