import { Inject, Injectable, Optional } from "@nestjs/common";
import type {
  AppPresenciaDto,
  EstadoPresenciaUsuarioDto,
  PresenciaActivaResponseDto,
  UsuarioPresenciaActivaDto
} from "@sami/contracts";
import { PrismaService } from "../prisma/prisma.service";

export const ONLINE_THRESHOLD_MS = 90_000;
export const DB_PERSIST_THROTTLE_MS = 180_000;
export const STALE_MEMORY_PRUNE_MS = 600_000;

interface RegistroPresencia {
  usuarioId: string;
  iglesiaId: string | null;
  app: AppPresenciaDto;
  lastSeenMs: number;
  lastDbPersistMs: number;
}

@Injectable()
export class PresenciaRegistryService {
  private readonly registros = new Map<string, RegistroPresencia>();

  constructor(
    @Optional()
    @Inject(PrismaService)
    private readonly prisma?: PrismaService
  ) {}

  private limpiarObsoletos(nowMs: number): void {
    for (const [id, reg] of this.registros.entries()) {
      if (nowMs - reg.lastSeenMs > STALE_MEMORY_PRUNE_MS) {
        this.registros.delete(id);
      }
    }
  }

  public async registrarHeartbeat(params: {
    usuarioId: string;
    iglesiaId: string | null;
    app?: AppPresenciaDto;
    nowMs?: number;
  }): Promise<{ persistioEnBd: boolean }> {
    const nowMs = params.nowMs ?? Date.now();
    const app: AppPresenciaDto = params.app ?? "SAMI";
    this.limpiarObsoletos(nowMs);

    const previo = this.registros.get(params.usuarioId);
    const debePersistir =
      !previo ||
      previo.lastDbPersistMs === 0 ||
      nowMs - previo.lastDbPersistMs >= DB_PERSIST_THROTTLE_MS;

    let persistioEnBd = false;

    if (debePersistir && this.prisma?.usuarioRecord?.update) {
      try {
        await this.prisma.usuarioRecord.update({
          where: { id: params.usuarioId },
          data: { lastSeenAt: new Date(nowMs) }
        });
        persistioEnBd = true;
      } catch {
        // La presencia nunca debe bloquear ni generar errores visibles
      }
    }

    this.registros.set(params.usuarioId, {
      usuarioId: params.usuarioId,
      iglesiaId: params.iglesiaId,
      app,
      lastSeenMs: nowMs,
      lastDbPersistMs: persistioEnBd
        ? nowMs
        : (previo?.lastDbPersistMs ?? 0)
    });

    return { persistioEnBd };
  }

  public obtenerEstadoUsuario(
    usuarioId: string,
    lastSeenAtDb?: Date | string | null,
    nowMs = Date.now()
  ): EstadoPresenciaUsuarioDto {
    this.limpiarObsoletos(nowMs);
    const reg = this.registros.get(usuarioId);
    const enMemoriaReciente =
      reg !== undefined && nowMs - reg.lastSeenMs <= ONLINE_THRESHOLD_MS;

    const dbIso =
      lastSeenAtDb instanceof Date
        ? lastSeenAtDb.toISOString()
        : typeof lastSeenAtDb === "string"
          ? lastSeenAtDb
          : null;
    const dbMs = dbIso ? Date.parse(dbIso) : Number.NaN;
    const memIso = reg ? new Date(reg.lastSeenMs).toISOString() : null;

    let lastSeenAt: string | null = dbIso;
    if (reg && (!Number.isFinite(dbMs) || reg.lastSeenMs >= dbMs)) {
      lastSeenAt = memIso;
    }

    return {
      enLinea: enMemoriaReciente,
      lastSeenAt,
      appActiva: enMemoriaReciente && reg ? reg.app : null
    };
  }

  public async listarActivosPorIglesia(
    iglesiaId: string,
    nowMs = Date.now()
  ): Promise<PresenciaActivaResponseDto> {
    this.limpiarObsoletos(nowMs);

    const candidatos: RegistroPresencia[] = [];
    for (const reg of this.registros.values()) {
      if (
        reg.iglesiaId === iglesiaId &&
        nowMs - reg.lastSeenMs <= ONLINE_THRESHOLD_MS
      ) {
        candidatos.push(reg);
      }
    }

    const medidoEn = new Date(nowMs).toISOString();
    if (candidatos.length === 0) {
      return {
        cantidadEnLinea: 0,
        umbralSegundos: Math.round(ONLINE_THRESHOLD_MS / 1000),
        medidoEn,
        usuariosEnLinea: []
      };
    }

    const ids = candidatos.map((c) => c.usuarioId);
    const perfilesMap = new Map<
      string,
      { email: string; rol: string; nombreCompleto: string }
    >();

    if (this.prisma?.usuarioRecord?.findMany) {
      const rows = await this.prisma.usuarioRecord.findMany({
        where: {
          id: { in: ids },
          iglesiaId,
          activo: true
        },
        select: {
          id: true,
          email: true,
          rol: true,
          persona: {
            select: {
              nombre: true,
              apellido: true
            }
          }
        }
      });

      for (const r of rows) {
        const nombreCompleto = r.persona
          ? `${r.persona.nombre} ${r.persona.apellido}`.trim()
          : r.email.split("@")[0] ?? r.email;
        perfilesMap.set(r.id, {
          email: r.email,
          rol: String(r.rol),
          nombreCompleto: nombreCompleto || r.email
        });
      }
    }

    const usuariosEnLinea: UsuarioPresenciaActivaDto[] = candidatos
      .filter((c) => (perfilesMap.size > 0 ? perfilesMap.has(c.usuarioId) : true))
      .sort((a, b) => b.lastSeenMs - a.lastSeenMs)
      .map((c) => {
        const p = perfilesMap.get(c.usuarioId);
        return {
          usuarioId: c.usuarioId,
          nombreCompleto: p?.nombreCompleto ?? c.usuarioId,
          email: p?.email ?? "",
          rol: p?.rol ?? "MIEMBRO",
          app: c.app,
          lastSeenAt: new Date(c.lastSeenMs).toISOString()
        };
      });

    return {
      cantidadEnLinea: usuariosEnLinea.length,
      umbralSegundos: Math.round(ONLINE_THRESHOLD_MS / 1000),
      medidoEn,
      usuariosEnLinea
    };
  }
}
