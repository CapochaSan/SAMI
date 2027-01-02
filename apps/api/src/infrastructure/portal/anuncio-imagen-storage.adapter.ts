import {
  BadRequestException,
  Injectable,
  Logger,
  ServiceUnavailableException
} from "@nestjs/common";
import { existsSync } from "node:fs";
import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import { resolve, sep } from "node:path";

export const MAX_ANUNCIO_IMAGEN_BYTES = 5 * 1024 * 1024; // 5 MB
export const LOCAL_ANUNCIOS_ROOT = resolve(
  process.cwd(),
  "uploads",
  "anuncios"
);

export interface ArchivoAnuncioSubido {
  originalname: string;
  mimetype: string;
  size: number;
  buffer: Buffer;
}

export interface ImagenAnuncioValidada {
  buffer: Buffer;
  contentType: "image/png" | "image/jpeg" | "image/webp";
  extension: "png" | "jpg" | "webp";
}

/**
 * Valida estrictamente la firma binaria real (magic bytes) de imágenes de anuncios.
 * Acepta exclusivamente PNG, JPEG y WebP (máx. 5 MB).
 * Rechaza SVG, HTML, XML o cualquier binario no válido.
 */
export function validarArchivoImagenAnuncio(
  file?: ArchivoAnuncioSubido
): ImagenAnuncioValidada {
  if (!file || !file.buffer || file.size <= 0 || file.buffer.length <= 0) {
    throw new BadRequestException({
      statusCode: 400,
      message: "Debés seleccionar una imagen válida (PNG, JPG o WebP)."
    });
  }

  if (
    file.size > MAX_ANUNCIO_IMAGEN_BYTES ||
    file.buffer.length > MAX_ANUNCIO_IMAGEN_BYTES
  ) {
    throw new BadRequestException({
      statusCode: 400,
      message: "La imagen del anuncio no puede superar los 5 MB."
    });
  }

  const buf = file.buffer;
  if (buf.length < 12) {
    throw new BadRequestException({
      statusCode: 400,
      message: "El archivo subido no es una imagen válida."
    });
  }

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
export class AnuncioImagenStorageAdapter {
  private readonly logger = new Logger(AnuncioImagenStorageAdapter.name);

  private getSupabaseConfig(): { url: string; key: string } | null {
    const url = process.env["SUPABASE_URL"]?.trim().replace(/\/+$/, "") ?? "";
    const key = process.env["SUPABASE_SERVICE_ROLE_KEY"]?.trim() ?? "";
    if (!url || !key) return null;
    return { url, key };
  }

  private getBucketsCandidatos(): string[] {
    const configured = process.env["SUPABASE_ANUNCIOS_BUCKET"]?.trim();
    const list = [configured || "anuncios-portal", "avatars"];
    return [...new Set(list)];
  }

  private buildLocalFilePath(anuncioId: string, fileName: string): string {
    const safeId = anuncioId.replace(/[^a-zA-Z0-9_-]/g, "");
    const safeFile = fileName.replace(/[^a-zA-Z0-9._-]/g, "");
    const full = resolve(LOCAL_ANUNCIOS_ROOT, safeId, safeFile);
    if (!full.startsWith(LOCAL_ANUNCIOS_ROOT + sep)) {
      throw new BadRequestException("Ruta de archivo inválida.");
    }
    return full;
  }

  public async subirImagen(params: {
    anuncioId: string;
    variante: "web" | "mobile";
    buffer: Uint8Array;
    contentType: string;
    extension: string;
  }): Promise<{ url: string; path: string }> {
    const ext = params.extension.replace(/[^a-z0-9]/gi, "").toLowerCase() || "jpg";
    const fileName = `${params.variante}-${Date.now()}.${ext}`;
    const cfg = this.getSupabaseConfig();

    if (cfg) {
      const objectPath = `anuncios/${params.anuncioId}/${fileName}`;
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
            `Supabase Storage (${bucket}) respondió ${res.status} al subir imagen de anuncio: ${detail}`
          );
        } catch (err) {
          this.logger.warn(
            `Error de red subiendo imagen de anuncio a ${bucket}: ${String(err)}`
          );
        }
      }
      throw new ServiceUnavailableException({
        statusCode: 503,
        message:
          "No pudimos guardar la imagen del anuncio en Supabase Storage. Intentá nuevamente en unos minutos."
      });
    }

    const safeId = params.anuncioId.replace(/[^a-zA-Z0-9_-]/g, "");
    const dir = resolve(LOCAL_ANUNCIOS_ROOT, safeId);
    await mkdir(dir, { recursive: true });
    const full = this.buildLocalFilePath(safeId, fileName);
    await writeFile(full, params.buffer);
    return {
      url: `/api/v1/portal/anuncios/imagen-local/${safeId}/${fileName}`,
      path: `local:${safeId}/${fileName}`
    };
  }

  public async eliminarImagen(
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
      const [anuncioId, fileName] = rel.split("/");
      if (!anuncioId || !fileName) return;
      try {
        const full = this.buildLocalFilePath(anuncioId, fileName);
        if (existsSync(full)) {
          await unlink(full);
        }
      } catch (err) {
        this.logger.warn(`No se pudo borrar imagen local ${rel}: ${String(err)}`);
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
          `No se pudo eliminar imagen previa de anuncio (${res.status}) en ${clean}`
        );
      }
    } catch (err) {
      this.logger.warn(
        `Error eliminando imagen previa de anuncio en Storage: ${String(err)}`
      );
    }
  }

  public async leerArchivoLocal(
    anuncioId: string,
    fileName: string
  ): Promise<{ buffer: Buffer; contentType: string } | null> {
    if (!/^(web|mobile)-\d+\.(png|jpg|webp)$/.test(fileName)) {
      return null;
    }
    const full = this.buildLocalFilePath(anuncioId, fileName);
    if (!existsSync(full)) return null;
    const buffer = await readFile(full);
    return {
      buffer,
      contentType: contentTypeDesdeExtension(extensionDesdePath(fileName))
    };
  }
}
