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

export const CrearSerieMaterialSchema = z.object({
  titulo: z
    .string({ required_error: "Ingresá el título de la serie." })
    .trim()
    .min(2, "El título de la serie debe tener al menos 2 caracteres.")
    .max(160),
  descripcion: z.string().trim().max(2000).nullable().optional(),
  orden: z.coerce.number().int().min(0).max(9999).optional().default(0),
  activa: z.boolean().optional().default(true)
});

export type CrearSerieMaterialDto = z.infer<typeof CrearSerieMaterialSchema>;

export const ActualizarSerieMaterialSchema = CrearSerieMaterialSchema.partial();

export type ActualizarSerieMaterialDto = z.infer<
  typeof ActualizarSerieMaterialSchema
>;

export const CrearMaterialSchema = z.object({
  titulo: z
    .string({ required_error: "Ingresá el título del material." })
    .trim()
    .min(2, "El título debe tener al menos 2 caracteres.")
    .max(180),
  descripcion: z.string().trim().max(4000).nullable().optional(),
  tipo: TipoMaterialSchema.optional().default("GUIA_CELULA"),
  formato: FormatoMaterialSchema.optional(),
  visibilidad: VisibilidadMaterialSchema.optional().default(
    "SOLO_LIDERES_CELULA"
  ),
  serieId: z.string().trim().min(1).nullable().optional(),
  ordenEnSerie: z.coerce.number().int().min(0).max(9999).optional().default(0),
  etiquetas: z.array(z.string().trim().min(1).max(48)).max(20).optional(),
  urlExterna: z
    .string()
    .trim()
    .url("Ingresá una URL externa válida (https://...).")
    .max(2000)
    .nullable()
    .optional(),
  eventoId: z.string().trim().min(1).nullable().optional()
});

export type CrearMaterialDto = z.infer<typeof CrearMaterialSchema>;

export const ActualizarMaterialSchema = CrearMaterialSchema.partial();

export type ActualizarMaterialDto = z.infer<typeof ActualizarMaterialSchema>;

export interface SerieMaterialDto {
  id: string;
  titulo: string;
  descripcion: string | null;
  orden: number;
  activa: boolean;
  totalMateriales?: number;
  createdAt: string;
  updatedAt: string;
}

export interface MaterialItemDto {
  id: string;
  serieId: string | null;
  serieTitulo: string | null;
  titulo: string;
  descripcion: string | null;
  tipo: TipoMaterialDto;
  formato: FormatoMaterialDto;
  visibilidad: VisibilidadMaterialDto;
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
  createdAt: string;
  updatedAt: string;
}
