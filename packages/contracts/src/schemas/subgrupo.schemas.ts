import { z } from "zod";
import { EstadoPersonaDto } from "./persona.schemas";

export const RolEnSubgrupoSchema = z.enum([
  "ENCARGADO_CLASE",
  "MAESTRO",
  "ALUMNO"
]);
export type RolEnSubgrupoDto = z.infer<typeof RolEnSubgrupoSchema>;

export const CrearSubgrupoSchema = z
  .object({
    nombre: z
      .string({ required_error: "Ingresá el nombre de la clase o subgrupo." })
      .trim()
      .min(2, "El nombre debe tener al menos 2 caracteres.")
      .max(120, "El nombre no puede superar los 120 caracteres."),
    descripcion: z.string().trim().max(600).optional().default(""),
    edadMinima: z.number().int().min(0).max(120).nullable().optional(),
    edadMaxima: z.number().int().min(0).max(120).nullable().optional(),
    espacioComunId: z.string().trim().min(1).nullable().optional(),
    lugarLibre: z.string().trim().max(140).optional().default(""),
    umbralAusenciasConsecutivas: z
      .number()
      .int("El umbral debe ser un número entero.")
      .min(2, "El umbral mínimo es 2.")
      .max(10, "El umbral máximo es 10.")
      .nullable()
      .optional()
  })
  .superRefine((d, ctx) => {
    if (
      d.edadMinima !== null &&
      d.edadMinima !== undefined &&
      d.edadMaxima !== null &&
      d.edadMaxima !== undefined &&
      d.edadMinima > d.edadMaxima
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["edadMaxima"],
        message: "La edad máxima debe ser mayor o igual a la edad mínima."
      });
    }
  });
export type CrearSubgrupoDto = z.infer<typeof CrearSubgrupoSchema>;

export const ActualizarSubgrupoSchema = z
  .object({
    nombre: z.string().trim().min(2).max(120).optional(),
    descripcion: z.string().trim().max(600).optional(),
    edadMinima: z.number().int().min(0).max(120).nullable().optional(),
    edadMaxima: z.number().int().min(0).max(120).nullable().optional(),
    espacioComunId: z.string().trim().min(1).nullable().optional(),
    lugarLibre: z.string().trim().max(140).optional(),
    activo: z.boolean().optional(),
    umbralAusenciasConsecutivas: z
      .number()
      .int("El umbral debe ser un número entero.")
      .min(2, "El umbral mínimo es 2.")
      .max(10, "El umbral máximo es 10.")
      .nullable()
      .optional()
  })
  .superRefine((d, ctx) => {
    if (
      d.edadMinima !== null &&
      d.edadMinima !== undefined &&
      d.edadMaxima !== null &&
      d.edadMaxima !== undefined &&
      d.edadMinima > d.edadMaxima
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["edadMaxima"],
        message: "La edad máxima debe ser mayor o igual a la edad mínima."
      });
    }
  });
export type ActualizarSubgrupoDto = z.infer<typeof ActualizarSubgrupoSchema>;

export const AsignarIntegrantesSubgrupoSchema = z.object({
  asignaciones: z
    .array(
      z.object({
        personaId: z.string().trim().min(1),
        rol: RolEnSubgrupoSchema
      })
    )
    .min(1, "Seleccioná al menos una persona para asignar.")
    .max(100)
});
export type AsignarIntegrantesSubgrupoDto = z.infer<
  typeof AsignarIntegrantesSubgrupoSchema
>;

export const CrearEncuentroSubgrupoSchema = z.object({
  fecha: z
    .string({ required_error: "Indicá la fecha de la clase o encuentro." })
    .trim()
    .min(8),
  temaBiblico: z.string().trim().max(200).optional().default(""),
  notaGeneral: z.string().trim().max(3000).optional().default(""),
  asistencias: z
    .array(
      z.object({
        personaId: z.string().trim().min(1),
        presente: z.boolean()
      })
    )
    .optional()
    .default([])
});
export type CrearEncuentroSubgrupoDto = z.infer<
  typeof CrearEncuentroSubgrupoSchema
>;

export interface IntegranteSubgrupoDto {
  id: string;
  personaId: string;
  nombreCompleto: string;
  edad: number | null;
  estado: EstadoPersonaDto;
  telefono: string | null;
  rol: RolEnSubgrupoDto;
  activo: boolean;
  fechaAlta: string;
}

export interface SubgrupoResumenDto {
  id: string;
  ministerioId: string;
  nombre: string;
  descripcion: string;
  edadMinima: number | null;
  edadMaxima: number | null;
  espacioComunId: string | null;
  espacioComunNombre: string | null;
  lugarLibre: string;
  activo: boolean;
  umbralAusenciasConsecutivas?: number | null;
  totalEncargados: number;
  totalMaestros: number;
  totalAlumnos: number;
  ultimoTemaBiblico: string | null;
  ultimaFechaEncuentro: string | null;
}

export interface SubgrupoDetalleDto extends SubgrupoResumenDto {
  encargados: IntegranteSubgrupoDto[];
  maestros: IntegranteSubgrupoDto[];
  alumnos: IntegranteSubgrupoDto[];
  puedeGestionar: boolean;
  puedeRegistrarEncuentro: boolean;
}

export interface EncuentroSubgrupoDto {
  id: string;
  subgrupoId: string;
  fecha: string;
  temaBiblico: string;
  notaGeneral: string;
  creadoPorId: string;
  creadoEn: string;
  totalPresentes: number;
  totalAsistencias: number;
  porcentajeAsistencia: number;
  asistencias: Array<{
    personaId: string;
    nombreCompleto: string;
    presente: boolean;
  }>;
}
