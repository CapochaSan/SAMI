import { z } from "zod";
import { EstadoPersonaSchema } from "./persona.schemas";

export const ReportesCongregacionalesQuerySchema = z
  .object({
    desde: z.coerce
      .date({
        invalid_type_error: "La fecha de inicio del período no es válida."
      })
      .optional(),
    hasta: z.coerce
      .date({
        invalid_type_error: "La fecha de fin del período no es válida."
      })
      .optional(),
    ministerioId: z.string().trim().min(1).optional()
  })
  .refine(
    (data) => !data.desde || !data.hasta || data.desde <= data.hasta,
    {
      message: "La fecha 'desde' no puede ser posterior a la fecha 'hasta'.",
      path: ["desde"]
    }
  );

export type ReportesCongregacionalesQueryInput = z.infer<
  typeof ReportesCongregacionalesQuerySchema
>;

export const TipoReporteExportableSchema = z.enum(
  ["directorio", "ministerios", "seguimiento", "cumpleanos"],
  {
    errorMap: () => ({
      message:
        "El tipo de reporte debe ser directorio, ministerios, seguimiento o cumpleanos."
    })
  }
);

export type TipoReporteExportableDto = z.infer<
  typeof TipoReporteExportableSchema
>;

export const FormatoReporteExportableSchema = z.enum(["csv", "pdf"], {
  errorMap: () => ({
    message: "El formato de exportación debe ser csv o pdf."
  })
});

export type FormatoReporteExportableDto = z.infer<
  typeof FormatoReporteExportableSchema
>;

export const ExportarReporteQuerySchema = z.object({
  tipo: TipoReporteExportableSchema,
  formato: FormatoReporteExportableSchema,
  desde: z.coerce.date().optional(),
  hasta: z.coerce.date().optional()
});

export type ExportarReporteQueryInput = z.infer<
  typeof ExportarReporteQuerySchema
>;

export const ReporteEmbudoItemSchema = z.object({
  estado: EstadoPersonaSchema,
  etiqueta: z.string(),
  cantidad: z.number().int().nonnegative(),
  porcentaje: z.number().min(0).max(100)
});

export type ReporteEmbudoItemDto = z.infer<typeof ReporteEmbudoItemSchema>;

export const ReporteEvolucionMensualItemSchema = z.object({
  mesKey: z.string(),
  mesEtiqueta: z.string(),
  visitantesNuevos: z.number().int().nonnegative(),
  bautismosIncorporaciones: z.number().int().nonnegative(),
  pasesInactivo: z.number().int().nonnegative()
});

export type ReporteEvolucionMensualItemDto = z.infer<
  typeof ReporteEvolucionMensualItemSchema
>;

export const ReporteDistribucionEtariaItemSchema = z.object({
  categoria: z.string(),
  etiqueta: z.string(),
  cantidad: z.number().int().nonnegative(),
  porcentaje: z.number().min(0).max(100)
});

export type ReporteDistribucionEtariaItemDto = z.infer<
  typeof ReporteDistribucionEtariaItemSchema
>;

export const ReporteCapacidadMinisterioItemSchema = z.object({
  ministerioId: z.string(),
  nombre: z.string(),
  esSensible: z.boolean(),
  titulares: z.number().int().nonnegative(),
  servidores: z.number().int().nonnegative(),
  asistentes: z.number().int().nonnegative(),
  equipoServidor: z.number().int().nonnegative(),
  ratioAsistentesPorLider: z.number().nullable(),
  total: z.number().int().nonnegative()
});

export type ReporteCapacidadMinisterioItemDto = z.infer<
  typeof ReporteCapacidadMinisterioItemSchema
>;

export const ReportesCongregacionalesResponseSchema = z.object({
  alcance: z.enum(["CONGREGACION_COMPLETA", "MINISTERIOS_ASIGNADOS"]),
  generadoEn: z.string(),
  periodo: z.object({
    desde: z.string().nullable(),
    hasta: z.string().nullable()
  }),
  kpis: z.object({
    membresiaActivaTotal: z.number().int().nonnegative(),
    porcentajeMembresiaSobreActivos: z.number().min(0).max(100),
    visitantesNuevosPeriodo: z.number().int().nonnegative(),
    variacionVisitantesPct: z.number(),
    tasaRetencionRecurrentePct: z.number().min(0).max(100),
    personasUnicasEnMinisterios: z.number().int().nonnegative(),
    porcentajeSirviendoPct: z.number().min(0).max(100),
    totalActivos: z.number().int().nonnegative()
  }),
  embudo: z.array(ReporteEmbudoItemSchema),
  evolucionMensual: z.array(ReporteEvolucionMensualItemSchema),
  distribucionEtaria: z.array(ReporteDistribucionEtariaItemSchema),
  capacidadMinisterios: z.array(ReporteCapacidadMinisterioItemSchema)
});

export type ReportesCongregacionalesResponseDto = z.infer<
  typeof ReportesCongregacionalesResponseSchema
>;
