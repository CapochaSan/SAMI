import { z } from "zod";
import { EnlaceRutaInternaSeguraSchema } from "./notificaciones-usuario.schemas";
import type { MiProximoTurnoItemDto } from "./turnos-y-ausencias.schemas";

const REGEX_URL_HTTPS_SEGURA =
  /^https:\/\/([a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)*)(?::\d{1,5})?(?:[/?#][^\s\u0000-\u001F\u007F]*)?$/i;

export function validarUrlHttpsSegura(url: string): boolean {
  if (typeof url !== "string") return false;
  const trimmed = url.trim();
  if (!trimmed || /[\u0000-\u001F\u007F\s]/.test(trimmed)) return false;
  return REGEX_URL_HTTPS_SEGURA.test(trimmed);
}

export const UrlHttpsSeguraSchema = z
  .string()
  .trim()
  .max(500, "El enlace no puede superar los 500 caracteres.")
  .refine(
    (v) => v === "" || validarUrlHttpsSegura(v),
    "El enlace externo debe comenzar con https:// y ser una URL válida."
  );

export const HorarioHabitualIglesiaSchema = z.object({
  dia: z
    .string()
    .trim()
    .min(1, "Ingresá el día de reunión.")
    .max(40, "El día no puede superar los 40 caracteres."),
  horario: z
    .string()
    .trim()
    .min(1, "Ingresá el horario.")
    .max(40, "El horario no puede superar los 40 caracteres."),
  titulo: z
    .string()
    .trim()
    .min(1, "Ingresá el nombre de la reunión.")
    .max(100, "El nombre no puede superar los 100 caracteres."),
  lugar: z
    .string()
    .trim()
    .max(120, "El lugar no puede superar los 120 caracteres.")
    .nullable()
    .optional()
});

export type HorarioHabitualIglesiaDto = z.infer<
  typeof HorarioHabitualIglesiaSchema
>;

export const InfoPortalIglesiaSchema = z.object({
  direccion: z
    .string()
    .trim()
    .max(240, "La dirección no puede superar los 240 caracteres.")
    .nullable()
    .optional(),
  mapaUrl: z
    .string()
    .trim()
    .max(500, "El enlace del mapa no puede superar los 500 caracteres.")
    .refine(
      (v) => v === "" || validarUrlHttpsSegura(v),
      "El enlace de Google Maps debe ser una URL válida que comience con https://."
    )
    .nullable()
    .optional(),
  horariosHabituales: z.array(HorarioHabitualIglesiaSchema).max(20).default([]),
  cronogramasPortalIds: z.array(z.string().uuid()).max(30).default([])
});

export type InfoPortalIglesiaDto = z.infer<typeof InfoPortalIglesiaSchema>;

// ==================== ANUNCIOS (IMÁGENES WEB/MOBILE + CTA) ====================

export const CtaTipoAnuncioSchema = z.enum([
  "NINGUNO",
  "LINK_EXTERNO",
  "WHATSAPP",
  "RUTA_INTERNA"
]);
export type CtaTipoAnuncioDto = z.infer<typeof CtaTipoAnuncioSchema>;

const AnuncioIglesiaBaseSchema = z.object({
  titulo: z
    .string()
    .trim()
    .min(1, "Ingresá un título para el anuncio.")
    .max(140, "El título no puede superar los 140 caracteres."),
  cuerpo: z
    .string()
    .trim()
    .min(1, "Ingresá el mensaje del anuncio.")
    .max(1000, "El mensaje no puede superar los 1000 caracteres."),
  fijado: z.boolean().optional().default(false),
  visible: z.boolean().optional().default(true),
  expiraEn: z
    .string()
    .trim()
    .nullable()
    .optional()
    .refine(
      (v) => !v || !Number.isNaN(Date.parse(v)),
      "La fecha de expiración no es válida."
    ),
  enlaceRuta: z
    .string()
    .trim()
    .max(255)
    .nullable()
    .optional()
    .refine(
      (v) => !v || EnlaceRutaInternaSeguraSchema.safeParse(v).success,
      "El enlace interno debe comenzar con '/' y no apuntar a rutas restringidas."
    ),
  ministerioId: z.string().uuid().nullable().optional(),
  mostrarEnPortalMiembros: z.boolean().optional().default(true),
  ctaTipo: CtaTipoAnuncioSchema.optional().default("NINGUNO"),
  ctaTexto: z
    .string()
    .trim()
    .max(60, "El texto del botón no puede superar los 60 caracteres.")
    .nullable()
    .optional(),
  ctaUrl: z
    .string()
    .trim()
    .max(500, "El enlace del botón no puede superar los 500 caracteres.")
    .nullable()
    .optional()
});

function validarCtaSuperRefine(
  data: { ctaTipo?: CtaTipoAnuncioDto; ctaUrl?: string | null },
  ctx: z.RefinementCtx
): void {
  const tipo = data.ctaTipo ?? "NINGUNO";
  const url = data.ctaUrl?.trim() ?? "";

  if (tipo === "NINGUNO" || !url) {
    if (tipo !== "NINGUNO" && !url) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["ctaUrl"],
        message: "Ingresá el enlace o número para el botón de acción."
      });
    }
    return;
  }

  if (tipo === "LINK_EXTERNO") {
    if (!validarUrlHttpsSegura(url)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["ctaUrl"],
        message: "El enlace externo debe comenzar con https:// y ser válido."
      });
    }
    return;
  }

  if (tipo === "RUTA_INTERNA") {
    if (!EnlaceRutaInternaSeguraSchema.safeParse(url).success) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["ctaUrl"],
        message:
          "La ruta interna debe comenzar con '/' y no apuntar a secciones restringidas."
      });
    }
    return;
  }

  if (tipo === "WHATSAPP") {
    const esWaHttps = /^https:\/\/(wa\.me|api\.whatsapp\.com)\//i.test(url);
    const digitos = url.replace(/\D/g, "");
    if (!esWaHttps && digitos.length < 8) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["ctaUrl"],
        message:
          "Ingresá un número de WhatsApp válido (con código de país o área) o un enlace https://wa.me/..."
      });
    }
  }
}

export const CrearAnuncioIglesiaSchema =
  AnuncioIglesiaBaseSchema.superRefine(validarCtaSuperRefine);

export type CrearAnuncioIglesiaDto = z.infer<typeof CrearAnuncioIglesiaSchema>;

export const ActualizarAnuncioIglesiaSchema =
  AnuncioIglesiaBaseSchema.partial().superRefine((data, ctx) => {
    if (data.ctaTipo !== undefined) {
      validarCtaSuperRefine(data, ctx);
    }
  });

export type ActualizarAnuncioIglesiaDto = z.infer<
  typeof ActualizarAnuncioIglesiaSchema
>;

export interface AnuncioIglesiaDto {
  id: string;
  iglesiaId: string;
  ministerioId: string | null;
  ministerioNombre?: string | null;
  mostrarEnPortalMiembros: boolean;
  titulo: string;
  cuerpo: string;
  fijado: boolean;
  visible: boolean;
  expiraEn: string | null;
  enlaceRuta: string | null;
  imagenWebUrl: string | null;
  imagenMobileUrl: string | null;
  ctaTipo: CtaTipoAnuncioDto;
  ctaTexto: string | null;
  ctaUrl: string | null;
  createdAt: string;
  updatedAt: string;
}

// ==================== CONTACTOS VINCULADOS A PERSONA ====================

export const CrearContactoIglesiaSchema = z.object({
  area: z
    .string()
    .trim()
    .min(1, "Ingresá el área o ministerio de contacto.")
    .max(80, "El área no puede superar los 80 caracteres."),
  nombre: z
    .string()
    .trim()
    .max(100, "El nombre no puede superar los 100 caracteres.")
    .nullable()
    .optional(),
  telefono: z
    .string()
    .trim()
    .max(40, "El teléfono no puede superar los 40 caracteres.")
    .nullable()
    .optional(),
  whatsapp: z
    .string()
    .trim()
    .max(40, "El WhatsApp no puede superar los 40 caracteres.")
    .nullable()
    .optional(),
  email: z
    .string()
    .trim()
    .max(120, "El correo no puede superar los 120 caracteres.")
    .refine(
      (v) => v === "" || z.string().email().safeParse(v).success,
      "Ingresá un correo electrónico válido."
    )
    .nullable()
    .optional(),
  descripcion: z
    .string()
    .trim()
    .max(200, "La descripción no puede superar los 200 caracteres.")
    .nullable()
    .optional(),
  orden: z.number().int().min(0).max(9999).optional().default(0),
  visible: z.boolean().optional().default(true),
  personaId: z.string().uuid().nullable().optional(),
  sincronizarConPersona: z.boolean().optional().default(true)
});

export type CrearContactoIglesiaDto = z.infer<
  typeof CrearContactoIglesiaSchema
>;

export const ActualizarContactoIglesiaSchema =
  CrearContactoIglesiaSchema.partial();

export type ActualizarContactoIglesiaDto = z.infer<
  typeof ActualizarContactoIglesiaSchema
>;

export interface ContactoIglesiaDto {
  id: string;
  iglesiaId: string;
  area: string;
  nombre: string | null;
  telefono: string | null;
  whatsapp: string | null;
  email: string | null;
  descripcion: string | null;
  orden: number;
  visible: boolean;
  personaId: string | null;
  sincronizarConPersona: boolean;
  personaNombreCompleto?: string | null;
  sincronizadoEfectivo?: boolean;
  requiereRevision?: boolean;
  createdAt: string;
  updatedAt: string;
}

// ==================== HORARIOS SINCRONIZADOS ====================

export type EstadoHorarioPortalDto =
  | "ACTIVA"
  | "EN_RECESO"
  | "REPROGRAMADA"
  | "CANCELADA";

export interface CronogramaPublicoPortalDto {
  id: string;
  titulo: string;
  ministerioId: string | null;
  ministerioNombre: string | null;
  frecuenciaTexto: string;
  horarioTexto: string;
  lugar: string | null;
  enRecesoHoy: boolean;
  avisoRecesoHoy: string | null;
}

export interface HorarioSincronizadoPortalDto {
  cronogramaId: string;
  titulo: string;
  ministerioId: string | null;
  ministerioNombre: string | null;
  frecuenciaTexto: string;
  horarioTexto: string;
  lugar: string | null;
  estado: EstadoHorarioPortalDto;
  avisoEstado: string | null;
  proximaFechaIso: string | null;
}

// ==================== AGENDA PORTAL Y SUSCRIPCIONES ====================

export const TipoObjetivoSuscripcionPortalSchema = z.enum([
  "REUNIONES_GENERALES",
  "MINISTERIO",
  "CRONOGRAMA"
]);
export type TipoObjetivoSuscripcionPortalDto = z.infer<
  typeof TipoObjetivoSuscripcionPortalSchema
>;

export const ActualizarSuscripcionAgendaPortalSchema = z.object({
  tipoObjetivo: TipoObjetivoSuscripcionPortalSchema,
  objetivoId: z.string().uuid().nullable().optional(),
  suscripto: z.boolean(),
  recibirPush: z.boolean().optional().default(true)
});
export type ActualizarSuscripcionAgendaPortalDto = z.infer<
  typeof ActualizarSuscripcionAgendaPortalSchema
>;

export interface ObjetivoSuscripcionAgendaPortalDto {
  claveObjetivo: string;
  tipoObjetivo: TipoObjetivoSuscripcionPortalDto;
  objetivoId: string | null;
  titulo: string;
  subtitulo: string | null;
  colorAcento: string;
  suscripto: boolean;
  recibirPush: boolean;
}

export interface PortalSuscripcionesResponseDto {
  objetivos: ObjetivoSuscripcionAgendaPortalDto[];
}

export interface PortalActividadPublicaDto {
  id: string;
  titulo: string;
  descripcion: string | null;
  fecha: string;
  fechaHora: string;
  horaInicio: string;
  horaFin: string | null;
  lugar: string | null;
  tipo: string;
  ministerioId?: string | null;
  ministerioNombre: string | null;
  cronogramaId?: string | null;
  colorAcento?: string;
  claveObjetivo?: string;
  suscripto?: boolean;
  estadoReceso?: boolean;
  estadoExcepcion?: "REPROGRAMADA" | "CANCELADA" | null;
  avisoEstado?: string | null;
  esEspecial: boolean;
}

export interface PortalInicioResponseDto {
  iglesia: {
    nombre: string;
    infoPortal: InfoPortalIglesiaDto;
  };
  anuncios: AnuncioIglesiaDto[];
  proximasActividades: PortalActividadPublicaDto[];
  misTurnos: MiProximoTurnoItemDto[];
}

export interface PortalAgendaResponseDto {
  mes?: string;
  desde: string;
  hasta: string;
  soloSuscripciones?: boolean;
  actividades: PortalActividadPublicaDto[];
}

export interface PortalInfoResponseDto {
  iglesiaNombre: string;
  infoPortal: InfoPortalIglesiaDto;
  horariosSincronizados?: HorarioSincronizadoPortalDto[];
  contactos: ContactoIglesiaDto[];
}

// ==================== ACOMPAÑAMIENTO PASTORAL (RN-06) ====================

export const TipoSolicitudAcompanamientoSchema = z.enum([
  "ORACION",
  "CHARLA_PERSONAL",
  "CONSEJERIA",
  "VISITA",
  "OTRO"
]);
export type TipoSolicitudAcompanamientoDto = z.infer<
  typeof TipoSolicitudAcompanamientoSchema
>;

export const PreferenciaContactoAcompanamientoSchema = z.enum([
  "WHATSAPP",
  "LLAMADA",
  "PRESENCIAL"
]);
export type PreferenciaContactoAcompanamientoDto = z.infer<
  typeof PreferenciaContactoAcompanamientoSchema
>;

export const EstadoSolicitudAcompanamientoSchema = z.enum([
  "PENDIENTE",
  "EN_CONTACTO",
  "ATENDIDA",
  "ARCHIVADA"
]);
export type EstadoSolicitudAcompanamientoDto = z.infer<
  typeof EstadoSolicitudAcompanamientoSchema
>;

export const CrearSolicitudAcompanamientoSchema = z.object({
  tipo: TipoSolicitudAcompanamientoSchema,
  mensaje: z
    .string()
    .trim()
    .max(1000, "El mensaje no puede superar los 1000 caracteres.")
    .nullable()
    .optional(),
  preferenciaContacto: PreferenciaContactoAcompanamientoSchema,
  disponibilidadHoraria: z
    .string()
    .trim()
    .max(200, "La disponibilidad horaria no puede superar los 200 caracteres.")
    .nullable()
    .optional()
});
export type CrearSolicitudAcompanamientoDto = z.infer<
  typeof CrearSolicitudAcompanamientoSchema
>;

export const ActualizarEstadoSolicitudAcompanamientoSchema = z.object({
  estado: EstadoSolicitudAcompanamientoSchema
});
export type ActualizarEstadoSolicitudAcompanamientoDto = z.infer<
  typeof ActualizarEstadoSolicitudAcompanamientoSchema
>;

export interface MiSolicitudAcompanamientoDto {
  id: string;
  tipo: TipoSolicitudAcompanamientoDto;
  preferenciaContacto: PreferenciaContactoAcompanamientoDto;
  estado: EstadoSolicitudAcompanamientoDto;
  createdAt: string;
}

export interface SolicitudAcompanamientoPastoralDto {
  id: string;
  usuarioId: string;
  personaId: string | null;
  solicitanteNombre: string;
  solicitanteEmail: string;
  solicitanteTelefono: string | null;
  tipo: TipoSolicitudAcompanamientoDto;
  mensaje: string | null;
  preferenciaContacto: PreferenciaContactoAcompanamientoDto;
  disponibilidadHoraria: string | null;
  estado: EstadoSolicitudAcompanamientoDto;
  atendidaPorEmail: string | null;
  atendidaEn: string | null;
  createdAt: string;
  updatedAt: string;
}
