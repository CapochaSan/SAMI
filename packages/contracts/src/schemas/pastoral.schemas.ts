import { z } from "zod";
import { EstadoPersonaSchema } from "./persona.schemas";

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

export const RolEnMinisterioSchema = z.enum(
  ["TITULAR_LIDER", "SERVIDOR_EQUIPO"],
  {
    errorMap: () => ({
      message:
        "El rol en el ministerio debe ser Titular/Líder o Servidor de Equipo."
    })
  }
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
    fechaBautismo: z.coerce.date({
      errorMap: () => ({
        message: "Por favor, ingresá una fecha de bautismo válida."
      })
    }),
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
  fechaBautismo: z.string(),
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
