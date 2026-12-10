import { z } from "zod";

export const EstadoPersonaSchema = z.enum(
  [
    "VISITANTE_NUEVO",
    "ASISTENTE_RECURRENTE",
    "EN_DISCIPULADO",
    "MIEMBRO_BAUTIZADO",
    "LIDER_ACTIVO",
    "INACTIVO"
  ],
  {
    errorMap: () => ({
      message: "El estado seleccionado no corresponde a una etapa válida."
    })
  }
);

export type EstadoPersonaDto = z.infer<typeof EstadoPersonaSchema>;

export const CategoriaEtariaSchema = z.enum([
  "NINO",
  "ADOLESCENTE",
  "JOVEN",
  "ADULTO_JOVEN",
  "ADULTO",
  "ADULTO_MAYOR"
]);

export type CategoriaEtariaDto = z.infer<typeof CategoriaEtariaSchema>;

export const TipoSeguimientoSchema = z.enum([
  "SEGUIMIENTO_INICIAL",
  "REINGRESO_VISITA",
  "CAMBIO_ESTADO",
  "ASIGNACION_MINISTERIO",
  "CONTACTO_PASTORAL",
  "REACTIVACION"
]);

export type TipoSeguimientoDto = z.infer<typeof TipoSeguimientoSchema>;

const TelefonoInputSchema = z
  .string({
    required_error: "Por favor, ingresá un número de teléfono.",
    invalid_type_error: "El teléfono debe ser un texto válido."
  })
  .trim()
  .min(7, "El número de teléfono es demasiado corto. Verificá que esté completo.")
  .max(25, "El número de teléfono es demasiado largo.")
  .regex(
    /^\+?[\d\s\-().]+$/,
    "El teléfono solo puede incluir números y símbolos como +, espacios o guiones."
  );

const EmailOpcionalInputSchema = z
  .union([
    z
      .string()
      .trim()
      .email(
        "El correo electrónico no tiene un formato válido. Ejemplo: nombre@ejemplo.com."
      ),
    z.literal("")
  ])
  .optional()
  .nullable()
  .transform((val) => (val && val.length > 0 ? val.toLowerCase() : null));

/**
 * RN-01: Alta rápida de Visitante Nuevo solo requiere Nombre, Apellido, Teléfono y Fecha de visita.
 */
export const RegistrarVisitanteNuevoSchema = z.object({
  nombre: z
    .string({ required_error: "Por favor, ingresá el nombre." })
    .trim()
    .min(1, "Por favor, ingresá el nombre.")
    .max(100, "El nombre no puede superar los 100 caracteres."),
  apellido: z
    .string({ required_error: "Por favor, ingresá el apellido." })
    .trim()
    .min(1, "Por favor, ingresá el apellido.")
    .max(100, "El apellido no puede superar los 100 caracteres."),
  telefono: TelefonoInputSchema,
  fechaVisita: z.coerce.date({
    errorMap: () => ({
      message: "Por favor, seleccioná una fecha de visita válida."
    })
  }),
  email: EmailOpcionalInputSchema,
  fechaNacimiento: z.coerce
    .date({
      errorMap: () => ({
        message: "La fecha de nacimiento ingresada no es válida."
      })
    })
    .optional()
    .nullable(),
  notaSeguimientoInicial: z
    .string()
    .trim()
    .max(500, "La nota inicial no puede superar los 500 caracteres.")
    .optional()
});

export type RegistrarVisitanteNuevoDto = z.infer<
  typeof RegistrarVisitanteNuevoSchema
>;

/**
 * RN-02 y RN-04: Cambio de estado de una persona con auditoría obligatoria
 * y validación condicional de bautismo al pasar a MIEMBRO_BAUTIZADO.
 */
export const TransicionarEstadoPersonaSchema = z
  .object({
    destino: EstadoPersonaSchema,
    autorId: z
      .string({
        required_error: "Se requiere identificar al usuario que realiza el cambio."
      })
      .trim()
      .min(1, "Se requiere identificar al usuario que realiza el cambio."),
    nota: z
      .string({
        required_error:
          "Por favor, escribí una nota breve explicando el motivo del cambio de estado."
      })
      .trim()
      .min(
        3,
        "Por favor, escribí una nota breve (al menos 3 caracteres) explicando el cambio."
      )
      .max(1000, "La nota no puede superar los 1000 caracteres."),
    fecha: z.coerce.date().optional(),
    fechaBautismo: z.coerce
      .date({
        errorMap: () => ({
          message: "Por favor, ingresá una fecha de bautismo válida."
        })
      })
      .optional(),
    bautismoAprobadoPorId: z.string().trim().optional()
  })
  .superRefine((datos, ctx) => {
    if (datos.destino === "MIEMBRO_BAUTIZADO") {
      if (!datos.fechaBautismo) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["fechaBautismo"],
          message:
            "Para registrar a una persona como Miembro Bautizado debés indicar la fecha de bautismo."
        });
      }
      if (
        !datos.bautismoAprobadoPorId ||
        datos.bautismoAprobadoPorId.trim().length === 0
      ) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["bautismoAprobadoPorId"],
          message:
            "Para registrar a una persona como Miembro Bautizado debés indicar el Líder o Pastor que aprueba."
        });
      }
    }
  });

export type TransicionarEstadoPersonaDto = z.infer<
  typeof TransicionarEstadoPersonaSchema
>;

export const ReactivarPersonaSchema = z.object({
  autorId: z
    .string({
      required_error: "Se requiere identificar al usuario que realiza la reactivación."
    })
    .trim()
    .min(1, "Se requiere identificar al usuario que realiza la reactivación."),
  nota: z
    .string({
      required_error:
        "Por favor, agregá una nota pastoral sobre la reactivación de la persona."
    })
    .trim()
    .min(3, "Por favor, escribí una nota de al menos 3 caracteres.")
    .max(1000, "La nota no puede superar los 1000 caracteres."),
  fecha: z.coerce.date().optional()
});

export type ReactivarPersonaDto = z.infer<typeof ReactivarPersonaSchema>;
