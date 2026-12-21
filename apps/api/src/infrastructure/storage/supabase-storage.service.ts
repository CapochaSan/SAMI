import {
  Injectable,
  Logger,
  ServiceUnavailableException
} from "@nestjs/common";

const AVATARS_BUCKET = "avatars";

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
}
