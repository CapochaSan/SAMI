import { z } from "zod";

export const TONALIDADES_MUSICALES = [
  "C",
  "C#",
  "Db",
  "D",
  "Eb",
  "E",
  "F",
  "F#",
  "Gb",
  "G",
  "Ab",
  "A",
  "Bb",
  "B",
  "Am",
  "A#m",
  "Bbm",
  "Bm",
  "Cm",
  "C#m",
  "Dm",
  "Ebm",
  "Em",
  "Fm",
  "F#m",
  "Gm",
  "G#m"
] as const;

export const FormatoAcordesSchema = z.enum(["LINEAS", "CHORDPRO"]);
export type FormatoAcordesDto = z.infer<typeof FormatoAcordesSchema>;

export const ModoDuplicadoImportacionSchema = z.enum([
  "OMITIR",
  "COMPLETAR_VACIOS",
  "ACTUALIZAR_LETRA"
]);
export type ModoDuplicadoImportacionDto = z.infer<
  typeof ModoDuplicadoImportacionSchema
>;

export const CANCIONERO_PDF_LOGO_IDS = [
  "circular_petroleo",
  "circular_turquesa",
  "circular_byn",
  "horizontal_color",
  "horizontal_byn",
  "blanco_isotipo",
  "rio_cumbre_alba",
  "rio_gloria_nocturna",
  "rio_aurora",
  "rio_atardecer"
] as const;

export const CancioneroPdfLogoIdSchema = z.enum(CANCIONERO_PDF_LOGO_IDS);
export type CancioneroPdfLogoIdDto = z.infer<typeof CancioneroPdfLogoIdSchema>;

export const FormatoExportacionSetlistSchema = z.enum([
  "UNIDO",
  "SEPARADOS_ZIP"
]);
export type FormatoExportacionSetlistDto = z.infer<
  typeof FormatoExportacionSetlistSchema
>;

export const ModoExportacionPdfSchema = z.enum(["ACORDES", "LETRA"]);
export type ModoExportacionPdfDto = z.infer<typeof ModoExportacionPdfSchema>;

export const TIPOGRAFIAS_PDF = [
  "moderna",
  "editorial",
  "clasica",
  "compacta"
] as const;

export const TipografiaPdfSchema = z.enum(TIPOGRAFIAS_PDF);
export type TipografiaPdfDto = z.infer<typeof TipografiaPdfSchema>;

export const TAMANOS_FUENTE_PDF = ["COMPACTO", "NORMAL", "GRANDE"] as const;

export const TamanoFuentePdfSchema = z.enum(TAMANOS_FUENTE_PDF);
export type TamanoFuentePdfDto = z.infer<typeof TamanoFuentePdfSchema>;

function esUrlHttpSegura(valor: string): boolean {
  return /^https?:\/\/[^\s/$.?#].[^\s]*$/i.test(valor);
}

const UrlExternaSeguraSchema = z
  .string()
  .trim()
  .max(500, "El enlace no puede superar los 500 caracteres.")
  .refine(
    (v) => v.length === 0 || esUrlHttpSegura(v),
    "Ingresá un enlace válido que comience con http:// o https://."
  )
  .transform((v) => (v.length === 0 ? null : v))
  .nullable()
  .optional();

const TextoOpcionalSchema = (max: number, label: string) =>
  z
    .string()
    .trim()
    .max(max, `${label} no puede superar los ${max} caracteres.`)
    .transform((v) => (v.length === 0 ? null : v))
    .nullable()
    .optional();

export const EtiquetaCancionSchema = z
  .string()
  .trim()
  .min(1, "La etiqueta no puede estar vacía.")
  .max(48, "Cada etiqueta puede tener hasta 48 caracteres.");

export const CrearCancionSchema = z.object({
  titulo: z
    .string({ required_error: "Ingresá el título de la canción." })
    .trim()
    .min(1, "Ingresá el título de la canción.")
    .max(200, "El título no puede superar los 200 caracteres."),
  artista: TextoOpcionalSchema(140, "El artista"),
  autor: TextoOpcionalSchema(140, "El autor"),
  tonalidadBase: TextoOpcionalSchema(16, "La tonalidad"),
  bpm: z
    .number()
    .int("El BPM debe ser un número entero.")
    .min(1, "El BPM debe ser mayor a 0.")
    .max(400, "El BPM no puede superar 400.")
    .nullable()
    .optional(),
  compas: TextoOpcionalSchema(16, "El compás"),
  letraLimpia: z
    .string()
    .max(30000, "La letra no puede superar los 30.000 caracteres.")
    .optional()
    .default(""),
  letraConAcordes: z
    .string()
    .max(60000, "La letra con acordes no puede superar los 60.000 caracteres.")
    .nullable()
    .optional(),
  formatoAcordes: FormatoAcordesSchema.optional().default("LINEAS"),
  urlYoutube: UrlExternaSeguraSchema,
  urlSpotify: UrlExternaSeguraSchema,
  notas: TextoOpcionalSchema(4000, "Las notas"),
  etiquetas: z.array(EtiquetaCancionSchema).max(20).optional().default([]),
  origenExternoId: TextoOpcionalSchema(80, "El identificador externo")
});
export type CrearCancionDto = z.infer<typeof CrearCancionSchema>;

export const ActualizarCancionSchema = CrearCancionSchema.partial();
export type ActualizarCancionDto = z.infer<typeof ActualizarCancionSchema>;

export const ImportarCancionItemSchema = z.object({
  origenExternoId: TextoOpcionalSchema(80, "El identificador externo"),
  titulo: z
    .string({ required_error: "Falta el título de la canción." })
    .trim()
    .min(1, "Falta el título de la canción.")
    .max(200, "El título no puede superar los 200 caracteres."),
  artista: TextoOpcionalSchema(140, "El artista"),
  autor: TextoOpcionalSchema(140, "El autor"),
  tonalidadBase: TextoOpcionalSchema(16, "La tonalidad"),
  bpm: z
    .number()
    .int("El BPM debe ser un número entero.")
    .min(1, "El BPM debe ser mayor a 0.")
    .max(400, "El BPM no puede superar 400.")
    .nullable()
    .optional(),
  compas: TextoOpcionalSchema(16, "El compás"),
  letraLimpia: z
    .string()
    .max(30000, "La letra no puede superar los 30.000 caracteres.")
    .optional()
    .default(""),
  letraConAcordes: z
    .string()
    .max(60000, "La letra con acordes no puede superar los 60.000 caracteres.")
    .nullable()
    .optional(),
  formatoAcordes: FormatoAcordesSchema.optional().default("LINEAS"),
  urlYoutube: UrlExternaSeguraSchema,
  urlSpotify: UrlExternaSeguraSchema,
  notas: TextoOpcionalSchema(4000, "Las notas"),
  etiquetas: z.array(EtiquetaCancionSchema).max(20).optional().default([])
});
export type ImportarCancionItemDto = z.infer<typeof ImportarCancionItemSchema>;

export const ImportarCancionesLoteSchema = z.object({
  modoDuplicados: ModoDuplicadoImportacionSchema.default("COMPLETAR_VACIOS"),
  canciones: z
    .array(ImportarCancionItemSchema)
    .min(1, "Incluí al menos una canción en el lote.")
    .max(100, "Cada lote puede incluir hasta 100 canciones.")
});
export type ImportarCancionesLoteDto = z.infer<
  typeof ImportarCancionesLoteSchema
>;

export const AgregarCancionReunionSchema = z.object({
  cancionId: z
    .string({ required_error: "Seleccioná una canción del repertorio." })
    .trim()
    .min(1, "Seleccioná una canción del repertorio."),
  tonalidadFecha: TextoOpcionalSchema(16, "La tonalidad para esta fecha"),
  notasEquipo: TextoOpcionalSchema(300, "Las notas para el equipo"),
  orden: z.number().int().nonnegative().optional(),
  cronogramaId: z.string().trim().min(1).optional(),
  fecha: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Usá el formato de fecha AAAA-MM-DD.")
    .optional()
});
export type AgregarCancionReunionDto = z.infer<
  typeof AgregarCancionReunionSchema
>;

export const ActualizarCancionReunionSchema = z.object({
  tonalidadFecha: TextoOpcionalSchema(16, "La tonalidad para esta fecha"),
  notasEquipo: TextoOpcionalSchema(300, "Las notas para el equipo")
});
export type ActualizarCancionReunionDto = z.infer<
  typeof ActualizarCancionReunionSchema
>;

export const ReordenarSetlistSchema = z.object({
  itemIds: z
    .array(z.string().trim().min(1))
    .min(1, "Indicá al menos una canción para reordenar.")
    .max(200)
});
export type ReordenarSetlistDto = z.infer<typeof ReordenarSetlistSchema>;

export interface CancionResumenDto {
  id: string;
  titulo: string;
  artista: string | null;
  autor: string | null;
  tonalidadBase: string | null;
  bpm: number | null;
  compas: string | null;
  formatoAcordes: FormatoAcordesDto;
  tieneAcordes: boolean;
  urlYoutube: string | null;
  urlSpotify: string | null;
  etiquetas: string[];
  vecesUsada: number;
  ultimoUsoFecha: string | null;
  actualizadoEn: string;
  coincidenciaEn?: "TITULO" | "ARTISTA" | "LETRA" | null;
  extractoCoincidencia?: string | null;
}

export interface CancionDetalleDto extends CancionResumenDto {
  origenExternoId: string | null;
  letraLimpia: string;
  letraConAcordes: string | null;
  notas: string | null;
  activa: boolean;
  creadoEn: string;
}

export interface ListarCancionesResponseDto {
  items: CancionResumenDto[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  totalConAcordes: number;
  etiquetasDisponibles: string[];
  tonalidadesDisponibles: string[];
  puedeEditar: boolean;
}

export interface ImportarCancionesLoteResponseDto {
  creadas: number;
  actualizadas: number;
  omitidas: number;
  errores: Array<{
    indice: number;
    titulo: string;
    motivo: string;
  }>;
}

export interface ReunionCancionItemDto {
  id: string;
  reunionAgendaId: string;
  cancionId: string;
  orden: number;
  tonalidadFecha: string | null;
  notasEquipo: string | null;
  cancion: {
    id: string;
    titulo: string;
    artista: string | null;
    tonalidadBase: string | null;
    bpm: number | null;
    compas: string | null;
    formatoAcordes: FormatoAcordesDto;
    tieneAcordes: boolean;
    urlYoutube: string | null;
    urlSpotify: string | null;
    etiquetas: string[];
  };
}

export interface AgregarCancionReunionResponseDto {
  reunionAgendaId: string;
  item: ReunionCancionItemDto;
}
