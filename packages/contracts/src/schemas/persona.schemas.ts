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
  telefono: TelefonoInputSchema.optional(),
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
        "La etapa espiritual intermedia debe ser Asistente Recurrente o En Discipulado."
    })
  }),
  nota: z
    .string()
    .trim()
    .max(500, "La nota pastoral no puede superar los 500 caracteres.")
    .optional()
});

export type AvanzarEtapaPersonaDto = z.infer<typeof AvanzarEtapaPersonaSchema>;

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
  edadMax: z.coerce.number().int().min(0).max(120).optional()
});

export type FiltrosPersonaQueryDto = z.infer<typeof FiltrosPersonaQuerySchema>;
