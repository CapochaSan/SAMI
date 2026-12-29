import {
  BadRequestException,
  Injectable,
  Logger,
  ServiceUnavailableException
} from "@nestjs/common";
import { existsSync } from "node:fs";
import { copyFile, mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import { resolve, sep } from "node:path";
import { ICampamentoMapaStoragePort } from "@sami/application";

export const MAX_MAPA_IMAGEN_BYTES = 8 * 1024 * 1024; // 8 MB
export const LOCAL_MAPAS_ROOT = resolve(
  process.cwd(),
  "uploads",
  "campamentos"
);

export interface ArchivoMapaSubido {
  originalname: string;
  mimetype: string;
  size: number;
  buffer: Buffer;
}

export interface ImagenMapaValidada {
  buffer: Buffer;
  contentType: "image/png" | "image/jpeg" | "image/webp";
  extension: "png" | "jpg" | "webp";
}

/**
 * Valida estrictamente la firma binaria real (magic bytes) de la imagen del plano del predio.
 * Acepta exclusivamente PNG, JPEG y WebP (máx. 8 MB).
 * Rechaza SVG, HTML, scripts o binarios disfrazados con MIME falsificado.
 */
export function validarArchivoImagenMapa(
  file?: ArchivoMapaSubido
): ImagenMapaValidada {
  if (!file || !file.buffer || file.size <= 0 || file.buffer.length <= 0) {
    throw new BadRequestException({
      statusCode: 400,
      message: "Debés seleccionar una imagen válida (PNG, JPG o WebP)."
    });
  }

  if (file.size > MAX_MAPA_IMAGEN_BYTES || file.buffer.length > MAX_MAPA_IMAGEN_BYTES) {
    throw new BadRequestException({
      statusCode: 400,
      message: "La imagen del mapa no puede superar los 8 MB."
    });
  }

  const buf = file.buffer;
  if (buf.length < 12) {
    throw new BadRequestException({
      statusCode: 400,
      message: "El archivo subido no es una imagen válida."
    });
  }

  // Rechazo explícito de SVG / XML / HTML embebido
  const headText = buf
    .subarray(0, Math.min(buf.length, 256))
    .toString("utf8")
    .trimStart()
    .toLowerCase();
  if (
    headText.startsWith("<svg") ||
    headText.startsWith("<?xml") ||
    headText.includes("<svg") ||
    headText.startsWith("<!doctype html") ||
    headText.startsWith("<html") ||
    headText.startsWith("<script")
  ) {
    throw new BadRequestException({
      statusCode: 400,
      message:
        "No se permiten archivos SVG ni documentos HTML/XML. Subí una imagen PNG, JPG o WebP."
    });
  }

  const esPng =
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a;
  if (esPng) {
    return { buffer: buf, contentType: "image/png", extension: "png" };
  }

  const esJpeg = buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  if (esJpeg) {
    return { buffer: buf, contentType: "image/jpeg", extension: "jpg" };
  }

  const esWebp =
    buf.subarray(0, 4).toString("ascii") === "RIFF" &&
    buf.subarray(8, 12).toString("ascii") === "WEBP";
  if (esWebp) {
    return { buffer: buf, contentType: "image/webp", extension: "webp" };
  }

  throw new BadRequestException({
    statusCode: 400,
    message:
      "Formato de archivo no válido. Solo se permiten imágenes reales PNG, JPG o WebP."
  });
}

function contentTypeDesdeExtension(ext: string): string {
  if (ext === "png") return "image/png";
  if (ext === "webp") return "image/webp";
  return "image/jpeg";
}

function extensionDesdePath(path: string): "png" | "jpg" | "webp" {
  const lower = path.toLowerCase();
  if (lower.endsWith(".png")) return "png";
  if (lower.endsWith(".webp")) return "webp";
  return "jpg";
}

@Injectable()
export class CampamentoMapaStorageAdapter implements ICampamentoMapaStoragePort {
  private readonly logger = new Logger(CampamentoMapaStorageAdapter.name);

  private getSupabaseConfig(): { url: string; key: string } | null {
    const url = process.env["SUPABASE_URL"]?.trim().replace(/\/+$/, "") ?? "";
    const key = process.env["SUPABASE_SERVICE_ROLE_KEY"]?.trim() ?? "";
    if (!url || !key) return null;
    return { url, key };
  }

  private getBucketsCandidatos(): string[] {
    const configured = process.env["SUPABASE_MAPAS_BUCKET"]?.trim();
    const list = [configured || "campamentos-mapas", "avatars"];
    return [...new Set(list)];
  }

  private buildLocalFilePath(campamentoId: string, fileName: string): string {
    const safeCamp = campamentoId.replace(/[^a-zA-Z0-9_-]/g, "");
    const safeFile = fileName.replace(/[^a-zA-Z0-9._-]/g, "");
    const full = resolve(LOCAL_MAPAS_ROOT, safeCamp, safeFile);
    if (!full.startsWith(LOCAL_MAPAS_ROOT + sep)) {
      throw new BadRequestException("Ruta de archivo inválida.");
    }
    return full;
  }

  public async subirImagenMapa(params: {
    campamentoId: string;
    buffer: Uint8Array;
    contentType: string;
    extension: string;
  }): Promise<{ url: string; path: string }> {
    const ext = params.extension.replace(/[^a-z0-9]/gi, "").toLowerCase() || "jpg";
    const fileName = `mapa-${Date.now()}.${ext}`;
    const cfg = this.getSupabaseConfig();

    if (cfg) {
      const objectPath = `campamentos/${params.campamentoId}/${fileName}`;
      for (const bucket of this.getBucketsCandidatos()) {
        const endpoint = `${cfg.url}/storage/v1/object/${bucket}/${objectPath}`;
        try {
          const res = await fetch(endpoint, {
            method: "POST",
            headers: {
              Authorization: `Bearer ${cfg.key}`,
              apikey: cfg.key,
              "Content-Type": params.contentType,
              "x-upsert": "true"
            },
            body: new Uint8Array(params.buffer)
          });
          if (res.ok) {
            return {
              url: `${cfg.url}/storage/v1/object/public/${bucket}/${objectPath}`,
              path: `${bucket}:${objectPath}`
            };
          }
          const detail = await res.text().catch(() => "");
          this.logger.warn(
            `Supabase Storage (${bucket}) respondió ${res.status} al subir mapa: ${detail}`
          );
        } catch (err) {
          this.logger.warn(
            `Error de red subiendo mapa a bucket ${bucket}: ${String(err)}`
          );
        }
      }
      throw new ServiceUnavailableException({
        statusCode: 503,
        message:
          "No pudimos guardar la imagen del mapa en Supabase Storage. Intentá nuevamente en unos minutos."
      });
    }

    // Fallback local en desarrollo (sin SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY)
    const dir = resolve(LOCAL_MAPAS_ROOT, params.campamentoId.replace(/[^a-zA-Z0-9_-]/g, ""));
    await mkdir(dir, { recursive: true });
    const full = this.buildLocalFilePath(params.campamentoId, fileName);
    await writeFile(full, params.buffer);
    const safeCamp = params.campamentoId.replace(/[^a-zA-Z0-9_-]/g, "");
    return {
      url: `/api/v1/campamentos/mapa-local/${safeCamp}/${fileName}`,
      path: `local:${safeCamp}/${fileName}`
    };
  }

  public async eliminarImagenMapa(
    storedPath: string | null | undefined
  ): Promise<void> {
    const clean = storedPath?.trim();
    if (!clean) return;

    const colonIdx = clean.indexOf(":");
    if (colonIdx <= 0) return;
    const prefix = clean.slice(0, colonIdx);
    const rel = clean.slice(colonIdx + 1);
    if (!rel) return;

    if (prefix === "local") {
      const [campId, fileName] = rel.split("/");
      if (!campId || !fileName) return;
      try {
        const full = this.buildLocalFilePath(campId, fileName);
        if (existsSync(full)) {
          await unlink(full);
        }
      } catch (err) {
        this.logger.warn(`No se pudo borrar mapa local ${rel}: ${String(err)}`);
      }
      return;
    }

    const cfg = this.getSupabaseConfig();
    if (!cfg) return;
    const endpoint = `${cfg.url}/storage/v1/object/${prefix}/${rel}`;
    try {
      const res = await fetch(endpoint, {
        method: "DELETE",
        headers: {
          Authorization: `Bearer ${cfg.key}`,
          apikey: cfg.key
        }
      });
      if (!res.ok && res.status !== 404) {
        this.logger.warn(
          `No se pudo eliminar imagen previa del mapa (${res.status}) en ${clean}`
        );
      }
    } catch (err) {
      this.logger.warn(
        `Error eliminando imagen previa del mapa en Storage: ${String(err)}`
      );
    }
  }

  public async copiarImagenMapa(params: {
    origenPath: string;
    destinoCampamentoId: string;
  }): Promise<{ url: string; path: string } | null> {
    const clean = params.origenPath?.trim();
    if (!clean) return null;
    const colonIdx = clean.indexOf(":");
    if (colonIdx <= 0) return null;
    const prefix = clean.slice(0, colonIdx);
    const rel = clean.slice(colonIdx + 1);
    const ext = extensionDesdePath(rel);
    const fileName = `mapa-${Date.now()}.${ext}`;

    if (prefix === "local") {
      const [origCamp, origFile] = rel.split("/");
      if (!origCamp || !origFile) return null;
      const srcFull = this.buildLocalFilePath(origCamp, origFile);
      if (!existsSync(srcFull)) return null;
      const safeDest = params.destinoCampamentoId.replace(/[^a-zA-Z0-9_-]/g, "");
      const destDir = resolve(LOCAL_MAPAS_ROOT, safeDest);
      await mkdir(destDir, { recursive: true });
      const destFull = this.buildLocalFilePath(safeDest, fileName);
      await copyFile(srcFull, destFull);
      return {
        url: `/api/v1/campamentos/mapa-local/${safeDest}/${fileName}`,
        path: `local:${safeDest}/${fileName}`
      };
    }

    const cfg = this.getSupabaseConfig();
    if (!cfg) {
      throw new Error("Supabase Storage no configurado para copiar mapa.");
    }

    const downloadEndpoint = `${cfg.url}/storage/v1/object/${prefix}/${rel}`;
    const res = await fetch(downloadEndpoint, {
      headers: {
        Authorization: `Bearer ${cfg.key}`,
        apikey: cfg.key
      }
    });
    if (!res.ok) {
      throw new Error(`No se pudo descargar la imagen origen (${res.status}).`);
    }
    const arr = await res.arrayBuffer();
    const buffer = Buffer.from(arr);

    return this.subirImagenMapa({
      campamentoId: params.destinoCampamentoId,
      buffer,
      contentType: contentTypeDesdeExtension(ext),
      extension: ext
    });
  }

  public async leerArchivoLocal(
    campamentoId: string,
    fileName: string
  ): Promise<{ buffer: Buffer; contentType: string } | null> {
    if (!/^mapa-\d+\.(png|jpg|webp)$/.test(fileName)) {
      return null;
    }
    const full = this.buildLocalFilePath(campamentoId, fileName);
    if (!existsSync(full)) return null;
    const buffer = await readFile(full);
    return {
      buffer,
      contentType: contentTypeDesdeExtension(extensionDesdePath(fileName))
    };
  }
}
