import { Inject, Injectable, Logger } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import {
  IStorageMetricsProvider,
  RawStorageObject
} from "./storage-metrics.port";

interface SupabaseListEntry {
  name: string;
  id?: string | null;
  created_at?: string | null;
  updated_at?: string | null;
  metadata?: {
    size?: number;
    mimetype?: string;
  } | null;
}

export function resolverBucketsConfigurados(): string[] {
  const raw = process.env["SUPABASE_STORAGE_BUCKETS"]?.trim();
  const base = raw
    ? raw
        .split(",")
        .map((b) => b.trim())
        .filter(Boolean)
    : [];
  const matBucket =
    process.env["SUPABASE_MATERIALES_BUCKET"]?.trim() || "materiales";
  return Array.from(new Set([...base, matBucket, "avatars"]));
}

export function tieneCredencialesSupabaseStorage(): boolean {
  return Boolean(
    process.env["SUPABASE_URL"]?.trim() &&
      process.env["SUPABASE_SERVICE_ROLE_KEY"]?.trim()
  );
}

@Injectable()
export class SupabaseStorageMetricsAdapter implements IStorageMetricsProvider {
  public readonly fuenteDatos = "SUPABASE_STORAGE" as const;
  private readonly logger = new Logger(SupabaseStorageMetricsAdapter.name);

  private getConfig(): { url: string; key: string } {
    const url = (process.env["SUPABASE_URL"]?.trim() ?? "").replace(/\/+$/, "");
    const key = process.env["SUPABASE_SERVICE_ROLE_KEY"]?.trim() ?? "";
    return { url, key };
  }

  private async listarBuckets(url: string, key: string): Promise<string[]> {
    const configured = resolverBucketsConfigurados();
    try {
      const res = await fetch(`${url}/storage/v1/bucket`, {
        method: "GET",
        headers: {
          Authorization: `Bearer ${key}`,
          apikey: key
        }
      });
      if (!res.ok) return configured;
      const data = (await res.json()) as Array<{ name?: string; id?: string }>;
      const detected = data
        .map((b) => (b.name || b.id || "").trim())
        .filter(Boolean);
      return Array.from(new Set([...detected, ...configured]));
    } catch {
      return configured;
    }
  }

  private async listarRecursivo(
    url: string,
    key: string,
    bucket: string,
    prefix: string,
    depth = 0
  ): Promise<RawStorageObject[]> {
    if (depth > 6) return [];
    const results: RawStorageObject[] = [];
    const limit = 200;
    let offset = 0;

    while (offset < 2000) {
      let entries: SupabaseListEntry[] = [];
      try {
        const res = await fetch(`${url}/storage/v1/object/list/${bucket}`, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${key}`,
            apikey: key,
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            prefix,
            limit,
            offset,
            sortBy: { column: "name", order: "asc" }
          })
        });
        if (!res.ok) {
          if (res.status !== 404 && res.status !== 400) {
            this.logger.warn(
              `No se pudo listar bucket '${bucket}' prefix='${prefix}' (${res.status})`
            );
          }
          break;
        }
        entries = (await res.json()) as SupabaseListEntry[];
      } catch (err) {
        this.logger.warn(
          `Error listando Supabase Storage '${bucket}': ${String(err)}`
        );
        break;
      }

      if (!Array.isArray(entries) || entries.length === 0) break;

      for (const entry of entries) {
        if (!entry?.name || entry.name === ".emptyFolderPlaceholder") continue;
        const fullPath = prefix ? `${prefix}/${entry.name}` : entry.name;
        const esCarpeta = entry.id === null || !entry.metadata;
        if (esCarpeta) {
          const children = await this.listarRecursivo(
            url,
            key,
            bucket,
            fullPath,
            depth + 1
          );
          results.push(...children);
        } else {
          results.push({
            bucket,
            path: fullPath,
            nombreArchivo: entry.name,
            bytes: Number(entry.metadata?.size ?? 0) || 0,
            mimeType: entry.metadata?.mimetype ?? null,
            creadoEn: entry.created_at ?? entry.updated_at ?? null
          });
        }
      }

      if (entries.length < limit) break;
      offset += limit;
    }

    return results;
  }

  public async listarObjetos(_iglesiaId: string): Promise<RawStorageObject[]> {
    const { url, key } = this.getConfig();
    if (!url || !key) return [];
    const buckets = await this.listarBuckets(url, key);
    const all: RawStorageObject[] = [];
    for (const bucket of buckets) {
      const items = await this.listarRecursivo(url, key, bucket, "");
      all.push(...items);
    }
    return all;
  }

  public async eliminarObjeto(bucket: string, path: string): Promise<void> {
    const { url, key } = this.getConfig();
    const res = await fetch(`${url}/storage/v1/object/${bucket}/${path}`, {
      method: "DELETE",
      headers: {
        Authorization: `Bearer ${key}`,
        apikey: key
      }
    });
    if (!res.ok && res.status !== 404) {
      throw new Error(
        `Supabase Storage respondió ${res.status} al eliminar ${bucket}/${path}`
      );
    }
  }
}

@Injectable()
export class LocalStorageMetricsFallbackAdapter
  implements IStorageMetricsProvider
{
  public readonly fuenteDatos = "ESTIMADO_LOCAL" as const;

  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  public async listarObjetos(iglesiaId: string): Promise<RawStorageObject[]> {
    const objects: RawStorageObject[] = [];
    const matBucket =
      process.env["SUPABASE_MATERIALES_BUCKET"]?.trim() || "materiales";

    try {
      const mats = await this.prisma.$queryRaw<
        Array<{
          storage_path: string;
          tamano_bytes: number | null;
          formato: string;
          created_at: Date;
        }>
      >`
        SELECT storage_path, tamano_bytes, formato::text AS formato, created_at
        FROM materiales
        WHERE iglesia_id = ${iglesiaId}
          AND storage_path IS NOT NULL
      `;
      for (const m of mats) {
        const clean = m.storage_path.trim();
        if (!clean) continue;
        const parts = clean.split("/");
        objects.push({
          bucket: matBucket,
          path: clean,
          nombreArchivo: parts[parts.length - 1] || clean,
          bytes: Number(m.tamano_bytes ?? 0) || 0,
          mimeType:
            m.formato === "PDF"
              ? "application/pdf"
              : m.formato === "IMAGEN"
                ? "image/jpeg"
                : m.formato === "AUDIO"
                  ? "audio/mpeg"
                  : m.formato === "DOCX"
                    ? "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                    : null,
          creadoEn: m.created_at ? m.created_at.toISOString() : null
        });
      }
    } catch {
      // Fallback limpio si la tabla no existe en un entorno de prueba mínimo
    }

    try {
      const avatars = await this.prisma.$queryRaw<
        Array<{ avatar_url: string; created_at: Date }>
      >`
        SELECT avatar_url, created_at
        FROM usuarios
        WHERE iglesia_id = ${iglesiaId}
          AND avatar_url IS NOT NULL
          AND avatar_url LIKE '%/avatars/%'
      `;
      for (const a of avatars) {
        const idx = a.avatar_url.indexOf("/avatars/");
        const relPath =
          idx >= 0
            ? a.avatar_url.slice(idx + "/avatars/".length).split("?")[0] ?? ""
            : "";
        if (!relPath) continue;
        const parts = relPath.split("/");
        objects.push({
          bucket: "avatars",
          path: relPath,
          nombreArchivo: parts[parts.length - 1] || relPath,
          bytes: 85 * 1024, // estimación conservadora para avatares WebP locales
          mimeType: "image/webp",
          creadoEn: a.created_at ? a.created_at.toISOString() : null
        });
      }
    } catch {
      // Ignorar en entornos de prueba sin columna avatar_url
    }

    return objects;
  }

  public async eliminarObjeto(_bucket: string, _path: string): Promise<void> {
    // En modo local sin credenciales Supabase no existe objeto físico remoto.
  }
}
