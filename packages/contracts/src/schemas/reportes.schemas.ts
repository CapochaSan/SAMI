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

// --- Reportes Avanzados de Células (Asistencia, % por Célula, % por Miembro y Temas) ---

export interface ReporteCelulaResumenItemDto {
  celulaId: string;
  nombre: string;
  colorAcento: string;
  ministerioId: string | null;
  ministerioNombre: string | null;
  totalIntegrantes: number;
  totalEncuentros: number;
  promedioPresentes: number;
  porcentajeAsistencia: number;
  ultimoEncuentroFecha: string | null;
}

export interface ReporteCelulaMiembroAsistenciaDto {
  personaId: string;
  nombreCompleto: string;
  celulaId: string;
  celulaNombre: string;
  rolEnCelula: "ENCARGADO" | "ASISTENTE";
  encuentrosTotales: number;
  encuentrosPresente: number;
  porcentajeAsistencia: number;
  ultimaAsistencia: string | null;
}

export interface ReporteCelulaTemaItemDto {
  encuentroId: string;
  fecha: string;
  celulaId: string;
  celulaNombre: string;
  celulaColor: string;
  tema: string;
  lugar: string;
  totalPresentes: number;
  totalIntegrantes: number;
  porcentajeAsistencia: number;
}

export interface ReporteCelulaEvolucionItemDto {
  fecha: string;
  etiqueta: string;
  totalEncuentros: number;
  totalPresentes: number;
  porcentajePromedio: number;
}

export interface ReporteCelulasResponseDto {
  generadoEn: string;
  periodo: { desde: string | null; hasta: string | null };
  kpis: {
    totalCelulasAnalizadas: number;
    totalEncuentros: number;
    porcentajeAsistenciaPromedio: number;
    promedioPresentesPorEncuentro: number;
    miembrosConBajaAsistencia: number;
  };
  asistenciaPorCelula: ReporteCelulaResumenItemDto[];
  asistenciaPorMiembro: ReporteCelulaMiembroAsistenciaDto[];
  evolucionAsistencia: ReporteCelulaEvolucionItemDto[];
  temasHablados: ReporteCelulaTemaItemDto[];
}

// --- Reporte de Tareas por Ministerio ---

export interface ReporteTareasPorTipoItemDto {
  tipoTareaId: string;
  nombre: string;
  color: string;
  icono: string;
  totalAsignaciones: number;
  completadas: number;
  pendientes: number;
  porcentajeDelTotal: number;
}

export interface ReporteTareasPorPersonaItemDto {
  personaId: string;
  nombreCompleto: string;
  totalAsignaciones: number;
  completadas: number;
  tiposPrincipales: string[];
}

export interface ReporteTareasMinisterioResponseDto {
  generadoEn: string;
  ministerioId: string | null;
  ministerioNombre: string;
  kpis: {
    totalAsignaciones: number;
    completadas: number;
    confirmadas: number;
    pendientes: number;
    tasaCumplimientoPct: number;
    personasParticipantes: number;
  };
  porTipoTarea: ReporteTareasPorTipoItemDto[];
  porPersona: ReporteTareasPorPersonaItemDto[];
  proximasAsignaciones: Array<{
    id: string;
    fecha: string;
    horaInicio: string | null;
    ministerioNombre: string;
    tipoTareaNombre: string;
    tipoTareaColor: string;
    personaNombre: string;
    tituloEvento: string;
    estado: string;
  }>;
}

// --- Exportación genérica de tablas/listas filtradas a PDF (con gráficos opcionales) o Excel-CSV ---

export const GraficoBarrasPdfSchema = z.object({
  titulo: z.string().trim().min(1).max(160),
  subtitulo: z.string().trim().max(240).optional(),
  unidad: z.string().trim().max(20).optional().default(""),
  maxValor: z.number().positive().optional(),
  barras: z
    .array(
      z.object({
        etiqueta: z.string().trim().min(1).max(120),
        valor: z.number().nonnegative(),
        etiquetaValor: z.string().trim().max(40).optional(),
        color: z.string().trim().max(16).optional()
      })
    )
    .max(30)
});

export type GraficoBarrasPdfDto = z.input<typeof GraficoBarrasPdfSchema>;

export const KpiCardPdfSchema = z.object({
  etiqueta: z.string().trim().min(1).max(80),
  valor: z.string().trim().min(1).max(40),
  detalle: z.string().trim().max(100).optional(),
  color: z.string().trim().max(16).optional()
});

export type KpiCardPdfDto = z.infer<typeof KpiCardPdfSchema>;

export const ExportarTablaPersonalizadaSchema = z.object({
  formato: FormatoReporteExportableSchema,
  titulo: z.string().trim().min(2).max(160),
  subtitulo: z.string().trim().max(260).optional().default(""),
  nombreArchivoBase: z
    .string()
    .trim()
    .min(2)
    .max(80)
    .regex(/^[a-zA-Z0-9_-]+$/, "Nombre de archivo inválido."),
  resumen: z.array(z.string().trim().max(220)).max(12).optional().default([]),
  kpiCards: z.array(KpiCardPdfSchema).max(6).optional(),
  graficos: z.array(GraficoBarrasPdfSchema).max(4).optional(),
  columnas: z.array(z.string().trim().min(1).max(80)).min(1).max(15),
  proporcionesColumnas: z.array(z.number().positive()).max(15).optional(),
  filas: z.array(z.array(z.string().max(400)).max(15)).max(2000)
});

export type ExportarTablaPersonalizadaDto = z.input<
  typeof ExportarTablaPersonalizadaSchema
>;
