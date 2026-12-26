import { z } from "zod";
import { sanitizePhone } from "../utils/phone";

export const EstadoPersonaSchema = z.enum(
  [
    "VISITANTE_NUEVO",
    "ASISTENTE_RECURRENTE",
    "EN_DISCIPULADO",
    "MIEMBRO_BAUTIZADO",
    "INACTIVO",
    "TRASLADADO",
    "FALLECIDO"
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
  "REACTIVACION",
  "ACTUALIZACION_DATOS"
]);

export type TipoSeguimientoDto = z.infer<typeof TipoSeguimientoSchema>;

export const SexoSchema = z.enum(["MASCULINO", "FEMENINO"], {
  errorMap: () => ({
    message: "El sexo seleccionado debe ser Masculino o Femenino."
  })
});

export type SexoDto = z.infer<typeof SexoSchema>;

export const EstadoCivilSchema = z.enum(
  ["SOLTERO", "CASADO", "VIUDO", "DIVORCIADO", "UNION_DE_HECHO"],
  {
    errorMap: () => ({
      message: "El estado civil seleccionado no es válido."
    })
  }
);

export type EstadoCivilDto = z.infer<typeof EstadoCivilSchema>;

export const RolFamiliarSchema = z.enum(
  ["PADRE", "MADRE", "ESPOSO", "ESPOSA", "HIJO", "INTEGRANTE"],
  {
    errorMap: () => ({
      message:
        "El rol familiar debe ser Padre, Madre, Esposo, Esposa, Hijo/a o Integrante."
    })
  }
);

export type RolFamiliarDto = z.infer<typeof RolFamiliarSchema>;

const TelefonoInputSchema = z.preprocess(
  (val) => {
    if (typeof val === "number") return sanitizePhone(val) ?? "";
    if (typeof val === "string") {
      const sanitized = sanitizePhone(val);
      return sanitized ?? val.trim();
    }
    return val;
  },
  z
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
    )
    .transform((val) => sanitizePhone(val) ?? val)
);

const TelefonoOpcionalInputSchema = z
  .preprocess((val) => {
    if (val === undefined) return undefined;
    if (val === null || val === "") return null;
    if (typeof val === "number") return sanitizePhone(val);
    if (typeof val === "string") {
      const trimmed = val.trim();
      if (!trimmed) return null;
      return sanitizePhone(trimmed) ?? trimmed;
    }
    return val;
  }, z.union([z.null(), z.literal(""), TelefonoInputSchema]).optional())
  .transform((val) => (val && val.length > 0 ? sanitizePhone(val) : null));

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
  telefono: TelefonoOpcionalInputSchema,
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

/**
 * Edición de datos personales de la ficha de Persona con trazabilidad RN-04.
 */
export const ActualizarPersonaSchema = z.object({
  nombre: z
    .string()
    .trim()
    .min(1, "Por favor, ingresá el nombre.")
    .max(100, "El nombre no puede superar los 100 caracteres.")
    .optional(),
  apellido: z
    .string()
    .trim()
    .min(1, "Por favor, ingresá el apellido.")
    .max(100, "El apellido no puede superar los 100 caracteres.")
    .optional(),
  dni: z
    .union([z.null(), z.literal(""), z.string().trim()])
    .optional()
    .transform((val) => {
      if (val === undefined) return undefined;
      if (val === null || val === "") return null;
      const digits = val.replace(/\D/g, "");
      return digits.length > 0 ? digits : null;
    })
    .refine(
      (val) =>
        val === undefined ||
        val === null ||
        (val.length >= 6 && val.length <= 12),
      { message: "El DNI debe tener entre 6 y 12 dígitos." }
    ),
  telefono: TelefonoOpcionalInputSchema,
  email: EmailOpcionalInputSchema,
  fechaNacimiento: z
    .union([
      z.null(),
      z.literal(""),
      z.coerce.date({
        errorMap: () => ({
          message: "La fecha de nacimiento ingresada no es válida."
        })
      })
    ])
    .optional()
    .transform((v) => (v === "" ? null : v)),
  sexo: z
    .union([z.null(), z.literal(""), SexoSchema])
    .optional()
    .transform((v) => (v === "" ? null : v)),
  estadoCivil: z
    .union([z.null(), z.literal(""), EstadoCivilSchema])
    .optional()
    .transform((v) => (v === "" ? null : v)),
  barrioZona: z
    .union([
      z
        .string()
        .trim()
        .max(120, "El barrio o zona no puede superar los 120 caracteres."),
      z.literal(""),
      z.null()
    ])
    .optional()
    .transform((v) => (v === "" ? null : v)),
  domicilio: z
    .union([
      z
        .string()
        .trim()
        .max(255, "El domicilio no puede superar los 255 caracteres."),
      z.literal(""),
      z.null()
    ])
    .optional()
    .transform((v) => (v === "" ? null : v)),
  tutorNombre: z
    .union([
      z
        .string()
        .trim()
        .max(200, "El nombre del tutor no puede superar los 200 caracteres."),
      z.literal(""),
      z.null()
    ])
    .optional()
    .transform((v) => (v === "" ? null : v)),
  telefonoEmergencia: z
    .union([
      z
        .string()
        .trim()
        .max(50, "El teléfono de emergencia no puede superar los 50 caracteres."),
      z.literal(""),
      z.null()
    ])
    .optional()
    .transform((v) => (v && v.length > 0 ? sanitizePhone(v) : null)),
  discipuladorId: z
    .union([z.string().trim().min(1), z.literal(""), z.null()])
    .optional()
    .transform((v) => (v === "" ? null : v)),
  fechaVisita: z
    .union([
      z.null(),
      z.literal(""),
      z.coerce.date({
        errorMap: () => ({
          message: "La fecha de primera visita ingresada no es válida."
        })
      })
    ])
    .optional()
    .transform((v) => (v === "" ? null : v)),
  fechaBautismo: z
    .union([
      z.null(),
      z.literal(""),
      z.coerce.date({
        errorMap: () => ({
          message: "La fecha de bautismo ingresada no es válida."
        })
      })
    ])
    .optional()
    .transform((v) => (v === "" ? null : v)),
  iglesiaOrigen: z
    .union([
      z
        .string()
        .trim()
        .max(150, "El nombre de la iglesia no puede superar los 150 caracteres."),
      z.literal(""),
      z.null()
    ])
    .optional()
    .transform((v) => (v === "" ? null : v)),
  nota: z
    .string()
    .trim()
    .max(500, "La nota no puede superar los 500 caracteres.")
    .optional()
});

export type ActualizarPersonaDto = z.infer<typeof ActualizarPersonaSchema>;

export const AvanzarEtapaPersonaSchema = z.object({
  destino: z.enum(["ASISTENTE_RECURRENTE", "EN_DISCIPULADO"], {
    errorMap: () => ({
      message:
        "La etapa de integración debe ser Asistente Recurrente o En Discipulado."
    })
  }),
  nota: z
    .string()
    .trim()
    .max(500, "La nota pastoral no puede superar los 500 caracteres.")
    .optional()
});

export type AvanzarEtapaPersonaDto = z.infer<typeof AvanzarEtapaPersonaSchema>;

export const CambiarEstadoPersonaSchema = z.object({
  destino: EstadoPersonaSchema,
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
  tipoIncorporacion: z
    .enum(["BAUTISMO_LOCAL", "TRASLADO_CERTIFICADO"])
    .optional(),
  fechaBautismo: z
    .union([
      z.null(),
      z.literal(""),
      z.coerce.date({
        errorMap: () => ({
          message: "La fecha de bautismo ingresada no es válida."
        })
      })
    ])
    .optional()
    .transform((v) => (v === "" ? null : v)),
  iglesiaOrigen: z
    .union([
      z.string().trim().max(150),
      z.literal(""),
      z.null()
    ])
    .optional()
    .transform((v) => (v === "" ? null : v))
});

export type CambiarEstadoPersonaDto = z.infer<typeof CambiarEstadoPersonaSchema>;

export const ActualizarDisciplinaPersonaSchema = z
  .object({
    enDisciplina: z.boolean(),
    motivoDisciplina: z
      .union([z.string().trim().max(1000), z.literal(""), z.null()])
      .optional()
      .transform((v) => (v === "" ? null : v)),
    fechaInicioDisciplina: z
      .union([z.null(), z.literal(""), z.coerce.date()])
      .optional()
      .transform((v) => (v === "" ? null : v)),
    cerrarAsignacionesActivas: z.boolean().optional().default(false),
    /**
     * Qué hacer con las asignaciones de SERVICIO (Siervo/Encargado en ministerios, Encargado en células)
     * al activar la disciplina. Nunca afecta roles de Asistente.
     */
    accionServicio: z
      .enum(["NINGUNA", "SUSPENDER", "FINALIZAR"])
      .optional()
      .default("NINGUNA"),
    /** Nota pastoral obligatoria al levantar la disciplina. */
    notaLevantamiento: z
      .union([z.string().trim().max(1000), z.literal(""), z.null()])
      .optional()
      .transform((v) => (v === "" ? null : v)),
    /** Al levantar: restaura el servicio suspendido por disciplina. */
    restaurarServicios: z.boolean().optional().default(true)
  })
  .superRefine((datos, ctx) => {
    if (
      datos.enDisciplina &&
      (!datos.motivoDisciplina || datos.motivoDisciplina.trim().length < 5)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["motivoDisciplina"],
        message:
          "Para activar la situación de disciplina debés indicar un motivo pastoral (mínimo 5 caracteres)."
      });
    }
    if (
      !datos.enDisciplina &&
      (!datos.notaLevantamiento || datos.notaLevantamiento.trim().length < 5)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["notaLevantamiento"],
        message:
          "Para levantar la disciplina debés registrar una nota de restauración (mínimo 5 caracteres)."
      });
    }
  });

export type ActualizarDisciplinaPersonaDto = z.infer<
  typeof ActualizarDisciplinaPersonaSchema
>;

export const RegistrarSeguimientoOperativoPersonaSchema = z.object({
  tipo: TipoSeguimientoSchema.optional().default("CONTACTO_PASTORAL"),
  nota: z
    .string({
      required_error: "Por favor, escribí la nota del seguimiento operativo."
    })
    .trim()
    .min(3, "La nota debe tener al menos 3 caracteres.")
    .max(1000, "La nota no puede superar los 1000 caracteres.")
});

export type RegistrarSeguimientoOperativoPersonaDto = z.infer<
  typeof RegistrarSeguimientoOperativoPersonaSchema
>;

export const GestionarFamiliaSchema = z.discriminatedUnion("accion", [
  z.object({
    accion: z.literal("CREAR_GRUPO"),
    apellidoFamilia: z
      .string({
        required_error: "Por favor, ingresá el apellido o nombre de la familia."
      })
      .trim()
      .min(2, "El apellido de la familia debe tener al menos 2 caracteres.")
      .max(120, "El apellido de la familia no puede superar los 120 caracteres."),
    rolInicial: RolFamiliarSchema.default("INTEGRANTE"),
    notas: z.string().trim().max(500).optional().nullable()
  }),
  z.object({
    accion: z.literal("RENOMBRAR_GRUPO"),
    grupoFamiliarId: z.string().trim().min(1),
    apellidoFamilia: z
      .string({
        required_error: "Por favor, ingresá el apellido o nombre de la familia."
      })
      .trim()
      .min(2, "El apellido de la familia debe tener al menos 2 caracteres.")
      .max(120),
    notas: z.string().trim().max(500).optional().nullable()
  }),
  z.object({
    accion: z.literal("AGREGAR_INTEGRANTE"),
    grupoFamiliarId: z.string().trim().min(1),
    personaVinculadaId: z
      .string({
        required_error: "Por favor, seleccioná la persona que querés vincular."
      })
      .trim()
      .min(1, "Por favor, seleccioná la persona que querés vincular."),
    rolFamiliar: RolFamiliarSchema
  }),
  z.object({
    accion: z.literal("AGREGAR_INTEGRANTES_MASIVO"),
    grupoFamiliarId: z.string().trim().min(1),
    integrantes: z
      .array(
        z.object({
          personaId: z.string().trim().min(1),
          rolFamiliar: RolFamiliarSchema.default("INTEGRANTE")
        })
      )
      .min(1, "Seleccioná al menos una persona para sumar a la familia.")
      .max(50, "Podés sumar hasta 50 integrantes por operación."),
    moverSiEstabaEnOtraFamilia: z.boolean().optional().default(false)
  }),
  z.object({
    accion: z.literal("ACTUALIZAR_ROL"),
    grupoFamiliarId: z.string().trim().min(1),
    personaVinculadaId: z.string().trim().min(1),
    rolFamiliar: RolFamiliarSchema
  }),
  z.object({
    accion: z.literal("QUITAR_INTEGRANTE"),
    grupoFamiliarId: z.string().trim().min(1),
    personaVinculadaId: z.string().trim().min(1)
  })
]);

export type GestionarFamiliaDto = z.infer<typeof GestionarFamiliaSchema>;

export const IntegranteFamiliaInputSchema = z.object({
  personaId: z.string().trim().min(1),
  rolFamiliar: RolFamiliarSchema.default("INTEGRANTE")
});

export const CrearFamiliaDirectaSchema = z.object({
  apellidoFamilia: z
    .string({
      required_error: "Por favor, ingresá el apellido o nombre de la familia."
    })
    .trim()
    .min(2, "El nombre de la familia debe tener al menos 2 caracteres.")
    .max(120, "El nombre de la familia no puede superar los 120 caracteres."),
  notas: z.string().trim().max(500).optional().nullable(),
  integrantes: z
    .array(IntegranteFamiliaInputSchema)
    .max(50, "Podés sumar hasta 50 integrantes por operación.")
    .optional()
    .default([]),
  moverSiEstabaEnOtraFamilia: z.boolean().optional().default(false)
});

export type CrearFamiliaDirectaDto = z.infer<typeof CrearFamiliaDirectaSchema>;

export const ActualizarFamiliaSchema = z.object({
  apellidoFamilia: z
    .string({
      required_error: "Por favor, ingresá el apellido o nombre de la familia."
    })
    .trim()
    .min(2, "El nombre de la familia debe tener al menos 2 caracteres.")
    .max(120, "El nombre de la familia no puede superar los 120 caracteres."),
  notas: z.string().trim().max(500).optional().nullable()
});

export type ActualizarFamiliaDto = z.infer<typeof ActualizarFamiliaSchema>;

export const AgregarIntegrantesFamiliaSchema = z.object({
  integrantes: z
    .array(IntegranteFamiliaInputSchema)
    .min(1, "Seleccioná al menos una persona para sumar a la familia.")
    .max(50, "Podés sumar hasta 50 integrantes por operación."),
  moverSiEstabaEnOtraFamilia: z.boolean().optional().default(false)
});

export type AgregarIntegrantesFamiliaDto = z.infer<
  typeof AgregarIntegrantesFamiliaSchema
>;

export const ActualizarRolIntegranteFamiliaSchema = z.object({
  rolFamiliar: RolFamiliarSchema
});

export type ActualizarRolIntegranteFamiliaDto = z.infer<
  typeof ActualizarRolIntegranteFamiliaSchema
>;

export interface IntegranteFamiliaDetalleDto {
  personaId: string;
  nombreCompleto: string;
  telefono: string;
  estado: EstadoPersonaDto;
  edad: number | null;
  sexo: SexoDto | null;
  rolFamiliar: RolFamiliarDto;
  fechaVinculacion: string;
}

export interface GrupoFamiliarDetalleDto {
  id: string;
  apellidoFamilia: string;
  notas: string | null;
  integrantes: IntegranteFamiliaDetalleDto[];
}

export const FiltrosPersonaQuerySchema = z.object({
  estado: EstadoPersonaSchema.optional(),
  q: z.string().trim().optional(),
  sexo: SexoSchema.optional(),
  edadMin: z.coerce.number().int().min(0).max(120).optional(),
  edadMax: z.coerce.number().int().min(0).max(120).optional(),
  filtroServicio: z.enum(["SIRVIENDO", "SIN_SERVICIO"]).optional(),
  sinDiscipulador: z
    .union([z.boolean(), z.literal("true"), z.literal("false")])
    .optional()
    .transform((v) => v === true || v === "true")
});

export type FiltrosPersonaQueryDto = z.infer<typeof FiltrosPersonaQuerySchema>;

export const FilaImportacionPersonaSchema = z.object({
  nombre: z
    .string({ required_error: "El nombre es obligatorio." })
    .trim()
    .min(1, "El nombre es obligatorio.")
    .max(100, "El nombre no puede superar los 100 caracteres."),
  apellido: z
    .string({ required_error: "El apellido es obligatorio." })
    .trim()
    .min(1, "El apellido es obligatorio.")
    .max(100, "El apellido no puede superar los 100 caracteres."),
  telefono: TelefonoOpcionalInputSchema,
  email: EmailOpcionalInputSchema,
  fechaNacimiento: z
    .union([
      z.null(),
      z.literal(""),
      z.coerce.date({
        errorMap: () => ({
          message: "La fecha de nacimiento no es válida."
        })
      })
    ])
    .optional()
    .transform((v) => (v === "" || v === undefined ? null : v)),
  sexo: z
    .union([z.null(), z.literal(""), SexoSchema])
    .optional()
    .transform((v) => (v === "" || v === undefined ? null : v)),
  estadoCivil: z
    .union([z.null(), z.literal(""), EstadoCivilSchema])
    .optional()
    .transform((v) => (v === "" || v === undefined ? null : v)),
  estado: z
    .union([z.null(), z.literal(""), EstadoPersonaSchema])
    .optional()
    .transform((v) => (v === "" || v === undefined ? null : v)),
  fechaVisita: z
    .union([
      z.null(),
      z.literal(""),
      z.coerce.date({
        errorMap: () => ({
          message: "La fecha de visita no es válida."
        })
      })
    ])
    .optional()
    .transform((v) => (v === "" || v === undefined ? null : v)),
  fechaBautismo: z
    .union([
      z.null(),
      z.literal(""),
      z.coerce.date({
        errorMap: () => ({
          message: "La fecha de bautismo no es válida."
        })
      })
    ])
    .optional()
    .transform((v) => (v === "" || v === undefined ? null : v)),
  iglesiaOrigen: z
    .union([z.null(), z.literal(""), z.string().trim().max(150)])
    .optional()
    .transform((v) => (v && v.length > 0 ? v : null)),
  nota: z
    .union([z.null(), z.literal(""), z.string().trim().max(500)])
    .optional()
    .transform((v) => (v && v.length > 0 ? v : null))
});

export type FilaImportacionPersonaDto = z.infer<
  typeof FilaImportacionPersonaSchema
>;

export const ImportarPersonasLoteSchema = z.object({
  estadoPorDefecto: z
    .enum([
      "VISITANTE_NUEVO",
      "ASISTENTE_RECURRENTE",
      "EN_DISCIPULADO",
      "MIEMBRO_BAUTIZADO"
    ])
    .default("VISITANTE_NUEVO"),
  politicaDuplicados: z
    .enum(["OMITIR", "ACTUALIZAR_FALTANTES"])
    .default("OMITIR"),
  ministerioId: z
    .union([z.null(), z.literal(""), z.string().trim().min(1)])
    .optional()
    .transform((v) => (v && v.length > 0 ? v : null)),
  rolEnMinisterio: z
    .enum(["TITULAR_LIDER", "SERVIDOR_COLABORADOR", "ASISTENTE_MINISTERIO"])
    .default("ASISTENTE_MINISTERIO"),
  filas: z
    .array(FilaImportacionPersonaSchema)
    .min(1, "Agregá al menos una fila válida para importar.")
    .max(500, "Por rendimiento, podés importar hasta 500 personas por lote.")
});

export type ImportarPersonasLoteDto = z.infer<
  typeof ImportarPersonasLoteSchema
>;

export interface ResultadoFilaImportacionDto {
  indice: number;
  nombreCompleto: string;
  estado: "CREADO" | "ACTUALIZADO" | "OMITIDO" | "ERROR";
  detalle: string;
  personaId?: string;
}

export interface ImportarPersonasLoteOutput {
  totalProcesadas: number;
  creadas: number;
  actualizadas: number;
  omitidas: number;
  conError: number;
  asignadasAMinisterio: number;
  mensaje: string;
  resultados: ResultadoFilaImportacionDto[];
}
