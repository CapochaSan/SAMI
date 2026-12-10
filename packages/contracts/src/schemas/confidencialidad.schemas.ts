import { z } from "zod";

export const CategoriaNotaConfidencialSchema = z.enum(
  [
    "CONSEJERIA_PASTORAL",
    "FAMILIAR",
    "SALUD_EMOCIONAL",
    "DISCIPLINA_RESTAURACION",
    "OTRA"
  ],
  {
    errorMap: () => ({
      message: "La categoría de la nota confidencial seleccionada no es válida."
    })
  }
);

export type CategoriaNotaConfidencialDto = z.infer<
  typeof CategoriaNotaConfidencialSchema
>;

export const CrearNotaConfidencialSchema = z.object({
  personaId: z
    .string({
      required_error:
        "Por favor, seleccioná la persona a la que corresponde esta nota confidencial."
    })
    .trim()
    .min(
      1,
      "Por favor, seleccioná la persona a la que corresponde esta nota confidencial."
    ),
  autorUsuarioId: z
    .string({
      required_error:
        "Se requiere identificar al pastor o anciano autor de la nota."
    })
    .trim()
    .min(1, "Se requiere identificar al pastor o anciano autor de la nota."),
  tituloResumen: z
    .string()
    .trim()
    .max(120, "El título resumen no puede superar los 120 caracteres.")
    .optional(),
  contenido: z
    .string({
      required_error: "Por favor, escribí el contenido de la nota pastoral."
    })
    .trim()
    .min(5, "El contenido de la nota debe tener al menos 5 caracteres.")
    .max(5000, "El contenido de la nota no puede superar los 5000 caracteres."),
  categoria: CategoriaNotaConfidencialSchema.optional().default(
    "CONSEJERIA_PASTORAL"
  ),
  fechaCreacion: z.coerce.date().optional()
});

export type CrearNotaConfidencialInput = z.infer<
  typeof CrearNotaConfidencialSchema
>;

export const CrearNotaConfidencialOutputSchema = z.object({
  notaId: z.string(),
  personaId: z.string(),
  autorUsuarioId: z.string(),
  categoria: CategoriaNotaConfidencialSchema,
  fechaCreacion: z.string(),
  auditoriaId: z.string(),
  mensaje: z.string()
});

export type CrearNotaConfidencialOutput = z.infer<
  typeof CrearNotaConfidencialOutputSchema
>;

export const CompartirNotaPastoralSchema = z.object({
  notaId: z
    .string({
      required_error: "Por favor, indicá la nota pastoral que querés compartir."
    })
    .trim()
    .min(1, "Por favor, indicá la nota pastoral que querés compartir."),
  actorUsuarioId: z
    .string({
      required_error: "Se requiere identificar al usuario que otorga el acceso."
    })
    .trim()
    .min(1, "Se requiere identificar al usuario que otorga el acceso."),
  destinatarioUsuarioId: z
    .string({
      required_error:
        "Por favor, seleccioná la persona con quien querés compartir la nota."
    })
    .trim()
    .min(
      1,
      "Por favor, seleccioná la persona con quien querés compartir la nota."
    ),
  motivo: z
    .string({
      required_error:
        "Por favor, indicá brevemente el motivo pastoral por el cual compartís esta nota."
    })
    .trim()
    .min(
      3,
      "Por favor, indicá un motivo pastoral breve (al menos 3 caracteres)."
    )
    .max(500, "El motivo no puede superar los 500 caracteres."),
  fecha: z.coerce.date().optional()
});

export type CompartirNotaPastoralInput = z.infer<
  typeof CompartirNotaPastoralSchema
>;

export const CompartirNotaPastoralOutputSchema = z.object({
  accesoId: z.string(),
  notaId: z.string(),
  destinatarioUsuarioId: z.string(),
  motivo: z.string(),
  fechaOtorgamiento: z.string(),
  activo: z.boolean(),
  auditoriaId: z.string(),
  mensaje: z.string()
});

export type CompartirNotaPastoralOutput = z.infer<
  typeof CompartirNotaPastoralOutputSchema
>;

export const RevocarAccesoNotaPastoralSchema = z.object({
  notaId: z
    .string({
      required_error:
        "Por favor, indicá la nota pastoral sobre la que querés revocar el acceso."
    })
    .trim()
    .min(
      1,
      "Por favor, indicá la nota pastoral sobre la que querés revocar el acceso."
    ),
  actorUsuarioId: z
    .string({
      required_error:
        "Se requiere identificar al usuario que revoca el acceso."
    })
    .trim()
    .min(1, "Se requiere identificar al usuario que revoca el acceso."),
  destinatarioUsuarioId: z
    .string({
      required_error:
        "Por favor, indicá el usuario al cual se le revocará el acceso."
    })
    .trim()
    .min(1, "Por favor, indicá el usuario al cual se le revocará el acceso."),
  motivo: z
    .string()
    .trim()
    .max(500, "El motivo de revocación no puede superar los 500 caracteres.")
    .optional()
    .nullable(),
  fecha: z.coerce.date().optional()
});

export type RevocarAccesoNotaPastoralInput = z.infer<
  typeof RevocarAccesoNotaPastoralSchema
>;

export const RevocarAccesoNotaPastoralOutputSchema = z.object({
  accesoId: z.string(),
  notaId: z.string(),
  destinatarioUsuarioId: z.string(),
  activo: z.boolean(),
  fechaRevocacion: z.string(),
  auditoriaId: z.string(),
  mensaje: z.string()
});

export type RevocarAccesoNotaPastoralOutput = z.infer<
  typeof RevocarAccesoNotaPastoralOutputSchema
>;

export const ConsultarNotasConfidencialesPersonaSchema = z.object({
  personaId: z
    .string({
      required_error: "Por favor, indicá la persona que deseás consultar."
    })
    .trim()
    .min(1, "Por favor, indicá la persona que deseás consultar."),
  solicitanteUsuarioId: z
    .string({
      required_error: "Se requiere identificar al usuario que realiza la consulta."
    })
    .trim()
    .min(1, "Se requiere identificar al usuario que realiza la consulta."),
  fechaConsulta: z.coerce.date().optional()
});

export type ConsultarNotasConfidencialesPersonaInput = z.infer<
  typeof ConsultarNotasConfidencialesPersonaSchema
>;

export const AccesoActivoNotaDtoSchema = z.object({
  accesoId: z.string(),
  destinatarioUsuarioId: z.string(),
  destinatarioEmail: z.string(),
  motivo: z.string(),
  fechaOtorgamiento: z.string()
});

export type AccesoActivoNotaDto = z.infer<typeof AccesoActivoNotaDtoSchema>;

export const NotaConfidencialVisibleSchema = z.object({
  notaId: z.string(),
  personaId: z.string(),
  personaNombreCompleto: z.string().optional(),
  autorUsuarioId: z.string(),
  autorEmail: z.string().optional(),
  categoria: CategoriaNotaConfidencialSchema,
  tituloResumen: z.string().nullable().optional(),
  contenido: z.string(),
  fechaCreacion: z.string(),
  esAutor: z.boolean(),
  accesosActivosCount: z.number().int().nonnegative(),
  accesosActivos: z.array(AccesoActivoNotaDtoSchema).optional()
});

export type NotaConfidencialVisibleDto = z.infer<
  typeof NotaConfidencialVisibleSchema
>;

export const ConsultarNotasConfidencialesPersonaOutputSchema = z.object({
  personaId: z.string(),
  notas: z.array(NotaConfidencialVisibleSchema)
});

export type ConsultarNotasConfidencialesPersonaOutput = z.infer<
  typeof ConsultarNotasConfidencialesPersonaOutputSchema
>;

export const ListarNotasConfidencialesUsuarioOutputSchema = z.object({
  misNotas: z.array(NotaConfidencialVisibleSchema),
  compartidasConmigo: z.array(NotaConfidencialVisibleSchema)
});

export type ListarNotasConfidencialesUsuarioOutput = z.infer<
  typeof ListarNotasConfidencialesUsuarioOutputSchema
>;

export const AuditoriaConfidencialItemSchema = z.object({
  id: z.string(),
  notaId: z.string(),
  tipoEvento: z.enum([
    "CREACION",
    "ACCESO_OTORGADO",
    "ACCESO_REVOCADO",
    "LECTURA_CONSULTADA"
  ]),
  actorUsuarioId: z.string(),
  actorEmail: z.string(),
  destinatarioUsuarioId: z.string().nullable(),
  destinatarioEmail: z.string().nullable(),
  fecha: z.string(),
  motivoOperacion: z.string().nullable()
});

export type AuditoriaConfidencialItemDto = z.infer<
  typeof AuditoriaConfidencialItemSchema
>;
