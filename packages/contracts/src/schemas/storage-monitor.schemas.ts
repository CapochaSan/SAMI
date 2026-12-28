import { z } from "zod";

export const StorageAlertStateSchema = z.enum([
  "NORMAL",
  "ADVERTENCIA",
  "CRITICO"
]);
export type StorageAlertStateDto = z.infer<typeof StorageAlertStateSchema>;

export const StorageFileCategorySchema = z.enum([
  "PDF",
  "IMAGEN",
  "AUDIO",
  "DOCUMENTO",
  "OTRO"
]);
export type StorageFileCategoryDto = z.infer<typeof StorageFileCategorySchema>;

export const StorageBucketMetricSchema = z.object({
  bucket: z.string(),
  cantidadArchivos: z.number().int().min(0),
  bytes: z.number().min(0),
  porcentajeDelTotal: z.number().min(0).max(100)
});
export type StorageBucketMetricDto = z.infer<typeof StorageBucketMetricSchema>;

export const StorageCategoryMetricSchema = z.object({
  categoria: StorageFileCategorySchema,
  cantidadArchivos: z.number().int().min(0),
  bytes: z.number().min(0),
  porcentajeDelTotal: z.number().min(0).max(100)
});
export type StorageCategoryMetricDto = z.infer<
  typeof StorageCategoryMetricSchema
>;

export const StorageHeavyFileLinkSchema = z.object({
  tipo: z.enum(["MATERIAL", "AVATAR", "LOGO", "HUERFANO"]),
  entidadId: z.string().nullable().optional(),
  titulo: z.string().nullable().optional()
});

export const StorageHeavyFileSchema = z.object({
  bucket: z.string(),
  path: z.string(),
  nombreArchivo: z.string(),
  tipo: StorageFileCategorySchema,
  bytes: z.number().min(0),
  creadoEn: z.string().nullable(),
  vinculo: StorageHeavyFileLinkSchema.optional()
});
export type StorageHeavyFileDto = z.infer<typeof StorageHeavyFileSchema>;

export const StorageMonitorResponseSchema = z.object({
  usadoBytes: z.number().min(0),
  limiteBytes: z.number().positive(),
  porcentajeUso: z.number().min(0),
  estadoAlerta: StorageAlertStateSchema,
  fuenteDatos: z.enum(["SUPABASE_STORAGE", "ESTIMADO_LOCAL"]),
  medidoEn: z.string(),
  porBucket: z.array(StorageBucketMetricSchema),
  porTipo: z.array(StorageCategoryMetricSchema),
  archivosMasPesados: z.array(StorageHeavyFileSchema)
});
export type StorageMonitorResponseDto = z.infer<
  typeof StorageMonitorResponseSchema
>;

export const EliminarArchivoHuerfanoSchema = z.object({
  bucket: z
    .string({ required_error: "Indicá el bucket del archivo." })
    .trim()
    .min(1, "Indicá el bucket del archivo.")
    .max(80),
  path: z
    .string({ required_error: "Indicá la ruta del archivo." })
    .trim()
    .min(1, "Indicá la ruta del archivo.")
    .max(600),
  motivo: z
    .string({ required_error: "Ingresá un motivo para auditar la eliminación." })
    .trim()
    .min(5, "El motivo debe tener al menos 5 caracteres.")
    .max(300)
});
export type EliminarArchivoHuerfanoInputDto = z.infer<
  typeof EliminarArchivoHuerfanoSchema
>;
