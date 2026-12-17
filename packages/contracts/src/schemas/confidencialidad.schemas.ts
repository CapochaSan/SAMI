import { z } from "zod";

export const CategoriaNotaConfidencialSchema = z.enum(
  [
    "ACOMPANAMIENTO",
    "MATRIMONIAL_FAMILIAR",
    "CRISIS_SALUD",
    "DISCIPLINA",
    "SEGUIMIENTO_PASTORAL"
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

export const TipoAlcanceComparticionSchema = z.enum([
  "INDIVIDUAL",
  "PERSONA",
  "LOTE_FILTRO",
  "PROCESO"
]);

export type TipoAlcanceComparticionDto = z.infer<
  typeof TipoAlcanceComparticionSchema
>;

export const EstadoProcesoPastoralSchema = z.enum(["EN_CURSO", "CONCLUIDO"]);

export type EstadoProcesoPastoralDto = z.infer<
  typeof EstadoProcesoPastoralSchema
>;

export const CrearNotaConfidencialSchema = z
  .object({
    personaId: z.string().trim().optional().default(""),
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
      "ACOMPANAMIENTO"
    ),
    procesoId: z.string().trim().optional().nullable(),
    fechaCreacion: z.coerce.date().optional()
  })
  .superRefine((data, ctx) => {
    const tienePersona = Boolean(data.personaId?.trim());
    const tieneProceso = Boolean(data.procesoId?.trim());
    if (!tienePersona && !tieneProceso) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["personaId"],
        message:
          "Por favor, seleccioná la persona o un proceso pastoral para esta nota."
      });
    }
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
  personaEdad: z.number().int().nullable().optional(),
  personaSexo: z.enum(["MASCULINO", "FEMENINO"]).nullable().optional(),
  personaMinisterios: z
    .array(
      z.object({
        ministerioId: z.string(),
        ministerioNombre: z.string()
      })
    )
    .optional(),
  autorUsuarioId: z.string(),
  autorEmail: z.string().optional(),
  autorNombre: z.string().optional(),
  categoria: CategoriaNotaConfidencialSchema,
  tituloResumen: z.string().nullable().optional(),
  contenido: z.string(),
  fechaCreacion: z.string(),
  archivada: z.boolean().default(false),
  fechaArchivado: z.string().nullable().default(null),
  esAutor: z.boolean(),
  accesosActivosCount: z.number().int().nonnegative(),
  accesosActivos: z.array(AccesoActivoNotaDtoSchema).optional(),
  requiereAceptacionConfidencialidad: z.boolean().optional(),
  reglaComparticionId: z.string().nullable().optional(),
  accesoIdDestinatario: z.string().nullable().optional(),
  procesoId: z.string().nullable().optional(),
  procesoTitulo: z.string().nullable().optional(),
  procesoEstado: EstadoProcesoPastoralSchema.nullable().optional()
});

export type NotaConfidencialVisibleDto = z.infer<
  typeof NotaConfidencialVisibleSchema
>;

export const ReglaComparticionResumenSchema = z.object({
  id: z.string(),
  autorUsuarioId: z.string(),
  autorEmail: z.string(),
  destinatarioUsuarioId: z.string(),
  destinatarioEmail: z.string(),
  destinatarioRol: z.string(),
  tipoAlcance: TipoAlcanceComparticionSchema,
  personaId: z.string().nullable(),
  ministerioId: z.string().nullable(),
  etiquetaResumen: z.string(),
  incluirFuturasNotas: z.boolean(),
  motivo: z.string(),
  activa: z.boolean(),
  cantidadNotas: z.number().int().nonnegative(),
  fechaCreacion: z.string(),
  fechaRevocacion: z.string().nullable(),
  fechaAceptacionConfidencialidad: z.string().nullable()
});

export type ReglaComparticionResumenDto = z.infer<
  typeof ReglaComparticionResumenSchema
>;

export const ConsultarNotasConfidencialesPersonaOutputSchema = z.object({
  personaId: z.string(),
  notas: z.array(NotaConfidencialVisibleSchema),
  archivadasCount: z.number().int().nonnegative().default(0),
  notasArchivadas: z.array(NotaConfidencialVisibleSchema).optional()
});

export type ConsultarNotasConfidencialesPersonaOutput = z.infer<
  typeof ConsultarNotasConfidencialesPersonaOutputSchema
>;

export const ListarNotasConfidencialesUsuarioOutputSchema = z.object({
  misNotas: z.array(NotaConfidencialVisibleSchema),
  compartidasConmigo: z.array(NotaConfidencialVisibleSchema),
  archivadas: z.array(NotaConfidencialVisibleSchema).default([]),
  reglasOtorgadas: z.array(ReglaComparticionResumenSchema).default([]),
  reglasRecibidas: z.array(ReglaComparticionResumenSchema).default([])
});

export type ListarNotasConfidencialesUsuarioOutput = z.infer<
  typeof ListarNotasConfidencialesUsuarioOutputSchema
>;

export const FiltrosConsejeriaQuerySchema = z.object({
  personaId: z.string().trim().optional(),
  ministerioId: z.string().trim().optional(),
  edadMin: z.coerce.number().int().min(0).max(120).optional(),
  edadMax: z.coerce.number().int().min(0).max(120).optional(),
  sexo: z.enum(["MASCULINO", "FEMENINO"]).optional(),
  fechaDesde: z.coerce.date().optional(),
  fechaHasta: z.coerce.date().optional(),
  categoria: CategoriaNotaConfidencialSchema.optional(),
  incluirArchivadas: z
    .union([z.boolean(), z.literal("true"), z.literal("false")])
    .optional()
    .transform((v) => v === true || v === "true")
});

export type FiltrosConsejeriaQueryDto = z.infer<
  typeof FiltrosConsejeriaQuerySchema
>;

export const CompartirLoteNotasConfidencialesSchema = z.object({
  notaIds: z
    .array(z.string().trim().min(1))
    .min(1, "Seleccioná al menos una nota confidencial para compartir.")
    .max(200, "Podés compartir hasta 200 notas por regla."),
  destinatarioUsuarioId: z
    .string({
      required_error:
        "Por favor, seleccioná el pastor, anciano o líder con quien querés compartir."
    })
    .trim()
    .min(
      1,
      "Por favor, seleccioná el pastor, anciano o líder con quien querés compartir."
    ),
  tipoAlcance: TipoAlcanceComparticionSchema.default("INDIVIDUAL"),
  personaId: z.string().trim().optional().nullable(),
  ministerioId: z.string().trim().optional().nullable(),
  etiquetaResumen: z
    .string({
      required_error:
        "Indicá una descripción breve del conjunto compartido."
    })
    .trim()
    .min(2)
    .max(160),
  incluirFuturasNotas: z.boolean().optional().default(false),
  motivo: z
    .string({
      required_error:
        "Por favor, indicá brevemente el motivo pastoral por el cual compartís estas notas."
    })
    .trim()
    .min(
      3,
      "Por favor, indicá un motivo pastoral breve (al menos 3 caracteres)."
    )
    .max(500, "El motivo no puede superar los 500 caracteres.")
});

export type CompartirLoteNotasConfidencialesDto = z.infer<
  typeof CompartirLoteNotasConfidencialesSchema
>;

export const RevocarReglaComparticionSchema = z.object({
  reglaId: z.string().trim().min(1),
  motivo: z.string().trim().max(500).optional().nullable()
});

export type RevocarReglaComparticionDto = z.infer<
  typeof RevocarReglaComparticionSchema
>;

export const AceptarConfidencialidadSchema = z
  .object({
    reglaComparticionId: z.string().trim().min(1).optional(),
    accesoId: z.string().trim().min(1).optional()
  })
  .superRefine((datos, ctx) => {
    if (!datos.reglaComparticionId && !datos.accesoId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Indicá la compartición o acceso sobre el cual aceptás el secreto pastoral."
      });
    }
  });

export type AceptarConfidencialidadDto = z.infer<
  typeof AceptarConfidencialidadSchema
>;

export const ArchivarNotasLoteSchema = z.object({
  notaIds: z
    .array(z.string().trim().min(1))
    .min(1, "Seleccioná al menos una nota.")
    .max(200),
  archivar: z.boolean()
});

export type ArchivarNotasLoteDto = z.infer<typeof ArchivarNotasLoteSchema>;

export const AuditoriaConfidencialItemSchema = z.object({
  id: z.string(),
  notaId: z.string(),
  tipoEvento: z.enum([
    "CREACION",
    "ACCESO_OTORGADO",
    "ACCESO_REVOCADO",
    "LECTURA_CONSULTADA",
    "NOTA_ARCHIVADA",
    "NOTA_DESARCHIVADA",
    "CONFIDENCIALIDAD_ACEPTADA",
    "NOTA_EDITADA",
    "NOTA_ELIMINADA"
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

export const EditarNotaConfidencialSchema = z.object({
  tituloResumen: z
    .union([z.string().trim().max(120), z.literal(""), z.null()])
    .optional()
    .transform((v) => (v === "" ? null : v)),
  contenido: z
    .string({
      required_error: "Por favor, escribí el contenido de la nota pastoral."
    })
    .trim()
    .min(5, "El contenido de la nota debe tener al menos 5 caracteres.")
    .max(5000, "El contenido de la nota no puede superar los 5000 caracteres."),
  categoria: CategoriaNotaConfidencialSchema.optional(),
  procesoId: z.string().trim().optional().nullable()
});

export type EditarNotaConfidencialDto = z.infer<
  typeof EditarNotaConfidencialSchema
>;

export const CrearProcesoPastoralSchema = z.object({
  titulo: z
    .string({ required_error: "Ingresá un título para el proceso pastoral." })
    .trim()
    .min(2, "El título debe tener al menos 2 caracteres.")
    .max(180, "El título no puede superar los 180 caracteres."),
  participantesIds: z
    .array(z.string().trim().min(1))
    .min(1, "Seleccioná al menos una persona participante.")
    .max(30),
  fechaInicio: z
    .union([z.string().trim().min(1), z.literal(""), z.null()])
    .optional()
    .transform((v) => (v === "" ? null : v)),
  fechaFin: z
    .union([z.string().trim().min(1), z.literal(""), z.null()])
    .optional()
    .transform((v) => (v === "" ? null : v))
});

export type CrearProcesoPastoralDto = z.infer<
  typeof CrearProcesoPastoralSchema
>;

export const ActualizarProcesoPastoralSchema = z.object({
  titulo: z
    .string()
    .trim()
    .min(2, "El título debe tener al menos 2 caracteres.")
    .max(180, "El título no puede superar los 180 caracteres.")
    .optional(),
  participantesIds: z
    .array(z.string().trim().min(1))
    .min(1, "El proceso debe tener al menos una persona participante.")
    .max(30)
    .optional(),
  fechaInicio: z
    .union([z.string().trim().min(1), z.literal(""), z.null()])
    .optional()
    .transform((v) => (v === "" ? null : v)),
  fechaFin: z
    .union([z.string().trim().min(1), z.literal(""), z.null()])
    .optional()
    .transform((v) => (v === "" ? null : v))
});

export type ActualizarProcesoPastoralDto = z.infer<
  typeof ActualizarProcesoPastoralSchema
>;

export const ConcluirProcesoPastoralSchema = z.object({
  conclusion: z
    .union([z.string().trim().max(3000), z.literal(""), z.null()])
    .optional()
    .transform((v) => (v === "" ? null : v))
});

export type ConcluirProcesoPastoralDto = z.infer<
  typeof ConcluirProcesoPastoralSchema
>;

export const ProcesoPastoralResumenSchema = z.object({
  id: z.string(),
  titulo: z.string(),
  estado: EstadoProcesoPastoralSchema,
  conclusion: z.string().nullable(),
  fechaInicio: z.string().nullable().optional(),
  fechaFin: z.string().nullable().optional(),
  fechaConclusion: z.string().nullable(),
  autorUsuarioId: z.string(),
  autorNombre: z.string().optional(),
  esAutor: z.boolean(),
  participantes: z.array(
    z.object({
      personaId: z.string(),
      nombreCompleto: z.string()
    })
  ),
  totalNotas: z.number().int().nonnegative(),
  creadoEn: z.string(),
  actualizadoEn: z.string()
});

export type ProcesoPastoralResumenDto = z.infer<
  typeof ProcesoPastoralResumenSchema
>;
