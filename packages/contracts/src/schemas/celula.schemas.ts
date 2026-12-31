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
  horaFin: z
    .string()
    .trim()
    .regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Usá formato horario HH:MM (ej. 21:30).")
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
  umbralAusenciasConsecutivas: z
    .number()
    .int("El umbral debe ser un número entero.")
    .min(2, "El umbral mínimo es 2.")
    .max(10, "El umbral máximo es 10.")
    .nullable()
    .optional(),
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
  horaFin: z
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
    .optional(),
  colorHex: z
    .string()
    .trim()
    .regex(/^#[0-9A-Fa-f]{6}$/, "Color inválido.")
    .optional(),
  umbralAusenciasConsecutivas: z
    .number()
    .int("El umbral debe ser un número entero.")
    .min(2, "El umbral mínimo es 2.")
    .max(10, "El umbral máximo es 10.")
    .nullable()
    .optional()
});

export type ActualizarCelulaDto = z.infer<typeof ActualizarCelulaSchema>;

export const VincularMaterialesCelulaSchema = z
  .object({
    materialId: z.string().trim().min(1).optional(),
    materialIds: z
      .array(z.string().trim().min(1))
      .max(50, "Podés vincular hasta 50 materiales por vez.")
      .optional()
  })
  .refine(
    (d) =>
      Boolean(d.materialId) ||
      Boolean(d.materialIds && d.materialIds.length > 0),
    {
      message: "Seleccioná al menos un material para vincular a la célula."
    }
  );

export type VincularMaterialesCelulaDto = z.infer<
  typeof VincularMaterialesCelulaSchema
>;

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
  horaFin?: string | null;
  frecuencia: FrecuenciaCelulaDto;
  lugar: string;
  colorAcento: string;
  activa: boolean;
  umbralAusenciasConsecutivas?: number | null;
  encargados: Array<{ personaId: string; nombreCompleto: string }>;
  totalEncargados: number;
  totalAsistentes: number;
  totalSeguimientos: number;
}

export interface CelulaDetalleDto extends CelulaResumenDto {
  encargadosDetalle: IntegranteCelulaDto[];
  asistentesDetalle: IntegranteCelulaDto[];
  seguimientos: SeguimientoCelulaDto[];
  puedeGestionar?: boolean;
  puedeVerEncuentros?: boolean;
  puedeGestionarIntegrantes?: boolean;
}

// --- Encuentros de Célula y Asistencia ---

export const CrearEncuentroCelulaSchema = z.object({
  fecha: z.string().trim().min(1, "Indicá la fecha del encuentro."),
  tema: z
    .string({ required_error: "Ingresá el tema visto en el encuentro." })
    .trim()
    .min(2, "El tema debe tener al menos 2 caracteres.")
    .max(180),
  lugar: z.string().trim().max(180).optional().default(""),
  notasGenerales: z.string().trim().max(4000).optional().default(""),
  materialId: z.string().trim().min(1).nullable().optional(),
  presentesIds: z.array(z.string().trim().min(1)).max(200).optional()
});

export type CrearEncuentroCelulaDto = z.infer<typeof CrearEncuentroCelulaSchema>;

export const ActualizarEncuentroCelulaSchema = z.object({
  fecha: z.string().trim().min(1).optional(),
  tema: z.string().trim().min(2).max(180).optional(),
  lugar: z.string().trim().max(180).optional(),
  notasGenerales: z.string().trim().max(4000).optional(),
  materialId: z.string().trim().min(1).nullable().optional()
});

export type ActualizarEncuentroCelulaDto = z.infer<
  typeof ActualizarEncuentroCelulaSchema
>;

export const GuardarAsistenciaEncuentroSchema = z.object({
  asistencias: z
    .array(
      z.object({
        personaId: z.string().trim().min(1),
        presente: z.boolean(),
        nota: z.string().trim().max(240).optional().default("")
      })
    )
    .max(300)
});

export type GuardarAsistenciaEncuentroDto = z.infer<
  typeof GuardarAsistenciaEncuentroSchema
>;

export interface AsistenciaEncuentroItemDto {
  personaId: string;
  nombreCompleto: string;
  rolEnCelula: RolEnCelulaDto;
  presente: boolean;
  nota: string;
}

export interface EncuentroCelulaResumenDto {
  id: string;
  celulaId: string;
  celulaNombre: string;
  celulaColor: string;
  fecha: string;
  tema: string;
  lugar: string;
  notasGenerales: string;
  materialId?: string | null;
  materialTitulo?: string | null;
  totalPresentes: number;
  totalIntegrantes: number;
  creadoEn: string;
}

export interface EncuentroCelulaDetalleDto extends EncuentroCelulaResumenDto {
  asistencias: AsistenciaEncuentroItemDto[];
  puedeGestionar: boolean;
}

// --- Notas Personales Privadas y Compartibles de Célula (cifradas AES-256-GCM) ---

export const CrearNotaPersonalCelulaSchema = z.object({
  celulaId: z.string().trim().min(1, "Seleccioná una célula."),
  personaId: z.string().trim().min(1, "Seleccioná una persona de la célula."),
  tituloResumen: z
    .string({ required_error: "Ingresá un título breve." })
    .trim()
    .min(3, "El título debe tener al menos 3 caracteres.")
    .max(160),
  contenido: z
    .string({ required_error: "Escribí la nota de seguimiento." })
    .trim()
    .min(5, "La nota debe tener al menos 5 caracteres.")
    .max(5000)
});

export type CrearNotaPersonalCelulaDto = z.infer<
  typeof CrearNotaPersonalCelulaSchema
>;

export const CompartirNotaCelulaSchema = z.object({
  destinatarioUsuarioId: z.string().trim().min(1, "Seleccioná un usuario."),
  motivo: z
    .string({ required_error: "Indicá brevemente el motivo." })
    .trim()
    .min(3, "El motivo debe tener al menos 3 caracteres.")
    .max(300)
});

export type CompartirNotaCelulaDto = z.infer<typeof CompartirNotaCelulaSchema>;

export const RevocarAccesoNotaCelulaSchema = z.object({
  destinatarioUsuarioId: z.string().trim().min(1)
});

export interface AccesoNotaCelulaDto {
  usuarioDestinatarioId: string;
  emailDestinatario: string;
  motivo: string;
  fechaOtorgamiento: string;
}

export interface NotaPersonalCelulaVisibleDto {
  id: string;
  celulaId: string;
  celulaNombre: string;
  personaId: string;
  personaNombre: string;
  autorUsuarioId: string;
  autorEmail: string;
  esAutor: boolean;
  tituloResumen: string;
  contenido: string;
  creadoEn: string;
  accesosActivos: AccesoNotaCelulaDto[];
}
