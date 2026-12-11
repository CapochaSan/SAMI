import { z } from "zod";
import {
  EstadoCivilSchema,
  EstadoPersonaSchema,
  SexoDto,
  SexoSchema
} from "./persona.schemas";

export const TipoIncorporacionSchema = z.enum(
  ["BAUTISMO_LOCAL", "TRASLADO_CERTIFICADO"],
  {
    errorMap: () => ({
      message:
        "El tipo de incorporación debe ser Bautismo Local o Traslado Certificado."
    })
  }
);

export type TipoIncorporacionDto = z.infer<typeof TipoIncorporacionSchema>;

export const RolEnMinisterioSchema = z.preprocess(
  (val) => (val === "SERVIDOR_EQUIPO" ? "SERVIDOR_COLABORADOR" : val),
  z.enum(["TITULAR_LIDER", "SERVIDOR_COLABORADOR", "ASISTENTE_MINISTERIO"], {
    errorMap: () => ({
      message:
        "El rol en el ministerio debe ser Titular / Líder, Servidor / Colaborador o Asistente del Ministerio."
    })
  })
);

export type RolEnMinisterioDto = z.infer<typeof RolEnMinisterioSchema>;

/**
 * Caso de uso 1: RegistrarVisitanteUseCase (RN-01 + detección de reingreso por teléfono)
 */
export const RegistrarVisitanteSchema = z.object({
  nombre: z
    .string({ required_error: "Por favor, ingresá el nombre del visitante." })
    .trim()
    .min(1, "Por favor, ingresá el nombre del visitante.")
    .max(100, "El nombre no puede superar los 100 caracteres."),
  apellido: z
    .string({ required_error: "Por favor, ingresá el apellido del visitante." })
    .trim()
    .min(1, "Por favor, ingresá el apellido del visitante.")
    .max(100, "El apellido no puede superar los 100 caracteres."),
  telefono: z
    .string({ required_error: "Por favor, ingresá un número de teléfono." })
    .trim()
    .min(7, "El número de teléfono es demasiado corto. Verificá que esté completo.")
    .max(25, "El número de teléfono es demasiado largo.")
    .regex(
      /^\+?[\d\s\-().]+$/,
      "El teléfono solo puede contener dígitos y símbolos de formato como +, espacios o guiones."
    ),
  fechaVisita: z.coerce.date({
    errorMap: () => ({
      message: "Por favor, indicá una fecha de visita válida."
    })
  }),
  email: z
    .union([
      z
        .string()
        .trim()
        .email(
          "El correo electrónico ingresado no tiene un formato válido. Ejemplo: nombre@ejemplo.com."
        ),
      z.literal("")
    ])
    .optional()
    .nullable()
    .transform((val) => (val && val.length > 0 ? val.toLowerCase() : null)),
  fechaNacimiento: z.coerce
    .date({
      errorMap: () => ({
        message: "La fecha de nacimiento ingresada no es válida."
      })
    })
    .optional()
    .nullable(),
  autorId: z
    .string({
      required_error: "Se requiere identificar al usuario de recepción."
    })
    .trim()
    .min(1, "Se requiere identificar al usuario de recepción."),
  notaVisita: z
    .string()
    .trim()
    .max(500, "La nota de visita no puede superar los 500 caracteres.")
    .optional()
});

export type RegistrarVisitanteInput = z.infer<typeof RegistrarVisitanteSchema>;

export const RegistrarVisitanteOutputSchema = z.object({
  personaId: z.string(),
  nombreCompleto: z.string(),
  telefonoNormalizado: z.string(),
  estado: EstadoPersonaSchema,
  esReingresoOExistente: z.boolean(),
  seguimientoId: z.string(),
  mensaje: z.string()
});

export type RegistrarVisitanteOutput = z.infer<
  typeof RegistrarVisitanteOutputSchema
>;

/**
 * Caso de uso 2: PromoverAMiembroUseCase (RN-02 + RN-04)
 */
export const PromoverAMiembroSchema = z
  .object({
    personaId: z
      .string({
        required_error: "Por favor, seleccioná la persona a promover."
      })
      .trim()
      .min(1, "Por favor, seleccioná la persona a promover."),
    aprobadorUsuarioId: z
      .string({
        required_error:
          "Se requiere identificar al Pastor o Líder que aprueba la membresía."
      })
      .trim()
      .min(
        1,
        "Se requiere identificar al Pastor o Líder que aprueba la membresía."
      ),
    tipoIncorporacion: TipoIncorporacionSchema,
    fechaBautismo: z
      .union([
        z.coerce.date({
          errorMap: () => ({
            message: "Por favor, ingresá una fecha de bautismo válida."
          })
        }),
        z.literal(""),
        z.null()
      ])
      .optional()
      .transform((v) => (v === "" || v === undefined ? null : v)),
    iglesiaOrigen: z
      .string()
      .trim()
      .max(150, "El nombre de la iglesia de origen es demasiado largo.")
      .optional()
      .nullable(),
    notaPastoral: z
      .string({
        required_error:
          "Por favor, agregá una nota pastoral sobre la incorporación a membresía."
      })
      .trim()
      .min(
        3,
        "Por favor, escribí una nota pastoral breve (al menos 3 caracteres)."
      )
      .max(1000, "La nota pastoral no puede superar los 1000 caracteres."),
    fechaRegistro: z.coerce.date().optional()
  })
  .superRefine((datos, ctx) => {
    if (
      datos.tipoIncorporacion === "TRASLADO_CERTIFICADO" &&
      (!datos.iglesiaOrigen || datos.iglesiaOrigen.trim().length === 0)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["iglesiaOrigen"],
        message:
          "Cuando la incorporación es por traslado certificado, debés indicar el nombre de la iglesia de origen."
      });
    }
  });

export type PromoverAMiembroInput = z.infer<typeof PromoverAMiembroSchema>;

export const PromoverAMiembroOutputSchema = z.object({
  personaId: z.string(),
  nombreCompleto: z.string(),
  estadoAnterior: EstadoPersonaSchema,
  estadoNuevo: EstadoPersonaSchema,
  tipoIncorporacion: TipoIncorporacionSchema,
  fechaBautismo: z.string().nullable(),
  iglesiaOrigen: z.string().nullable(),
  aprobadorUsuarioId: z.string(),
  seguimientoId: z.string(),
  mensaje: z.string()
});

export type PromoverAMiembroOutput = z.infer<
  typeof PromoverAMiembroOutputSchema
>;

/**
 * Caso de uso 3: AsignarAMinisterioUseCase (RN-03 + RN-04)
 */
export const AsignarAMinisterioSchema = z
  .object({
    personaId: z
      .string({
        required_error: "Por favor, seleccioná la persona que se sumará al equipo."
      })
      .trim()
      .min(1, "Por favor, seleccioná la persona que se sumará al equipo."),
    ministerioId: z
      .string({
        required_error: "Por favor, seleccioná el ministerio de destino."
      })
      .trim()
      .min(1, "Por favor, seleccioná el ministerio de destino."),
    actorUsuarioId: z
      .string({
        required_error: "Se requiere identificar al usuario que realiza la asignación."
      })
      .trim()
      .min(1, "Se requiere identificar al usuario que realiza la asignación."),
    rolEnMinisterio: RolEnMinisterioSchema,
    esExcepcionAutorizada: z.boolean().optional().default(false),
    justificacionExcepcion: z
      .string()
      .trim()
      .max(500, "La justificación no puede superar los 500 caracteres.")
      .optional()
      .nullable(),
    notaAuditoria: z
      .string()
      .trim()
      .max(1000, "La nota de auditoría no puede superar los 1000 caracteres.")
      .optional(),
    fechaAsignacion: z.coerce.date().optional()
  })
  .superRefine((datos, ctx) => {
    if (
      datos.esExcepcionAutorizada &&
      (!datos.justificacionExcepcion ||
        datos.justificacionExcepcion.trim().length < 5)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["justificacionExcepcion"],
        message:
          "Para autorizar una excepción de ingreso al ministerio debés explicar brevemente la justificación."
      });
    }
  });

export type AsignarAMinisterioInput = z.infer<typeof AsignarAMinisterioSchema>;

export const AsignarAMinisterioOutputSchema = z.object({
  ministerioId: z.string(),
  ministerioNombre: z.string(),
  personaId: z.string(),
  personaNombreCompleto: z.string(),
  rolEnMinisterio: RolEnMinisterioSchema,
  esExcepcionAutorizada: z.boolean(),
  justificacionExcepcion: z.string().nullable(),
  fechaAsignacion: z.string(),
  seguimientoId: z.string(),
  mensaje: z.string()
});

export type AsignarAMinisterioOutput = z.infer<
  typeof AsignarAMinisterioOutputSchema
>;

export const AsignacionMasivaMinisterioSchema = z
  .object({
    ministerioId: z
      .string({ required_error: "Debés indicar el ministerio." })
      .trim()
      .min(1, "Debés indicar el ministerio."),
    actorUsuarioId: z
      .string({ required_error: "Se requiere identificar al usuario actor." })
      .trim()
      .min(1, "Se requiere identificar al usuario actor."),
    personaIds: z
      .array(z.string().trim().min(1))
      .min(1, "Seleccioná al menos una persona para asignar al ministerio.")
      .max(100, "Podés asignar hasta 100 personas por operación."),
    rolEnMinisterio: RolEnMinisterioSchema,
    esExcepcionAutorizada: z.boolean().optional().default(false),
    justificacionExcepcion: z.string().trim().max(500).optional().nullable(),
    fechaAsignacion: z.coerce.date().optional()
  })
  .superRefine((datos, ctx) => {
    if (
      datos.esExcepcionAutorizada &&
      (!datos.justificacionExcepcion ||
        datos.justificacionExcepcion.trim().length < 5)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["justificacionExcepcion"],
        message:
          "Para autorizar una excepción masiva debés escribir brevemente la justificación."
      });
    }
  });

export type AsignacionMasivaMinisterioInput = z.infer<
  typeof AsignacionMasivaMinisterioSchema
>;

export interface PersonaAsignadaMasivaItem {
  personaId: string;
  nombreCompleto: string;
  rolEnMinisterio: RolEnMinisterioDto;
  esExcepcionAutorizada: boolean;
}

export interface PersonaOmitidaMasivaItem {
  personaId: string;
  nombreCompleto: string;
  motivo: string;
}

export interface AsignacionMasivaMinisterioOutput {
  ministerioId: string;
  ministerioNombre: string;
  rolEnMinisterio: RolEnMinisterioDto;
  totalSolicitados: number;
  totalAsignados: number;
  totalOmitidos: number;
  asignados: PersonaAsignadaMasivaItem[];
  omitidos: PersonaOmitidaMasivaItem[];
  mensaje: string;
}

export interface IntegranteDetalleMinisterioDto {
  personaId: string;
  nombreCompleto: string;
  telefono: string;
  email: string | null;
  estado: z.infer<typeof EstadoPersonaSchema>;
  sexo: SexoDto | null;
  edad: number | null;
  fechaNacimiento: string | null;
  rolEnMinisterio: RolEnMinisterioDto;
  esExcepcionAutorizada: boolean;
  justificacionExcepcion: string | null;
  fechaAsignacion: string;
}

export interface CumpleaneroMinisterioDto {
  personaId: string;
  nombreCompleto: string;
  telefono: string;
  diaDelMes: number;
  edadQueCumple: number;
  esHoy: boolean;
  rolEnMinisterio: RolEnMinisterioDto;
}

export interface DetalleMinisterioOutput {
  id: string;
  nombre: string;
  descripcion: string;
  activo: boolean;
  esSensible: boolean;
  colorAcento: string;
  logoUrl: string | null;
  kpis: {
    totalTitulares: number;
    totalServidores: number;
    totalAsistentes: number;
    totalIntegrantes: number;
    totalCumpleanosDelMes: number;
  };
  titulares: IntegranteDetalleMinisterioDto[];
  servidores: IntegranteDetalleMinisterioDto[];
  asistentes: IntegranteDetalleMinisterioDto[];
  cumpleanosDelMes: CumpleaneroMinisterioDto[];
}

export const RegistrarMiembroDirectoSchema = z
  .object({
    nombre: z
      .string({ required_error: "Por favor, ingresá el nombre del miembro." })
      .trim()
      .min(1, "Por favor, ingresá el nombre del miembro.")
      .max(100),
    apellido: z
      .string({ required_error: "Por favor, ingresá el apellido del miembro." })
      .trim()
      .min(1, "Por favor, ingresá el apellido del miembro.")
      .max(100),
    telefono: z
      .string({ required_error: "Por favor, ingresá un número de teléfono." })
      .trim()
      .min(7, "El número de teléfono es demasiado corto.")
      .max(25, "El número de teléfono es demasiado largo.")
      .regex(
        /^\+?[\d\s\-().]+$/,
        "El teléfono solo puede contener dígitos y símbolos de formato."
      ),
    email: z
      .union([
        z
          .string()
          .trim()
          .email("El correo electrónico ingresado no tiene un formato válido."),
        z.literal("")
      ])
      .optional()
      .nullable()
      .transform((val) => (val && val.length > 0 ? val.toLowerCase() : null)),
    fechaNacimiento: z
      .union([z.coerce.date(), z.literal(""), z.null()])
      .optional()
      .transform((v) => (v === "" || v === undefined ? null : v)),
    sexo: z
      .union([SexoSchema, z.literal(""), z.null()])
      .optional()
      .transform((v) => (v === "" || v === undefined ? null : v)),
    estadoCivil: z
      .union([EstadoCivilSchema, z.literal(""), z.null()])
      .optional()
      .transform((v) => (v === "" || v === undefined ? null : v)),
    tipoIncorporacion: TipoIncorporacionSchema.default("BAUTISMO_LOCAL"),
    fechaBautismo: z
      .union([
        z.coerce.date({
          errorMap: () => ({
            message: "La fecha de bautismo indicada no es válida."
          })
        }),
        z.literal(""),
        z.null()
      ])
      .optional()
      .transform((v) => (v === "" || v === undefined ? null : v)),
    iglesiaOrigen: z.string().trim().max(150).optional().nullable(),
    notaPastoral: z
      .string()
      .trim()
      .max(1000)
      .optional()
      .default("Miembro bautizado cargado directamente en el sistema."),
    aprobadorUsuarioId: z
      .string({
        required_error: "Se requiere identificar al Pastor o Líder que aprueba."
      })
      .trim()
      .min(1)
  })
  .superRefine((datos, ctx) => {
    if (
      datos.tipoIncorporacion === "TRASLADO_CERTIFICADO" &&
      (!datos.iglesiaOrigen || datos.iglesiaOrigen.trim().length === 0)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["iglesiaOrigen"],
        message:
          "Cuando la incorporación es por traslado certificado, debés indicar el nombre de la iglesia de origen."
      });
    }
  });

export type RegistrarMiembroDirectoInput = z.infer<
  typeof RegistrarMiembroDirectoSchema
>;

export interface RegistrarMiembroDirectoOutput {
  personaId: string;
  nombreCompleto: string;
  telefonoNormalizado: string;
  estado: "MIEMBRO_BAUTIZADO";
  fechaBautismo: string | null;
  seguimientoId: string;
  mensaje: string;
}

export const EliminarPersonaPorErrorSchema = z.object({
  motivo: z
    .string({
      required_error:
        "Para eliminar un registro por error debés escribir el motivo."
    })
    .trim()
    .min(
      5,
      "Escribí una nota clara explicando el motivo de eliminación (al menos 5 caracteres)."
    )
    .max(500, "La nota no puede superar los 500 caracteres.")
});

export type EliminarPersonaPorErrorDto = z.infer<
  typeof EliminarPersonaPorErrorSchema
>;
