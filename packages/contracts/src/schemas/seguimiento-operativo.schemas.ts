import { z } from "zod";
import { EstadoPersonaSchema, TipoSeguimientoSchema } from "./persona.schemas";

export const CanalContactoOperativoSchema = z.enum(
  ["LLAMADA", "MENSAJE", "VISITA_PRESENCIAL", "OTRO"],
  {
    errorMap: () => ({
      message:
        "El canal de contacto debe ser Llamada, Mensaje, Visita presencial u Otro."
    })
  }
);

export type CanalContactoOperativoDto = z.infer<
  typeof CanalContactoOperativoSchema
>;

export const ListarBandejaSeguimientoSchema = z.object({
  actorUsuarioId: z
    .string({
      required_error: "Se requiere identificar al usuario que consulta la bandeja."
    })
    .trim()
    .min(1, "Se requiere identificar al usuario que consulta la bandeja."),
  ministerioId: z.string().trim().min(1).optional()
});

export type ListarBandejaSeguimientoInput = z.infer<
  typeof ListarBandejaSeguimientoSchema
>;

export const BandejaSeguimientoItemSchema = z.object({
  seguimientoId: z.string(),
  personaId: z.string(),
  personaNombreCompleto: z.string(),
  personaTelefono: z.string(),
  personaEstado: EstadoPersonaSchema,
  fechaVisita: z.string(),
  tipo: TipoSeguimientoSchema,
  notaPendiente: z.string(),
  fechaSeguimiento: z.string()
});

export type BandejaSeguimientoItemDto = z.infer<
  typeof BandejaSeguimientoItemSchema
>;

export const ListarBandejaSeguimientoOutputSchema = z.object({
  totalPendientes: z.number().int().nonnegative(),
  items: z.array(BandejaSeguimientoItemSchema)
});

export type ListarBandejaSeguimientoOutput = z.infer<
  typeof ListarBandejaSeguimientoOutputSchema
>;

export const RegistrarContactoOperativoSchema = z.object({
  personaId: z
    .string({
      required_error: "Por favor, seleccioná la persona con quien te contactaste."
    })
    .trim()
    .min(1, "Por favor, seleccioná la persona con quien te contactaste."),
  actorUsuarioId: z
    .string({
      required_error:
        "Se requiere identificar al usuario que registra el contacto."
    })
    .trim()
    .min(1, "Se requiere identificar al usuario que registra el contacto."),
  seguimientoPendienteId: z.string().trim().min(1).optional().nullable(),
  canalContacto: CanalContactoOperativoSchema.optional().default("LLAMADA"),
  nota: z
    .string({
      required_error:
        "Por favor, escribí una nota breve resumiendo el contacto realizado."
    })
    .trim()
    .min(
      3,
      "Por favor, escribí una nota breve (al menos 3 caracteres) sobre el contacto."
    )
    .max(1000, "La nota no puede superar los 1000 caracteres."),
  confirmarAsistenteRecurrente: z.boolean().optional().default(false),
  crearProximoSeguimiento: z.boolean().optional().default(false),
  notaProximoSeguimiento: z
    .string()
    .trim()
    .max(500, "La nota del próximo seguimiento no puede superar los 500 caracteres.")
    .optional()
    .nullable(),
  fechaContacto: z.coerce.date().optional()
});

export type RegistrarContactoOperativoInput = z.infer<
  typeof RegistrarContactoOperativoSchema
>;

export const RegistrarContactoOperativoOutputSchema = z.object({
  personaId: z.string(),
  personaNombreCompleto: z.string(),
  estadoAnterior: EstadoPersonaSchema,
  estadoActual: EstadoPersonaSchema,
  transicionoAAsistenteRecurrente: z.boolean(),
  contactoSeguimientoId: z.string(),
  tareaCerradaId: z.string().nullable(),
  proximoSeguimientoId: z.string().nullable(),
  mensaje: z.string()
});

export type RegistrarContactoOperativoOutput = z.infer<
  typeof RegistrarContactoOperativoOutputSchema
>;
