import { z } from "zod";

export const FrecuenciaCronogramaSchema = z.enum([
  "SEMANAL",
  "MENSUAL_ORDINAL"
]);
export type FrecuenciaCronogramaDto = z.infer<
  typeof FrecuenciaCronogramaSchema
>;

export const TipoEventoAgendaSchema = z.enum([
  "REUNION_EQUIPO",
  "ACTIVIDAD_ESPECIAL",
  "REPROGRAMACION",
  "SUSPENSION",
  "SUSPENSION_GLOBAL"
]);
export type TipoEventoAgendaDto = z.infer<typeof TipoEventoAgendaSchema>;

export const EstadoEventoAgendaSchema = z.enum([
  "PROGRAMADA",
  "REPROGRAMADA",
  "CANCELADA",
  "REALIZADA"
]);
export type EstadoEventoAgendaDto = z.infer<typeof EstadoEventoAgendaSchema>;

export const VisibilidadAgendaSchema = z.enum([
  "PUBLICO_CONGREGACION",
  "SOLO_MINISTERIO"
]);
export type VisibilidadAgendaDto = z.infer<typeof VisibilidadAgendaSchema>;

const HORA_HH_MM_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;

export const CrearCronogramaSchema = z
  .object({
    ministerioId: z.string().trim().min(1).nullable().optional(),
    titulo: z
      .string({ required_error: "Ingresá un nombre para la actividad." })
      .trim()
      .min(2, "El título debe tener al menos 2 caracteres.")
      .max(140, "El título no puede superar los 140 caracteres."),
    descripcion: z
      .string()
      .trim()
      .max(500, "La descripción no puede superar los 500 caracteres.")
      .optional()
      .default(""),
    frecuencia: FrecuenciaCronogramaSchema.default("SEMANAL"),
    diaSemana: z
      .number({ required_error: "Seleccioná el día de la semana." })
      .int()
      .min(0, "El día de la semana debe estar entre Domingo (0) y Sábado (6).")
      .max(6, "El día de la semana debe estar entre Domingo (0) y Sábado (6)."),
    semanaDelMes: z
      .number()
      .int()
      .min(1, "La semana del mes debe estar entre 1 y 5 (última).")
      .max(5, "La semana del mes debe estar entre 1 y 5 (última).")
      .nullable()
      .optional(),
    semanasExcluidas: z
      .array(z.number().int().min(1).max(5))
      .max(4)
      .optional()
      .default([]),
    horaInicio: z
      .string({ required_error: "Ingresá el horario (HH:mm)." })
      .trim()
      .regex(HORA_HH_MM_REGEX, "Usá formato de hora 24h válido (ej. 20:30)."),
    horaFin: z
      .string()
      .trim()
      .regex(HORA_HH_MM_REGEX, "Usá formato de hora 24h válido (ej. 22:00).")
      .nullable()
      .optional(),
    duracionMinutos: z
      .number()
      .int()
      .min(15, "La duración mínima es de 15 minutos.")
      .max(720, "La duración máxima es de 12 horas.")
      .optional()
      .default(90),
    lugar: z
      .string()
      .trim()
      .max(140, "El lugar no puede superar los 140 caracteres.")
      .optional()
      .default(""),
    espacioComunId: z.string().trim().min(1).nullable().optional(),
    lugarLibre: z
      .string()
      .trim()
      .max(140, "El lugar libre no puede superar los 140 caracteres.")
      .optional()
      .default(""),
    visibilidad: VisibilidadAgendaSchema.optional().default("PUBLICO_CONGREGACION")
  })
  .superRefine((data, ctx) => {
    if (
      data.frecuencia === "MENSUAL_ORDINAL" &&
      (data.semanaDelMes === null || data.semanaDelMes === undefined)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["semanaDelMes"],
        message:
          "Para actividades mensuales indicá qué semana del mes (ej. 1er, 2do, 3er, 4to o último)."
      });
    }
    if (data.horaFin && data.horaFin <= data.horaInicio) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["horaFin"],
        message:
          "La hora de finalización debe ser posterior a la hora de inicio."
      });
    }
  });

export type CrearCronogramaDto = z.infer<typeof CrearCronogramaSchema>;

export const ActualizarCronogramaSchema = z
  .object({
    titulo: z.string().trim().min(2).max(140).optional(),
    descripcion: z.string().trim().max(500).optional(),
    frecuencia: FrecuenciaCronogramaSchema.optional(),
    diaSemana: z.number().int().min(0).max(6).optional(),
    semanaDelMes: z.number().int().min(1).max(5).nullable().optional(),
    semanasExcluidas: z.array(z.number().int().min(1).max(5)).max(4).optional(),
    horaInicio: z
      .string()
      .trim()
      .regex(HORA_HH_MM_REGEX, "Usá formato de hora 24h válido (ej. 20:30).")
      .optional(),
    horaFin: z
      .string()
      .trim()
      .regex(HORA_HH_MM_REGEX, "Usá formato de hora 24h válido (ej. 22:00).")
      .nullable()
      .optional(),
    duracionMinutos: z.number().int().min(15).max(720).optional(),
    lugar: z.string().trim().max(140).optional(),
    espacioComunId: z.string().trim().min(1).nullable().optional(),
    lugarLibre: z.string().trim().max(140).optional(),
    visibilidad: VisibilidadAgendaSchema.optional(),
    activo: z.boolean().optional()
  })
  .superRefine((data, ctx) => {
    if (data.horaInicio && data.horaFin && data.horaFin <= data.horaInicio) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["horaFin"],
        message:
          "La hora de finalización debe ser posterior a la hora de inicio."
      });
    }
  });

export type ActualizarCronogramaDto = z.infer<
  typeof ActualizarCronogramaSchema
>;

export const SuscribirMinisterioCronogramaSchema = z.object({
  ministerioId: z
    .string({ required_error: "Seleccioná el ministerio a suscribir." })
    .trim()
    .min(1, "Seleccioná el ministerio a suscribir."),
  rolServicio: z
    .string()
    .trim()
    .max(140, "El rol de servicio no puede superar los 140 caracteres.")
    .optional()
    .default("")
});

export type SuscribirMinisterioCronogramaDto = z.infer<
  typeof SuscribirMinisterioCronogramaSchema
>;

export const CrearReunionAgendaSchema = z
  .object({
    ministerioId: z.string().trim().min(1).nullable().optional(),
    cronogramaOrigenId: z.string().trim().min(1).nullable().optional(),
    fechaOcurrenciaOriginal: z
      .string()
      .trim()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "Usá formato de fecha AAAA-MM-DD.")
      .nullable()
      .optional(),
    tipo: TipoEventoAgendaSchema.default("REUNION_EQUIPO"),
    titulo: z
      .string({ required_error: "Ingresá un título para la reunión o evento." })
      .trim()
      .min(2, "El título debe tener al menos 2 caracteres.")
      .max(160, "El título no puede superar los 160 caracteres."),
    descripcion: z
      .string()
      .trim()
      .max(1000, "La descripción no puede superar los 1000 caracteres.")
      .optional()
      .default(""),
    fechaInicio: z
      .string({ required_error: "Indicá la fecha y horario de inicio." })
      .trim()
      .min(10, "Indicá una fecha y horario válidos."),
    fechaFin: z.string().trim().nullable().optional(),
    fechaHoraFin: z.string().trim().nullable().optional(),
    lugar: z
      .string()
      .trim()
      .max(140, "El lugar no puede superar los 140 caracteres.")
      .optional()
      .default(""),
    espacioComunId: z.string().trim().min(1).nullable().optional(),
    lugarLibre: z
      .string()
      .trim()
      .max(140, "El lugar libre no puede superar los 140 caracteres.")
      .optional()
      .default(""),
    motivoCambio: z
      .string()
      .trim()
      .max(500, "El motivo no puede superar los 500 caracteres.")
      .nullable()
      .optional(),
    visibilidad: VisibilidadAgendaSchema.optional().default("PUBLICO_CONGREGACION")
  })
  .superRefine((data, ctx) => {
    const finRaw = data.fechaFin ?? data.fechaHoraFin;
    if (!finRaw) return;
    const ini = new Date(
      /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/.test(data.fechaInicio)
        ? `${data.fechaInicio}-03:00`
        : data.fechaInicio
    );
    const fin = new Date(
      /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/.test(finRaw)
        ? `${finRaw}-03:00`
        : finRaw
    );
    if (!Number.isNaN(ini.getTime()) && !Number.isNaN(fin.getTime()) && fin <= ini) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["fechaFin"],
        message: "La hora de finalización debe ser posterior a la hora de inicio."
      });
    }
  });

export type CrearReunionAgendaDto = z.infer<typeof CrearReunionAgendaSchema>;

export const ActualizarReunionAgendaSchema = z
  .object({
    titulo: z.string().trim().min(2).max(160).optional(),
    descripcion: z.string().trim().max(1000).optional(),
    fechaInicio: z.string().trim().min(10).optional(),
    fechaFin: z.string().trim().nullable().optional(),
    fechaHoraFin: z.string().trim().nullable().optional(),
    lugar: z.string().trim().max(140).optional(),
    espacioComunId: z.string().trim().min(1).nullable().optional(),
    lugarLibre: z.string().trim().max(140).optional(),
    estado: EstadoEventoAgendaSchema.optional(),
    motivoCambio: z.string().trim().max(500).nullable().optional(),
    visibilidad: VisibilidadAgendaSchema.optional()
  })
  .superRefine((data, ctx) => {
    const finRaw = data.fechaFin ?? data.fechaHoraFin;
    if (!data.fechaInicio || !finRaw) return;
    const ini = new Date(
      /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/.test(data.fechaInicio)
        ? `${data.fechaInicio}-03:00`
        : data.fechaInicio
    );
    const fin = new Date(
      /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/.test(finRaw)
        ? `${finRaw}-03:00`
        : finRaw
    );
    if (!Number.isNaN(ini.getTime()) && !Number.isNaN(fin.getTime()) && fin <= ini) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["fechaFin"],
        message: "La hora de finalización debe ser posterior a la hora de inicio."
      });
    }
  });

export type ActualizarReunionAgendaDto = z.infer<
  typeof ActualizarReunionAgendaSchema
>;

export const CrearNotaReunionSchema = z.object({
  titulo: z
    .string()
    .trim()
    .max(160, "El título de la nota no puede superar los 160 caracteres.")
    .optional()
    .default(""),
  contenido: z
    .string({ required_error: "Escribí el contenido de la nota." })
    .trim()
    .min(2, "La nota debe tener al menos 2 caracteres.")
    .max(4000, "La nota no puede superar los 4000 caracteres.")
});

export type CrearNotaReunionDto = z.infer<typeof CrearNotaReunionSchema>;

export const ActualizarNotaReunionSchema = z.object({
  titulo: z.string().trim().max(160).optional(),
  contenido: z
    .string({ required_error: "Escribí el contenido de la nota." })
    .trim()
    .min(2, "La nota debe tener al menos 2 caracteres.")
    .max(4000, "La nota no puede superar los 4000 caracteres.")
});

export type ActualizarNotaReunionDto = z.infer<
  typeof ActualizarNotaReunionSchema
>;

export interface NotaReunionDto {
  id: string;
  reunionId: string;
  autorUsuarioId: string;
  autorEmail: string;
  titulo: string;
  contenido: string;
  creadoEn: string;
  actualizadoEn: string;
}

export interface SuscripcionCronogramaDto {
  id: string;
  cronogramaId: string;
  ministerioId: string;
  ministerioNombre: string;
  ministerioColor: string;
  rolServicio: string;
}

export interface CronogramaActividadDto {
  id: string;
  ministerioId: string | null;
  ministerioNombre: string | null;
  ministerioColor: string;
  titulo: string;
  descripcion: string;
  frecuencia: FrecuenciaCronogramaDto;
  diaSemana: number;
  semanaDelMes: number | null;
  semanasExcluidas?: number[];
  horaInicio: string;
  horaFin?: string | null;
  duracionMinutos: number;
  lugar: string;
  espacioComunId?: string | null;
  espacioComunNombre?: string | null;
  lugarLibre?: string;
  visibilidad?: VisibilidadAgendaDto;
  activo: boolean;
  suscripciones: SuscripcionCronogramaDto[];
}

export interface ReunionAgendaDto {
  id: string;
  ministerioId: string | null;
  ministerioNombre: string | null;
  ministerioColor: string;
  cronogramaOrigenId: string | null;
  fechaOcurrenciaOriginal: string | null;
  tipo: TipoEventoAgendaDto;
  estado: EstadoEventoAgendaDto;
  titulo: string;
  descripcion: string;
  fechaInicio: string;
  fechaFin: string | null;
  fechaHoraFin?: string | null;
  estadoEfectivo?: "PROGRAMADA" | "REPROGRAMADA" | "CANCELADA" | "FINALIZADA";
  autoFinalizada?: boolean;
  enCurso?: boolean;
  lugar: string;
  espacioComunId?: string | null;
  espacioComunNombre?: string | null;
  lugarLibre?: string;
  motivoCambio: string | null;
  visibilidad?: VisibilidadAgendaDto;
  saacEventId?: string | null;
  notas: NotaReunionDto[];
}

export interface OcurrenciaCalendarioDto {
  clave: string;
  origen: "CRONOGRAMA" | "SUSCRIPCION_GENERAL" | "EVENTO";
  fecha: string; // YYYY-MM-DD
  horaInicio: string; // HH:mm
  fechaFin?: string | null;
  horaFin?: string | null;
  saacEventId?: string | null;
  esMultidia?: boolean;
  diaIndice?: number;
  totalDias?: number;
  titulo: string;
  descripcion: string;
  lugar: string;
  tipo:
    | "ACTIVIDAD_REGULAR"
    | "REUNION_GENERAL"
    | "SERVICIO_SUSCRIPTO"
    | TipoEventoAgendaDto;
  estado: EstadoEventoAgendaDto | "SUSPENDIDA";
  estadoEfectivo?: "PROGRAMADA" | "REPROGRAMADA" | "CANCELADA" | "FINALIZADA";
  autoFinalizada?: boolean;
  enCurso?: boolean;
  fechaHoraFin?: string | null;
  suspendido: boolean;
  motivoEstado: string | null;
  ministerioId: string | null;
  ministerioNombre: string | null;
  colorAcento: string;
  espacioComunId?: string | null;
  espacioComunNombre?: string | null;
  lugarLibre?: string;
  visibilidad?: VisibilidadAgendaDto;
  cronogramaId: string | null;
  reunionId: string | null;
  rolServicio: string | null;
  cantidadNotas: number;
  ministeriosSuscriptos: Array<{
    ministerioId: string;
    nombre: string;
    color: string;
    rolServicio: string;
  }>;
}

export const CrearEspacioComunSchema = z.object({
  nombre: z
    .string({ required_error: "Ingresá el nombre del espacio." })
    .trim()
    .min(2, "El nombre debe tener al menos 2 caracteres.")
    .max(120),
  capacidad: z.number().int().positive().max(10000).nullable().optional()
});
export type CrearEspacioComunDto = z.infer<typeof CrearEspacioComunSchema>;

export const ActualizarEspacioComunSchema = z.object({
  nombre: z.string().trim().min(2).max(120).optional(),
  capacidad: z.number().int().positive().max(10000).nullable().optional(),
  activo: z.boolean().optional()
});
export type ActualizarEspacioComunDto = z.infer<
  typeof ActualizarEspacioComunSchema
>;

export interface EspacioComunDto {
  id: string;
  nombre: string;
  capacidad: number | null;
  activo: boolean;
}

export const CrearPeriodoRecesoSchema = z
  .object({
    ministerioId: z.string().trim().min(1).nullable().optional(),
    celulaId: z.string().trim().min(1).nullable().optional(),
    titulo: z
      .string({ required_error: "Ingresá el título del receso." })
      .trim()
      .min(2, "El título debe tener al menos 2 caracteres.")
      .max(160),
    fechaInicio: z
      .string({ required_error: "Indicá la fecha de inicio." })
      .trim()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "Usá formato AAAA-MM-DD."),
    fechaFin: z
      .string({ required_error: "Indicá la fecha de fin." })
      .trim()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "Usá formato AAAA-MM-DD.")
  })
  .superRefine((d, ctx) => {
    if (d.fechaFin < d.fechaInicio) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["fechaFin"],
        message: "La fecha de fin debe ser igual o posterior al inicio."
      });
    }
  });
export type CrearPeriodoRecesoDto = z.infer<typeof CrearPeriodoRecesoSchema>;

export const ActualizarPeriodoRecesoSchema = z
  .object({
    titulo: z.string().trim().min(2).max(160).optional(),
    fechaInicio: z
      .string()
      .trim()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "Usá formato AAAA-MM-DD.")
      .optional(),
    fechaFin: z
      .string()
      .trim()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "Usá formato AAAA-MM-DD.")
      .optional()
  })
  .superRefine((d, ctx) => {
    if (d.fechaInicio && d.fechaFin && d.fechaFin < d.fechaInicio) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["fechaFin"],
        message: "La fecha de fin debe ser igual o posterior al inicio."
      });
    }
  });
export type ActualizarPeriodoRecesoDto = z.infer<
  typeof ActualizarPeriodoRecesoSchema
>;

export interface PeriodoRecesoDto {
  id: string;
  ministerioId: string | null;
  ministerioNombre: string | null;
  celulaId: string | null;
  titulo: string;
  fechaInicio: string;
  fechaFin: string;
}

export interface CalendarioAgendaResponseDto {
  desde: string;
  hasta: string;
  ocurrencias: OcurrenciaCalendarioDto[];
  cronogramas: CronogramaActividadDto[];
  cronogramasGenerales: CronogramaActividadDto[];
  reuniones: ReunionAgendaDto[];
  espaciosComunes?: EspacioComunDto[];
  periodosReceso?: PeriodoRecesoDto[];
}
