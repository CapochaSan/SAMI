import {
  Injectable,
  Logger,
  ServiceUnavailableException
} from "@nestjs/common";

const AVATARS_BUCKET = "avatars";
const MATERIALES_BUCKET =
  process.env["SUPABASE_MATERIALES_BUCKET"]?.trim() || "materiales";

interface SupabaseConfig {
  url: string;
  serviceRoleKey: string;
}

@Injectable()
export class SupabaseStorageService {
  private readonly logger = new Logger(SupabaseStorageService.name);

  private obtenerConfig(): SupabaseConfig {
    const rawUrl = process.env["SUPABASE_URL"]?.trim() ?? "";
    const serviceRoleKey =
      process.env["SUPABASE_SERVICE_ROLE_KEY"]?.trim() ?? "";

    if (!rawUrl || !serviceRoleKey) {
      throw new ServiceUnavailableException({
        statusCode: 503,
        message:
          "El almacenamiento de fotos de perfil no está configurado en el servidor (faltan SUPABASE_URL o SUPABASE_SERVICE_ROLE_KEY)."
      });
    }

    return {
      url: rawUrl.replace(/\/+$/, ""),
      serviceRoleKey
    };
  }

  public async subirAvatar(
    usuarioId: string,
    buffer: Buffer,
    contentType: string
  ): Promise<string> {
    const { url, serviceRoleKey } = this.obtenerConfig();
    const ruta = `usuarios/${usuarioId}/avatar-${Date.now()}.webp`;
    const endpoint = `${url}/storage/v1/object/${AVATARS_BUCKET}/${ruta}`;

    let res: Response;
    try {
      res = await fetch(endpoint, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${serviceRoleKey}`,
          apikey: serviceRoleKey,
          "Content-Type": contentType,
          "x-upsert": "true"
        },
        body: new Uint8Array(buffer)
      });
    } catch (error) {
      this.logger.error(
        `Error de red subiendo avatar a Supabase Storage: ${String(error)}`
      );
      throw new ServiceUnavailableException({
        statusCode: 503,
        message:
          "No pudimos conectarnos con Supabase Storage para guardar tu foto de perfil."
      });
    }

    if (!res.ok) {
      const detalle = await res.text().catch(() => "");
      this.logger.error(
        `Supabase Storage respondió ${res.status} al subir avatar: ${detalle}`
      );
      throw new ServiceUnavailableException({
        statusCode: 503,
        message:
          "No pudimos guardar la foto en Supabase Storage. Verificá que el bucket público 'avatars' exista."
      });
    }

    return `${url}/storage/v1/object/public/${AVATARS_BUCKET}/${ruta}`;
  }

  public async eliminarAvatarPorUrl(
    avatarUrl: string | null | undefined
  ): Promise<void> {
    const limpia = avatarUrl?.trim();
    if (!limpia) return;

    const rawUrl = process.env["SUPABASE_URL"]?.trim().replace(/\/+$/, "") ?? "";
    const serviceRoleKey =
      process.env["SUPABASE_SERVICE_ROLE_KEY"]?.trim() ?? "";

    if (!rawUrl || !serviceRoleKey) {
      return;
    }

    const prefijoPublico = `${rawUrl}/storage/v1/object/public/${AVATARS_BUCKET}/`;
    if (!limpia.startsWith(prefijoPublico)) {
      return;
    }

    const rutaConQuery = limpia.slice(prefijoPublico.length);
    const ruta = decodeURIComponent(rutaConQuery.split("?")[0] ?? "");
    if (!ruta) return;

    const endpoint = `${rawUrl}/storage/v1/object/${AVATARS_BUCKET}/${ruta}`;
    try {
      const res = await fetch(endpoint, {
        method: "DELETE",
        headers: {
          Authorization: `Bearer ${serviceRoleKey}`,
          apikey: serviceRoleKey
        }
      });
      if (!res.ok && res.status !== 404) {
        this.logger.warn(
          `No se pudo eliminar el avatar previo (${res.status}) en ${ruta}`
        );
      }
    } catch (error) {
      this.logger.warn(
        `Error eliminando avatar previo en Supabase Storage: ${String(error)}`
      );
    }
  }

  public async subirMaterialPrivado(params: {
    iglesiaId: string;
    materialId: string;
    buffer: Buffer;
    contentType: string;
    extension: string;
  }): Promise<{ storagePath: string }> {
    const { url, serviceRoleKey } = this.obtenerConfig();
    const extLimpia = params.extension.replace(/[^a-z0-9]/gi, "").toLowerCase() || "bin";
    const storagePath = `iglesias/${params.iglesiaId}/${params.materialId}-${Date.now()}.${extLimpia}`;
    const endpoint = `${url}/storage/v1/object/${MATERIALES_BUCKET}/${storagePath}`;

    let res: Response;
    try {
      res = await fetch(endpoint, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${serviceRoleKey}`,
          apikey: serviceRoleKey,
          "Content-Type": params.contentType,
          "x-upsert": "true"
        },
        body: new Uint8Array(params.buffer)
      });
    } catch (error) {
      this.logger.error(
        `Error de red subiendo material a Supabase Storage: ${String(error)}`
      );
      throw new ServiceUnavailableException({
        statusCode: 503,
        message:
          "No pudimos conectarnos con Supabase Storage para subir el material."
      });
    }

    if (!res.ok) {
      const detalle = await res.text().catch(() => "");
      this.logger.error(
        `Supabase Storage respondió ${res.status} al subir material: ${detalle}`
      );
      throw new ServiceUnavailableException({
        statusCode: 503,
        message:
          "No pudimos guardar el archivo en Supabase Storage. Verificá que el bucket privado 'materiales' exista."
      });
    }

    return { storagePath };
  }

  public async crearUrlFirmadaMaterial(
    storagePath: string,
    expiresInSeconds = 900
  ): Promise<string | null> {
    const limpia = storagePath?.trim();
    if (!limpia) return null;

    const rawUrl = process.env["SUPABASE_URL"]?.trim().replace(/\/+$/, "") ?? "";
    const serviceRoleKey =
      process.env["SUPABASE_SERVICE_ROLE_KEY"]?.trim() ?? "";

    if (!rawUrl || !serviceRoleKey) {
      return null;
    }

    const endpoint = `${rawUrl}/storage/v1/object/sign/${MATERIALES_BUCKET}/${limpia}`;
    try {
      const res = await fetch(endpoint, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${serviceRoleKey}`,
          apikey: serviceRoleKey,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({ expiresIn: expiresInSeconds })
      });
      if (!res.ok) {
        this.logger.warn(
          `No se pudo generar URL firmada (${res.status}) para ${limpia}`
        );
        return null;
      }
      const data = (await res.json()) as { signedURL?: string; signedUrl?: string };
      const rel = data.signedURL ?? data.signedUrl ?? "";
      if (!rel) return null;
      if (rel.startsWith("http://") || rel.startsWith("https://")) {
        return rel;
      }
      return `${rawUrl}/storage/v1${rel.startsWith("/") ? rel : `/${rel}`}`;
    } catch (error) {
      this.logger.warn(
        `Error generando URL firmada para ${limpia}: ${String(error)}`
      );
      return null;
    }
  }

  public async eliminarMaterialPrivado(
    storagePath: string | null | undefined
  ): Promise<void> {
    const limpia = storagePath?.trim();
    if (!limpia) return;

    const rawUrl = process.env["SUPABASE_URL"]?.trim().replace(/\/+$/, "") ?? "";
    const serviceRoleKey =
      process.env["SUPABASE_SERVICE_ROLE_KEY"]?.trim() ?? "";

    if (!rawUrl || !serviceRoleKey) {
      return;
    }

    const endpoint = `${rawUrl}/storage/v1/object/${MATERIALES_BUCKET}/${limpia}`;
    try {
      const res = await fetch(endpoint, {
        method: "DELETE",
        headers: {
          Authorization: `Bearer ${serviceRoleKey}`,
          apikey: serviceRoleKey
        }
      });
      if (!res.ok && res.status !== 404) {
        this.logger.warn(
          `No se pudo eliminar el material (${res.status}) en ${limpia}`
        );
      }
    } catch (error) {
      this.logger.warn(
        `Error eliminando material en Supabase Storage: ${String(error)}`
      );
    }
  }
}
