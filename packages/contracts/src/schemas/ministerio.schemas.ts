import { z } from "zod";

const REGEX_DATA_URI_IMAGEN_SEGURA =
  /^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/=]+)$/;

const BASE64_ALFABETO =
  "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

/**
 * Decodifica los primeros bytes de un payload Base64 en TS puro (sin dependencias DOM/Node)
 * para validar la firma binaria (magic bytes) de imágenes PNG/JPEG/WebP y bloquear webshells/SVG.
 */
function decodificarPrimerosBytesBase64(b64: string): number[] {
  const limpio = b64.slice(0, 24).replace(/=+$/, "");
  const bytes: number[] = [];
  let acum = 0;
  let bits = 0;

  for (let i = 0; i < limpio.length; i += 1) {
    const val = BASE64_ALFABETO.indexOf(limpio[i]!);
    if (val < 0) return [];
    acum = (acum << 6) | val;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      bytes.push((acum >> bits) & 0xff);
    }
  }
  return bytes;
}

function validarMagicBytesImagenBase64(
  tipo: string,
  base64Payload: string
): boolean {
  const bytes = decodificarPrimerosBytesBase64(base64Payload);

  if (tipo === "png") {
    return (
      bytes.length >= 8 &&
      bytes[0] === 0x89 &&
      bytes[1] === 0x50 &&
      bytes[2] === 0x4e &&
      bytes[3] === 0x47
    );
  }
  if (tipo === "jpeg") {
    return (
      bytes.length >= 3 &&
      bytes[0] === 0xff &&
      bytes[1] === 0xd8 &&
      bytes[2] === 0xff
    );
  }
  if (tipo === "webp") {
    // RIFF....WEBP
    return (
      bytes.length >= 12 &&
      bytes[0] === 0x52 &&
      bytes[1] === 0x49 &&
      bytes[2] === 0x46 &&
      bytes[3] === 0x46 &&
      bytes[8] === 0x57 &&
      bytes[9] === 0x45 &&
      bytes[10] === 0x42 &&
      bytes[11] === 0x50
    );
  }
  return false;
}

function esLogoUrlSeguro(val: string): boolean {
  if (val.startsWith("data:")) {
    const match = REGEX_DATA_URI_IMAGEN_SEGURA.exec(val);
    if (!match || !match[1] || !match[2]) return false;
    return validarMagicBytesImagenBase64(match[1], match[2]);
  }
  if (val.startsWith("/images/")) {
    return !val.includes("..") && /^\/images\/[A-Za-z0-9._\-/]+$/.test(val);
  }
  if (val.startsWith("https://")) {
    return /^https:\/\/[^\s"'<>`]+$/.test(val);
  }
  return false;
}

const LogoUrlSeguroSchema = z
  .string()
  .trim()
  .max(
    250000,
    "La imagen del logo es demasiado pesada. Probá con una más liviana."
  )
  .refine(
    esLogoUrlSeguro,
    "El logo debe ser una imagen PNG, JPG o WebP válida, o una URL segura (https://...)."
  );

export const PestanaMinisterioIdSchema = z.enum([
  "INICIO",
  "CLASES",
  "INTEGRANTES",
  "CUMPLEANOS",
  "TAREAS",
  "CELULAS",
  "AGENDA"
]);
export type PestanaMinisterioIdDto = z.infer<typeof PestanaMinisterioIdSchema>;

export const PestanaMinisterioOcultableSchema = z.enum([
  "CLASES",
  "INTEGRANTES",
  "CUMPLEANOS",
  "TAREAS",
  "CELULAS",
  "AGENDA"
]);
export type PestanaMinisterioOcultableDto = z.infer<
  typeof PestanaMinisterioOcultableSchema
>;

export const ConfiguracionPestanasMinisterioSchema = z
  .object({
    orden: z.array(PestanaMinisterioIdSchema).min(1),
    ocultas: z.array(PestanaMinisterioOcultableSchema).default([])
  })
  .superRefine((val, ctx) => {
    if ((val.ocultas as string[]).includes("INICIO")) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["ocultas"],
        message: 'La pestaña "Inicio" no puede ocultarse.'
      });
    }
  });

export type ConfiguracionPestanasMinisterioDto = z.infer<
  typeof ConfiguracionPestanasMinisterioSchema
>;

export const WidgetDashboardIdSchema = z.enum([
  "EMBUDO",
  "SEGUIMIENTOS",
  "CUMPLEANOS",
  "MINISTERIOS_FIJADOS",
  "PROXIMA_AGENDA",
  "MIS_TAREAS",
  "ACCESOS_RAPIDOS",
  "ASISTENCIA_CELULAS",
  "ESCUELA_BIBLICA",
  "ALERTAS_RECESOS",
  "SIN_SERVICIO",
  "NUEVOS_VISITANTES_SEMANA",
  "BAUTISMOS_RECIENTES",
  "PROXIMOS_CUMPLEANOS_MINISTERIO",
  "CELULAS_SIN_ENCARGADO",
  "ESPACIOS_RESERVADOS_HOY",
  "DISCIPULADO_EN_CURSO",
  "MIS_CLASES_ESCUELA_BIBLICA",
  "RESUMEN_FAMILIAS",
  "EQUIPOS_CON_VACANTES",
  "RECORDATORIOS_ACTAS_PENDIENTES",
  "MIS_LECTURAS_FAVORITOS",
  "MIS_PROXIMOS_TURNOS",
  "ALERTAS_AUSENCIAS",
  "PORTADA_IGLESIA",
  "USUARIOS_EN_LINEA",
  "PLAN_LECTURA_HOY"
]);
export type WidgetDashboardIdDto = z.infer<typeof WidgetDashboardIdSchema>;

export const PORTADA_AJUSTE_MODOS = [
  "cover",
  "blur",
  "solid",
  "natural"
] as const;
export const PortadaAjusteModoSchema = z.enum(PORTADA_AJUSTE_MODOS);
export type PortadaAjusteModoDto = z.infer<typeof PortadaAjusteModoSchema>;

export const ConfiguracionDashboardSchema = z.object({
  widgets: z.array(
    z.object({
      id: WidgetDashboardIdSchema,
      visible: z.boolean(),
      compacto: z.boolean().optional()
    })
  ),
  ministeriosFijadosIds: z.array(z.string().trim().min(1)).default([]),
  portadaPromovidaV214: z.boolean().optional(),
  portadaAjuste: PortadaAjusteModoSchema.optional()
});
export type ConfiguracionDashboardDto = z.infer<
  typeof ConfiguracionDashboardSchema
>;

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
  soloSiervos: z.boolean().optional().default(false),
  admiteSubgrupos: z.boolean().optional().default(false),
  configuracionPestanas: ConfiguracionPestanasMinisterioSchema.nullable().optional(),
  requiereSeguimiento: z.boolean().optional().default(true),
  colorAcento: z
    .string()
    .trim()
    .regex(/^#[0-9A-Fa-f]{6}$/, "El color debe ser un código hexadecimal válido (ej. #005A70).")
    .optional()
    .default("#005A70"),
  logoUrl: z
    .union([LogoUrlSeguroSchema, z.literal(""), z.null()])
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
  soloSiervos: z.boolean().optional(),
  admiteSubgrupos: z.boolean().optional(),
  configuracionPestanas: ConfiguracionPestanasMinisterioSchema.nullable().optional(),
  requiereSeguimiento: z.boolean().optional(),
  colorAcento: z
    .string()
    .trim()
    .regex(/^#[0-9A-Fa-f]{6}$/, "El color debe ser un código hexadecimal válido (ej. #005A70).")
    .optional(),
  logoUrl: z
    .union([LogoUrlSeguroSchema, z.literal(""), z.null()])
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
