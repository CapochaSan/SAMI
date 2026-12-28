export interface RawStorageObject {
  bucket: string;
  path: string;
  nombreArchivo: string;
  bytes: number;
  mimeType: string | null;
  creadoEn: string | null;
}

export interface IStorageMetricsProvider {
  readonly fuenteDatos: "SUPABASE_STORAGE" | "ESTIMADO_LOCAL";
  listarObjetos(iglesiaId: string): Promise<RawStorageObject[]>;
  eliminarObjeto(bucket: string, path: string): Promise<void>;
}

export const STORAGE_METRICS_PROVIDER = Symbol("STORAGE_METRICS_PROVIDER");
