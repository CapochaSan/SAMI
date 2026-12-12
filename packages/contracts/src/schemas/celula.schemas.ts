import { z } from "zod";
import { EstadoPersonaDto } from "./persona.schemas";

export const FrecuenciaCelulaSchema = z.enum([
  "SEMANAL",
  "QUINCENAL",
  "MENSUAL"
]);
export type FrecuenciaCelulaDto = z.infer<typeof FrecuenciaCelulaSchema>;

export const RolEnCelulaSchema = z.enum(["ENCARGADO", "ASISTENTE"]);
export type RolEnCelulaDto = z.infer<typeof RolEnCelulaSchema>;

export const TipoSeguimientoCelulaSchema = z.enum([
  "REUNION",
  "SEGUIMIENTO_PERSONAL",
  "ORACION",
  "VISITA"
]);
export type TipoSeguimientoCelulaDto = z.infer<
  typeof TipoSeguimientoCelulaSchema
>;

export const CrearCelulaSchema = z.object({
  nombre: z
    .string({ required_error: "Ingresá el nombre de la célula o grupo." })
    .trim()
    .min(2, "El nombre debe tener al menos 2 caracteres.")
    .max(120, "El nombre no puede superar los 120 caracteres."),
  descripcion: z.string().trim().max(600).optional().default(""),
  ministerioId: z.string().trim().min(1).optional().nullable(),
  diaSemana: z.number().int().min(0).max(6).optional().nullable(),
  horario: z
    .string()
    .trim()
    .regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Usá formato horario HH:MM (ej. 20:00).")
    .optional()
    .nullable()
    .or(z.literal("").transform(() => null)),
  frecuencia: FrecuenciaCelulaSchema.optional().default("SEMANAL"),
  lugar: z.string().trim().max(180).optional().default(""),
  colorAcento: z
    .string()
    .trim()
    .regex(/^#[0-9A-Fa-f]{6}$/, "Color inválido.")
    .optional()
    .default("#005A70"),
  encargadosIds: z.array(z.string().trim().min(1)).max(20).optional().default([]),
  asistentesIds: z.array(z.string().trim().min(1)).max(100).optional().default([])
});

export type CrearCelulaDto = z.infer<typeof CrearCelulaSchema>;

export const ActualizarCelulaSchema = z.object({
  nombre: z
    .string()
    .trim()
    .min(2, "El nombre debe tener al menos 2 caracteres.")
    .max(120)
    .optional(),
  descripcion: z.string().trim().max(600).optional(),
  ministerioId: z.string().trim().min(1).optional().nullable(),
  diaSemana: z.number().int().min(0).max(6).optional().nullable(),
  horario: z
    .string()
    .trim()
    .regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Usá formato horario HH:MM.")
    .optional()
    .nullable()
    .or(z.literal("").transform(() => null)),
  frecuencia: FrecuenciaCelulaSchema.optional(),
  lugar: z.string().trim().max(180).optional(),
  colorAcento: z
    .string()
    .trim()
    .regex(/^#[0-9A-Fa-f]{6}$/, "Color inválido.")
    .optional()
});

export type ActualizarCelulaDto = z.infer<typeof ActualizarCelulaSchema>;

export const AgregarIntegrantesCelulaSchema = z.object({
  integrantes: z
    .array(
      z.object({
        personaId: z.string().trim().min(1),
        rolEnCelula: RolEnCelulaSchema.default("ASISTENTE")
      })
    )
    .min(1, "Seleccioná al menos una persona para sumar a la célula.")
    .max(60)
});

export type AgregarIntegrantesCelulaDto = z.infer<
  typeof AgregarIntegrantesCelulaSchema
>;

export const ActualizarRolIntegranteCelulaSchema = z.object({
  rolEnCelula: RolEnCelulaSchema
});

export type ActualizarRolIntegranteCelulaDto = z.infer<
  typeof ActualizarRolIntegranteCelulaSchema
>;

export const CrearSeguimientoCelulaSchema = z.object({
  personaId: z.string().trim().min(1).optional().nullable(),
  tipo: TipoSeguimientoCelulaSchema.default("REUNION"),
  fecha: z.string().trim().optional(),
  nota: z
    .string({ required_error: "Escribí una nota breve del encuentro o seguimiento." })
    .trim()
    .min(3, "La nota debe tener al menos 3 caracteres.")
    .max(2000, "La nota no puede superar los 2000 caracteres.")
});

export type CrearSeguimientoCelulaDto = z.infer<
  typeof CrearSeguimientoCelulaSchema
>;

export interface PersonaCelulaResumenDto {
  celulaId: string;
  celulaNombre: string;
  rolEnCelula: RolEnCelulaDto;
}

export interface IntegranteCelulaDto {
  personaId: string;
  nombreCompleto: string;
  telefono: string | null;
  estado: EstadoPersonaDto;
  edad: number | null;
  rolEnCelula: RolEnCelulaDto;
  fechaIngreso: string;
}

export interface SeguimientoCelulaDto {
  id: string;
  celulaId: string;
  personaId: string | null;
  personaNombre: string | null;
  autorUsuarioId: string;
  autorEmail: string;
  tipo: TipoSeguimientoCelulaDto;
  fecha: string;
  nota: string;
  creadoEn: string;
}

export interface CelulaResumenDto {
  id: string;
  nombre: string;
  descripcion: string;
  ministerioId: string | null;
  ministerioNombre: string | null;
  ministerioColor: string | null;
  diaSemana: number | null;
  horario: string | null;
  frecuencia: FrecuenciaCelulaDto;
  lugar: string;
  colorAcento: string;
  activa: boolean;
  encargados: Array<{ personaId: string; nombreCompleto: string }>;
  totalEncargados: number;
  totalAsistentes: number;
  totalSeguimientos: number;
}

export interface CelulaDetalleDto extends CelulaResumenDto {
  encargadosDetalle: IntegranteCelulaDto[];
  asistentesDetalle: IntegranteCelulaDto[];
  seguimientos: SeguimientoCelulaDto[];
}
