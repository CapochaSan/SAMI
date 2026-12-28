import { z } from "zod";

export const TipoMaterialSchema = z.enum([
  "GUIA_CELULA",
  "DISCIPULADO",
  "ESTUDIO_BIBLICO",
  "ESCUELA_BIBLICA",
  "VIDEO_ENLACE",
  "RECURSO_AUDIO",
  "OTRO"
]);

export type TipoMaterialDto = z.infer<typeof TipoMaterialSchema>;

export const FormatoMaterialSchema = z.enum([
  "PDF",
  "DOCX",
  "IMAGEN",
  "AUDIO",
  "ENLACE_EXTERNO"
]);

export type FormatoMaterialDto = z.infer<typeof FormatoMaterialSchema>;

export const VisibilidadMaterialSchema = z.enum([
  "PUBLICO_IGLESIA",
  "SOLO_LIDERES_CELULA",
  "SOLO_PASTORES"
]);

export type VisibilidadMaterialDto = z.infer<typeof VisibilidadMaterialSchema>;

export const AlcanceMaterialSchema = z.enum([
  "GLOBAL_IGLESIA",
  "CELULAS",
  "MINISTERIO",
  "CLASE_ESCUELA_BIBLICA"
]);

export type AlcanceMaterialDto = z.infer<typeof AlcanceMaterialSchema>;

export const CategoriaBibliotecaSchema = z.enum([
  "ESTUDIO_BIBLICO",
  "GUIA_CELULA",
  "DEVOCIONAL",
  "CAPACITACION",
  "RECURSO_MINISTERIAL",
  "LIBRO_MEDIA"
]);

export type CategoriaBibliotecaDto = z.infer<typeof CategoriaBibliotecaSchema>;

export const AsignarMaterialMinisterioSchema = z.object({
  ministerioId: z
    .string({ required_error: "Seleccioná un ministerio." })
    .trim()
    .min(1, "Seleccioná un ministerio.")
});

export type AsignarMaterialMinisterioDto = z.infer<
  typeof AsignarMaterialMinisterioSchema
>;

export const CambiarVisibilidadBibliotecaSchema = z.object({
  esPublicoIglesia: z.boolean(),
  soloLideres: z.boolean().optional()
});

export type CambiarVisibilidadBibliotecaDto = z.infer<
  typeof CambiarVisibilidadBibliotecaSchema
>;

export const EstadoPublicacionMaterialSchema = z.enum([
  "BORRADOR",
  "PUBLICADO"
]);

export type EstadoPublicacionMaterialDto = z.infer<
  typeof EstadoPublicacionMaterialSchema
>;

export const MaterialSerieAsignacionSchema = z.object({
  serieId: z.string().trim().min(1, "Seleccioná una serie válida."),
  ordenLeccion: z.coerce.number().int().min(0).max(9999).nullable().optional()
});

export type MaterialSerieAsignacionDto = z.infer<
  typeof MaterialSerieAsignacionSchema
>;

export interface MaterialSerieItemDto {
  serieId: string;
  nombre: string;
  titulo: string;
  ordenLeccion: number | null;
}

export const CrearSerieMaterialSchema = z
  .object({
    titulo: z
      .string()
      .trim()
      .min(2, "El título de la serie debe tener al menos 2 caracteres.")
      .max(160)
      .optional(),
    nombre: z
      .string()
      .trim()
      .min(2, "El nombre de la serie debe tener al menos 2 caracteres.")
      .max(160)
      .optional(),
    descripcion: z.string().trim().max(400).nullable().optional(),
    orden: z.coerce.number().int().min(0).max(9999).optional().default(0),
    activa: z.boolean().optional().default(true),
    ministerioId: z.string().trim().min(1).nullable().optional()
  })
  .refine(
    (d) =>
      Boolean(
        (d.titulo && d.titulo.trim().length >= 2) ||
          (d.nombre && d.nombre.trim().length >= 2)
      ),
    {
      message: "Ingresá el nombre de la serie (mínimo 2 caracteres).",
      path: ["titulo"]
    }
  );

export type CrearSerieMaterialDto = z.infer<typeof CrearSerieMaterialSchema>;

export const ActualizarSerieMaterialSchema = z.object({
  titulo: z
    .string()
    .trim()
    .min(2, "El título de la serie debe tener al menos 2 caracteres.")
    .max(160)
    .optional(),
  nombre: z
    .string()
    .trim()
    .min(2, "El nombre de la serie debe tener al menos 2 caracteres.")
    .max(160)
    .optional(),
  descripcion: z.string().trim().max(400).nullable().optional(),
  orden: z.coerce.number().int().min(0).max(9999).optional(),
  activa: z.boolean().optional(),
  ministerioId: z.string().trim().min(1).nullable().optional()
});

export type ActualizarSerieMaterialDto = z.infer<
  typeof ActualizarSerieMaterialSchema
>;

const MaterialBaseSchema = z.object({
  titulo: z
    .string({ required_error: "Ingresá el título del material." })
    .trim()
    .min(2, "El título debe tener al menos 2 caracteres.")
    .max(180),
  descripcion: z.string().trim().max(4000).nullable().optional(),
  tipo: TipoMaterialSchema.optional().default("GUIA_CELULA"),
  tipoPersonalizado: z.string().trim().max(80).nullable().optional(),
  formato: FormatoMaterialSchema.optional(),
  visibilidad: VisibilidadMaterialSchema.optional().default(
    "SOLO_LIDERES_CELULA"
  ),
  alcance: AlcanceMaterialSchema.optional().default("CELULAS"),
  estadoPublicacion:
    EstadoPublicacionMaterialSchema.optional().default("PUBLICADO"),
  esPublicoIglesia: z.boolean().optional(),
  soloLideres: z.boolean().optional(),
  categoria: CategoriaBibliotecaSchema.nullable().optional(),
  autorNombre: z.string().trim().max(140).nullable().optional(),
  serieId: z.string().trim().min(1).nullable().optional(),
  ordenEnSerie: z.coerce.number().int().min(0).max(9999).optional().default(0),
  series: z.array(MaterialSerieAsignacionSchema).max(30).optional(),
  etiquetas: z.array(z.string().trim().min(1).max(48)).max(20).optional(),
  urlExterna: z
    .string()
    .trim()
    .url("Ingresá una URL externa válida (https://...).")
    .max(2000)
    .nullable()
    .optional(),
  eventoId: z.string().trim().min(1).nullable().optional(),
  celulaIds: z.array(z.string().trim().min(1)).max(100).optional(),
  ministerioId: z.string().trim().min(1).nullable().optional(),
  ministerioIds: z.array(z.string().trim().min(1)).max(50).optional(),
  claseEscuelaBiblicaId: z.string().trim().min(1).nullable().optional()
});

export const CrearMaterialSchema = MaterialBaseSchema.superRefine(
  (data, ctx) => {
    if (
      data.tipo === "OTRO" &&
      (!data.tipoPersonalizado || data.tipoPersonalizado.trim().length < 2)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["tipoPersonalizado"],
        message: "Indicá qué tipo de recurso es (mínimo 2 caracteres)."
      });
    }
  }
);

export type CrearMaterialDto = z.infer<typeof CrearMaterialSchema>;

export const ActualizarMaterialSchema = MaterialBaseSchema.partial().superRefine(
  (data, ctx) => {
    if (
      data.tipo === "OTRO" &&
      (!data.tipoPersonalizado || data.tipoPersonalizado.trim().length < 2)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["tipoPersonalizado"],
        message: "Indicá qué tipo de recurso es (mínimo 2 caracteres)."
      });
    }
  }
);

export type ActualizarMaterialDto = z.infer<typeof ActualizarMaterialSchema>;

export interface SerieMaterialDto {
  id: string;
  titulo: string;
  nombre?: string;
  descripcion: string | null;
  orden: number;
  activa: boolean;
  ministerioId?: string | null;
  ministerioNombre?: string | null;
  totalMateriales?: number;
  cantidadMateriales?: number;
  createdAt: string;
  updatedAt: string;
}

export const MaterialUsuarioEstadoSchema = z.object({
  esFavorito: z.boolean().optional(),
  enLectura: z.boolean().optional(),
  ministerioId: z.string().trim().min(1).optional().nullable()
});

export type MaterialUsuarioEstadoInputDto = z.infer<
  typeof MaterialUsuarioEstadoSchema
>;

export interface MaterialUsuarioEstadoDto {
  esFavorito: boolean;
  enLectura: boolean;
  ministerioId?: string | null;
  actualizadoEn?: string;
}

export interface MaterialItemDto {
  id: string;
  serieId: string | null;
  serieTitulo: string | null;
  series?: MaterialSerieItemDto[];
  titulo: string;
  descripcion: string | null;
  tipo: TipoMaterialDto;
  tipoPersonalizado: string | null;
  formato: FormatoMaterialDto;
  visibilidad: VisibilidadMaterialDto;
  alcance: AlcanceMaterialDto;
  estadoPublicacion: EstadoPublicacionMaterialDto;
  esPublicoIglesia?: boolean;
  soloLideres?: boolean;
  categoria?: CategoriaBibliotecaDto | null;
  autorNombre?: string | null;
  ministerios?: Array<{ id: string; nombre: string }>;
  etiquetas: string[];
  storagePath: string | null;
  urlExterna: string | null;
  urlDescarga: string | null;
  tamanoBytes: number | null;
  ordenEnSerie: number;
  creadoPorId: string;
  eventoId: string | null;
  eventoTitulo: string | null;
  eventoFecha: string | null;
  ministerioId: string | null;
  ministerioNombre: string | null;
  claseEscuelaBiblicaId: string | null;
  claseEscuelaBiblicaNombre: string | null;
  celulas: Array<{ id: string; nombre: string }>;
  encuentrosCount: number;
  estadoUsuario?: MaterialUsuarioEstadoDto;
  createdAt: string;
  updatedAt: string;
}
