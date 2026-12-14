import { z } from "zod";
import { EstadoPersonaSchema } from "./persona.schemas";

export const CumpleaneroDelMesSchema = z.object({
  personaId: z.string(),
  nombreCompleto: z.string(),
  telefono: z.string(),
  diaDelMes: z.number().int().min(1).max(31),
  fechaNacimiento: z.string(),
  edadQueCumple: z.number().int().nonnegative(),
  esHoy: z.boolean(),
  estado: EstadoPersonaSchema
});

export type CumpleaneroDelMesDto = z.infer<typeof CumpleaneroDelMesSchema>;

export const ResumenEmbudoSchema = z.object({
  VISITANTE_NUEVO: z.number().int().nonnegative(),
  ASISTENTE_RECURRENTE: z.number().int().nonnegative(),
  EN_DISCIPULADO: z.number().int().nonnegative(),
  MIEMBRO_BAUTIZADO: z.number().int().nonnegative(),
  INACTIVO: z.number().int().nonnegative(),
  TRASLADADO: z.number().int().nonnegative(),
  FALLECIDO: z.number().int().nonnegative(),
  totalActivos: z.number().int().nonnegative()
});

export type ResumenEmbudoDto = z.infer<typeof ResumenEmbudoSchema>;

export const DashboardResumenOutputSchema = z.object({
  mesActualNumero: z.number().int().min(1).max(12),
  mesActualNombre: z.string(),
  embudo: ResumenEmbudoSchema,
  totalSeguimientosPendientes: z.number().int().nonnegative(),
  cumpleanosDelMes: z.array(CumpleaneroDelMesSchema)
});

export type DashboardResumenOutput = z.infer<
  typeof DashboardResumenOutputSchema
>;

export const ProcesarRecordatoriosCumpleanosOutputSchema = z.object({
  fechaProcesada: z.string(),
  totalCumpleaneros: z.number().int().nonnegative(),
  notificacionesEnviadas: z.number().int().nonnegative(),
  cumpleaneros: z.array(
    z.object({
      personaId: z.string(),
      nombreCompleto: z.string(),
      telefono: z.string(),
      edadQueCumple: z.number().int().nonnegative()
    })
  ),
  mensaje: z.string()
});

export type ProcesarRecordatoriosCumpleanosOutput = z.infer<
  typeof ProcesarRecordatoriosCumpleanosOutputSchema
>;
