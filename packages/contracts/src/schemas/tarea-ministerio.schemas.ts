import { z } from "zod";

export const EstadoAsignacionTareaSchema = z.enum([
  "PENDIENTE",
  "CONFIRMADA",
  "COMPLETADA",
  "CANCELADA"
]);

export type EstadoAsignacionTareaDto = z.infer<
  typeof EstadoAsignacionTareaSchema
>;

export const CrearTipoTareaMinisterioSchema = z.object({
  nombre: z
    .string({ required_error: "Ingresá el nombre de la tarea." })
    .trim()
    .min(2, "El nombre debe tener al menos 2 caracteres.")
    .max(100),
  descripcion: z.string().trim().max(300).optional().default(""),
  color: z
    .string()
    .trim()
    .regex(/^#[0-9A-Fa-f]{6}$/, "Color hexadecimal inválido.")
    .optional()
    .default("#005A70"),
  icono: z.string().trim().min(1).max(48).optional().default("check-square")
});

export type CrearTipoTareaMinisterioDto = z.infer<
  typeof CrearTipoTareaMinisterioSchema
>;

export const ActualizarTipoTareaMinisterioSchema =
  CrearTipoTareaMinisterioSchema.partial();

export type ActualizarTipoTareaMinisterioDto = z.infer<
  typeof ActualizarTipoTareaMinisterioSchema
>;

export const CrearAsignacionTareaSchema = z.object({
  tipoTareaId: z.string().trim().min(1, "Seleccioná el tipo de tarea."),
  personaIds: z
    .array(z.string().trim().min(1))
    .min(1, "Seleccioná al menos una persona.")
    .max(30),
  fecha: z.string().trim().min(8, "Indicá la fecha de la tarea."),
  horaInicio: z
    .string()
    .trim()
    .regex(/^\d{2}:\d{2}$/, "Formato de hora HH:mm")
    .nullable()
    .optional(),
  tituloEvento: z.string().trim().max(140).optional().default(""),
  notas: z.string().trim().max(2000).optional().default(""),
  estado: EstadoAsignacionTareaSchema.optional().default("PENDIENTE")
});

export type CrearAsignacionTareaDto = z.infer<
  typeof CrearAsignacionTareaSchema
>;

export const ActualizarAsignacionTareaSchema = z.object({
  tipoTareaId: z.string().trim().min(1).optional(),
  personaId: z.string().trim().min(1).optional(),
  fecha: z.string().trim().min(8).optional(),
  horaInicio: z
    .string()
    .trim()
    .regex(/^\d{2}:\d{2}$/)
    .nullable()
    .optional(),
  tituloEvento: z.string().trim().max(140).optional(),
  notas: z.string().trim().max(2000).optional(),
  estado: EstadoAsignacionTareaSchema.optional()
});

export type ActualizarAsignacionTareaDto = z.infer<
  typeof ActualizarAsignacionTareaSchema
>;

export interface TipoTareaMinisterioDto {
  id: string;
  ministerioId: string;
  nombre: string;
  descripcion: string;
  color: string;
  icono: string;
  activo: boolean;
  totalAsignaciones: number;
}

export interface AsignacionTareaMinisterioDto {
  id: string;
  ministerioId: string;
  ministerioNombre?: string;
  tipoTareaId: string;
  tipoTareaNombre: string;
  tipoTareaColor: string;
  tipoTareaIcono: string;
  personaId: string;
  personaNombre: string;
  fecha: string;
  horaInicio: string | null;
  tituloEvento: string;
  notas: string;
  estado: EstadoAsignacionTareaDto;
  creadoEn: string;
}
