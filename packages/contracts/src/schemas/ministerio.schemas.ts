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
  esSensible: z.boolean().optional().default(false),
  requiereSeguimiento: z.boolean().optional().default(true),
  colorAcento: z
    .string()
    .trim()
    .regex(/^#[0-9A-Fa-f]{6}$/, "El color debe ser un código hexadecimal válido (ej. #005A70).")
    .optional()
    .default("#005A70"),
  logoUrl: z
    .union([
      z
        .string()
        .trim()
        .max(250000, "La imagen del logo es demasiado pesada. Probá con una más liviana.")
        .refine(
          (val) =>
            val.startsWith("https://") ||
            val.startsWith("http://") ||
            val.startsWith("/") ||
            val.startsWith("data:image/"),
          "El logo debe ser una imagen cargada o una URL válida (https://...)."
        ),
      z.literal(""),
      z.null()
    ])
    .optional()
    .transform((v) => (v && v.length > 0 ? v : null))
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
  esSensible: z.boolean().optional(),
  requiereSeguimiento: z.boolean().optional(),
  colorAcento: z
    .string()
    .trim()
    .regex(/^#[0-9A-Fa-f]{6}$/, "El color debe ser un código hexadecimal válido (ej. #005A70).")
    .optional(),
  logoUrl: z
    .union([
      z
        .string()
        .trim()
        .max(250000, "La imagen del logo es demasiado pesada. Probá con una más liviana.")
        .refine(
          (val) =>
            val.startsWith("https://") ||
            val.startsWith("http://") ||
            val.startsWith("/") ||
            val.startsWith("data:image/"),
          "El logo debe ser una imagen cargada o una URL válida (https://...)."
        ),
      z.literal(""),
      z.null()
    ])
    .optional()
    .transform((v) => (v === "" ? null : v))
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
