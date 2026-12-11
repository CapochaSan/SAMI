import { z } from "zod";

export const CrearMinisterioSchema = z.object({
  nombre: z
    .string({ required_error: "Por favor, ingresá el nombre del ministerio." })
    .trim()
    .min(2, "El nombre del ministerio debe tener al menos 2 caracteres.")
    .max(120, "El nombre del ministerio no puede superar los 120 caracteres."),
  descripcion: z
    .string()
    .trim()
    .max(500, "La descripción no puede superar los 500 caracteres.")
    .optional()
    .default(""),
  esSensible: z.boolean().optional().default(false)
});

export type CrearMinisterioDto = z.infer<typeof CrearMinisterioSchema>;

export const ActualizarMinisterioSchema = z.object({
  nombre: z
    .string()
    .trim()
    .min(2, "El nombre del ministerio debe tener al menos 2 caracteres.")
    .max(120, "El nombre del ministerio no puede superar los 120 caracteres.")
    .optional(),
  descripcion: z
    .string()
    .trim()
    .max(500, "La descripción no puede superar los 500 caracteres.")
    .optional(),
  esSensible: z.boolean().optional()
});

export type ActualizarMinisterioDto = z.infer<typeof ActualizarMinisterioSchema>;

/**
 * RN-03: Asignación de titular de ministerio con soporte opcional para
 * excepción aprobada explícitamente por un Administrador.
 */
export const AsignarTitularMinisterioSchema = z
  .object({
    personaId: z
      .string({
        required_error: "Por favor, seleccioná la persona que será titular."
      })
      .trim()
      .min(1, "Por favor, seleccioná la persona que será titular."),
    excepcionAprobadaPorAdmin: z.boolean().optional().default(false),
    adminId: z.string().trim().optional(),
    motivoExcepcion: z
      .string()
      .trim()
      .max(500, "El motivo de la excepción no puede superar los 500 caracteres.")
      .optional()
  })
  .superRefine((datos, ctx) => {
    if (datos.excepcionAprobadaPorAdmin) {
      if (!datos.adminId || datos.adminId.length === 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["adminId"],
          message:
            "Para aprobar una excepción de titularidad se debe indicar el Administrador responsable."
        });
      }
      if (!datos.motivoExcepcion || datos.motivoExcepcion.length < 5) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["motivoExcepcion"],
          message:
            "Por favor, explicá brevemente el motivo por el cual se aprueba esta excepción."
        });
      }
    }
  });

export type AsignarTitularMinisterioDto = z.infer<
  typeof AsignarTitularMinisterioSchema
>;
