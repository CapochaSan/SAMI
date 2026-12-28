import {
  ConflictException,
  Inject,
  Injectable,
  Optional
} from "@nestjs/common";
import {
  EliminarArchivoHuerfanoInputDto,
  StorageAlertStateDto,
  StorageBucketMetricDto,
  StorageCategoryMetricDto,
  StorageFileCategoryDto,
  StorageHeavyFileDto,
  StorageMonitorResponseDto
} from "@sami/contracts";
import { AuditoriaSistemaService } from "../audit/auditoria-sistema.service";
import { AuthenticatedUser } from "../auth/jwt.strategy";
import { PrismaService } from "../prisma/prisma.service";
import { RawStorageObject } from "./storage-metrics.port";
import {
  LocalStorageMetricsFallbackAdapter,
  SupabaseStorageMetricsAdapter,
  tieneCredencialesSupabaseStorage
} from "./supabase-storage-metrics.adapter";

const CACHE_TTL_MS = 60_000;

interface CacheEntry {
  expiresAt: number;
  data: StorageMonitorResponseDto;
}

export function clasificarCategoriaArchivo(
  nombreArchivo: string,
  mimeType?: string | null
): StorageFileCategoryDto {
  const mime = (mimeType ?? "").toLowerCase();
  const ext = (nombreArchivo.split(".").pop() ?? "").toLowerCase();

  if (mime.includes("pdf") || ext === "pdf") return "PDF";
  if (
    mime.startsWith("image/") ||
    ["jpg", "jpeg", "png", "webp", "gif", "svg"].includes(ext)
  ) {
    return "IMAGEN";
  }
  if (
    mime.startsWith("audio/") ||
    ["mp3", "m4a", "wav", "ogg", "aac", "flac"].includes(ext)
  ) {
    return "AUDIO";
  }
  if (
    mime.includes("word") ||
    mime.includes("document") ||
    mime.includes("sheet") ||
    mime.includes("presentation") ||
    ["doc", "docx", "xls", "xlsx", "ppt", "pptx", "txt", "csv"].includes(ext)
  ) {
    return "DOCUMENTO";
  }
  return "OTRO";
}

export function calcularEstadoAlerta(porcentaje: number): StorageAlertStateDto {
  if (porcentaje >= 90) return "CRITICO";
  if (porcentaje >= 75) return "ADVERTENCIA";
  return "NORMAL";
}

@Injectable()
export class StorageMonitorService {
  private readonly cache = new Map<string, CacheEntry>();

  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(SupabaseStorageMetricsAdapter)
    private readonly supabaseAdapter: SupabaseStorageMetricsAdapter,
    @Inject(LocalStorageMetricsFallbackAdapter)
    private readonly localAdapter: LocalStorageMetricsFallbackAdapter,
    @Optional()
    @Inject(AuditoriaSistemaService)
    private readonly auditoria?: AuditoriaSistemaService
  ) {}

  private seleccionarProvider() {
    return tieneCredencialesSupabaseStorage()
      ? this.supabaseAdapter
      : this.localAdapter;
  }

  public invalidarCache(iglesiaId?: string): void {
    if (iglesiaId) {
      this.cache.delete(iglesiaId);
    } else {
      this.cache.clear();
    }
  }

  public async obtenerMetricas(params: {
    iglesiaId: string;
    forceRefresh?: boolean;
  }): Promise<StorageMonitorResponseDto> {
    const now = Date.now();
    const cached = this.cache.get(params.iglesiaId);
    if (!params.forceRefresh && cached && cached.expiresAt > now) {
      return cached.data;
    }

    const provider = this.seleccionarProvider();
    const objetos: RawStorageObject[] = await provider.listarObjetos(
      params.iglesiaId
    );

    const limitMbRaw = Number(process.env["SUPABASE_STORAGE_LIMIT_MB"]);
    const limitMb =
      Number.isFinite(limitMbRaw) && limitMbRaw > 0 ? limitMbRaw : 1024;
    const limiteBytes = Math.round(limitMb * 1024 * 1024);

    // Enriquecimiento estrictamente operativo — jamás consulta notas confidenciales RN-06
    const matByPath = new Map<string, { id: string; titulo: string }>();
    try {
      const mats = await this.prisma.$queryRaw<
        Array<{ id: string; titulo: string; storage_path: string }>
      >`
        SELECT id, titulo, storage_path
        FROM materiales
        WHERE iglesia_id = ${params.iglesiaId}
          AND storage_path IS NOT NULL
      `;
      for (const m of mats) {
        matByPath.set(m.storage_path.trim(), { id: m.id, titulo: m.titulo });
      }
    } catch {
      // Tolerar en tests mínimos
    }

    const avatarPaths = new Map<string, { id: string; email: string }>();
    try {
      const users = await this.prisma.$queryRaw<
        Array<{ id: string; email: string; avatar_url: string }>
      >`
        SELECT id, email, avatar_url
        FROM usuarios
        WHERE avatar_url IS NOT NULL
          AND avatar_url LIKE '%/avatars/%'
      `;
      for (const u of users) {
        const idx = u.avatar_url.indexOf("/avatars/");
        if (idx >= 0) {
          const rel =
            u.avatar_url.slice(idx + "/avatars/".length).split("?")[0] ?? "";
          if (rel) avatarPaths.set(rel, { id: u.id, email: u.email });
        }
      }
    } catch {
      // Tolerar en tests mínimos
    }

    const usadoBytes = objetos.reduce((acc, o) => acc + Math.max(0, o.bytes), 0);
    const porcentajeUso =
      limiteBytes > 0
        ? Math.round((usadoBytes / limiteBytes) * 1000) / 10
        : 0;
    const estadoAlerta = calcularEstadoAlerta(porcentajeUso);

    // Desglose por bucket
    const bucketAgg = new Map<string, { count: number; bytes: number }>();
    // Desglose por tipo
    const typeAgg = new Map<
      StorageFileCategoryDto,
      { count: number; bytes: number }
    >();

    const enriquecidos: StorageHeavyFileDto[] = [];

    for (const o of objetos) {
      const b = bucketAgg.get(o.bucket) ?? { count: 0, bytes: 0 };
      b.count += 1;
      b.bytes += o.bytes;
      bucketAgg.set(o.bucket, b);

      const cat = clasificarCategoriaArchivo(o.nombreArchivo, o.mimeType);
      const t = typeAgg.get(cat) ?? { count: 0, bytes: 0 };
      t.count += 1;
      t.bytes += o.bytes;
      typeAgg.set(cat, t);

      const matRef = matByPath.get(o.path);
      const avatarRef = avatarPaths.get(o.path);
      let vinculo: StorageHeavyFileDto["vinculo"];
      if (matRef) {
        vinculo = {
          tipo: "MATERIAL",
          entidadId: matRef.id,
          titulo: matRef.titulo
        };
      } else if (avatarRef) {
        vinculo = {
          tipo: "AVATAR",
          entidadId: avatarRef.id,
          titulo: `Avatar · ${avatarRef.email}`
        };
      } else if (o.path.toLowerCase().includes("logo")) {
        vinculo = { tipo: "LOGO", entidadId: null, titulo: "Logo institucional" };
      } else {
        vinculo = { tipo: "HUERFANO", entidadId: null, titulo: null };
      }

      enriquecidos.push({
        bucket: o.bucket,
        path: o.path,
        nombreArchivo: o.nombreArchivo,
        tipo: cat,
        bytes: o.bytes,
        creadoEn: o.creadoEn,
        vinculo
      });
    }

    const porBucket: StorageBucketMetricDto[] = Array.from(bucketAgg.entries())
      .map(([bucket, agg]) => ({
        bucket,
        cantidadArchivos: agg.count,
        bytes: agg.bytes,
        porcentajeDelTotal:
          usadoBytes > 0 ? Math.round((agg.bytes / usadoBytes) * 1000) / 10 : 0
      }))
      .sort((a, b) => b.bytes - a.bytes);

    const ordenTipos: StorageFileCategoryDto[] = [
      "PDF",
      "IMAGEN",
      "AUDIO",
      "DOCUMENTO",
      "OTRO"
    ];
    const porTipo: StorageCategoryMetricDto[] = ordenTipos
      .filter((cat) => typeAgg.has(cat))
      .map((categoria) => {
        const agg = typeAgg.get(categoria)!;
        return {
          categoria,
          cantidadArchivos: agg.count,
          bytes: agg.bytes,
          porcentajeDelTotal:
            usadoBytes > 0
              ? Math.round((agg.bytes / usadoBytes) * 1000) / 10
              : 0
        };
      })
      .sort((a, b) => b.bytes - a.bytes);

    const archivosMasPesados = enriquecidos
      .sort((a, b) => b.bytes - a.bytes)
      .slice(0, 20);

    const data: StorageMonitorResponseDto = {
      usadoBytes,
      limiteBytes,
      porcentajeUso,
      estadoAlerta,
      fuenteDatos: provider.fuenteDatos,
      medidoEn: new Date().toISOString(),
      porBucket,
      porTipo,
      archivosMasPesados
    };

    this.cache.set(params.iglesiaId, {
      expiresAt: now + CACHE_TTL_MS,
      data
    });

    return data;
  }

  public async eliminarArchivoHuerfano(
    usuario: AuthenticatedUser,
    input: EliminarArchivoHuerfanoInputDto
  ): Promise<{ ok: true; mensaje: string }> {
    const cleanPath = input.path.trim();
    const cleanBucket = input.bucket.trim();

    // Validar que el archivo no esté referenciado por ningún Material ni Avatar
    const mats = await this.prisma.$queryRaw<Array<{ id: string; titulo: string }>>`
      SELECT id, titulo FROM materiales WHERE storage_path = ${cleanPath} LIMIT 1
    `;
    if (mats.length > 0) {
      throw new ConflictException({
        statusCode: 409,
        message: `El archivo está en uso por el material "${mats[0]!.titulo}". Eliminalo desde la Biblioteca.`
      });
    }

    const avatarMatch = `%/${cleanBucket}/${cleanPath}%`;
    const users = await this.prisma.$queryRaw<Array<{ id: string; email: string }>>`
      SELECT id, email FROM usuarios WHERE avatar_url LIKE ${avatarMatch} LIMIT 1
    `;
    if (users.length > 0) {
      throw new ConflictException({
        statusCode: 409,
        message: `El archivo está en uso como foto de perfil de ${users[0]!.email}.`
      });
    }

    const provider = this.seleccionarProvider();
    await provider.eliminarObjeto(cleanBucket, cleanPath);
    this.invalidarCache();

    if (this.auditoria) {
      await this.auditoria.registrar({
        usuarioId: usuario.userId,
        modulo: "STORAGE",
        accion: "STORAGE_ARCHIVO_HUERFANO_ELIMINADO",
        entidad: "Storage",
        entidadId: `${cleanBucket}/${cleanPath}`,
        resumen: `Archivo huérfano eliminado de Storage (${cleanBucket}/${cleanPath})`,
        metadata: {
          bucket: cleanBucket,
          path: cleanPath,
          motivo: input.motivo
        }
      });
    }

    return {
      ok: true,
      mensaje: "Archivo huérfano eliminado correctamente."
    };
  }
}
