import { Inject, Injectable, Logger, Optional } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import {
  AuditoriaAlertasService,
  esContenidoRn06
} from "./auditoria-alertas.service";
import {
  calcularCambiosInversosPreview,
  evaluarPuedeRevertirse
} from "./revertir-auditoria.service";

export interface RegistrarAuditoriaInput {
  usuarioId?: string | null;
  modulo?: string;
  accion: string;
  entidad: string;
  entidadId?: string | null;
  resumen: string;
  reversible?: boolean;
  snapshotAntes?: Record<string, unknown> | null;
  snapshotDespues?: Record<string, unknown> | null;
  diff?: Array<{ campo: string; antes: string; despues: string }>;
  metadata?: Record<string, unknown> | null;
}

export interface ConsultarAuditoriaInput {
  usuarioId?: string;
  accion?: string;
  entidad?: string;
  desde?: string;
  hasta?: string;
  q?: string;
  page?: number;
  limit?: number;
}

const CLAVES_SENSIBLES_SNAPSHOT = new Set([
  "password",
  "passwordhash",
  "password_hash",
  "endisciplina",
  "en_disciplina",
  "motivodisciplina",
  "motivo_disciplina",
  "fechainiciodisciplina",
  "fecha_inicio_disciplina",
  "notalevantamientodisciplina",
  "nota_levantamiento_disciplina",
  "fechalevantamientodisciplina",
  "fecha_levantamiento_disciplina",
  "suspendidapordisciplina",
  "suspendida_por_disciplina",
  "contenidocifrado",
  "contenido_cifrado",
  "tokencalendarioics",
  "token_calendario_ics"
]);

export function sanitizarSnapshotAuditoria(
  snapshot: Record<string, unknown> | null | undefined
): Record<string, unknown> | null {
  if (!snapshot || typeof snapshot !== "object") return null;
  const limpio: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(snapshot)) {
    const kLower = k.toLowerCase();
    if (CLAVES_SENSIBLES_SNAPSHOT.has(kLower) || esContenidoRn06(kLower)) {
      continue;
    }
    limpio[k] = v instanceof Date ? v.toISOString() : v;
  }
  return limpio;
}

@Injectable()
export class AuditoriaSistemaService {
  private readonly logger = new Logger(AuditoriaSistemaService.name);

  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Optional()
    @Inject(AuditoriaAlertasService)
    private readonly auditoriaAlertasService?: AuditoriaAlertasService
  ) {}

  public async registrar(
    input: RegistrarAuditoriaInput
  ): Promise<string | null> {
    try {
      // Blindaje absoluto RN-06: nunca registrar contenido o entidades confidenciales/disciplina
      if (
        esContenidoRn06(input.entidad) ||
        esContenidoRn06(input.accion) ||
        esContenidoRn06(input.modulo)
      ) {
        return null;
      }

      const reversible = Boolean(
        input.reversible ??
          (input.metadata && typeof input.metadata.reversible === "boolean"
            ? input.metadata.reversible
            : false)
      );

      const snapshotAntesLimpio = sanitizarSnapshotAuditoria(
        input.snapshotAntes ??
          (input.metadata?.snapshotAntes as Record<string, unknown> | undefined)
      );
      const snapshotDespuesLimpio = sanitizarSnapshotAuditoria(
        input.snapshotDespues ??
          (input.metadata?.snapshotDespues as
            | Record<string, unknown>
            | undefined)
      );

      const metadataBase: Record<string, unknown> = {
        ...(input.metadata ?? {})
      };
      if (input.modulo) metadataBase.modulo = input.modulo;
      if (reversible || "reversible" in metadataBase) {
        metadataBase.reversible = reversible;
      }
      if (snapshotAntesLimpio) metadataBase.snapshotAntes = snapshotAntesLimpio;
      if (snapshotDespuesLimpio) {
        metadataBase.snapshotDespues = snapshotDespuesLimpio;
      }
      if (input.diff && input.diff.length > 0) {
        metadataBase.diff = input.diff;
        if (!Array.isArray(metadataBase.cambios)) {
          metadataBase.cambios = input.diff;
        }
      } else if (
        Array.isArray(metadataBase.cambios) &&
        !Array.isArray(metadataBase.diff)
      ) {
        metadataBase.diff = metadataBase.cambios;
      }

      // Nunca persistir claves sensibles en metadata plana
      delete metadataBase.password;
      delete metadataBase.passwordHash;
      delete metadataBase.password_hash;

      const tieneMetadata = Object.keys(metadataBase).length > 0;

      const creado = await this.prisma.auditoriaSistemaRecord.create({
        data: {
          usuarioId: input.usuarioId ?? null,
          accion: input.accion.slice(0, 80),
          entidad: input.entidad.slice(0, 60),
          entidadId: input.entidadId ? input.entidadId.slice(0, 64) : null,
          resumen: input.resumen,
          reversible,
          metadata: tieneMetadata
            ? (metadataBase as Prisma.InputJsonValue)
            : undefined
        },
        select: { id: true, createdAt: true }
      });

      this.auditoriaAlertasService?.despacharEnSegundoPlano({
        id: creado.id,
        accion: input.accion,
        entidad: input.entidad,
        entidadId: input.entidadId ?? null,
        resumen: input.resumen,
        actorUsuarioId: input.usuarioId ?? null,
        createdAt: creado.createdAt
      });

      return creado.id;
    } catch (error) {
      this.logger.warn(
        `No se pudo registrar auditoría (${input.accion}): ${error instanceof Error ? error.message : String(error)}`
      );
      return null;
    }
  }

  public async consultar(params: ConsultarAuditoriaInput) {
    const page = Math.max(1, Math.floor(params.page ?? 1));
    const limit = Math.max(1, Math.min(100, Math.floor(params.limit ?? 20)));
    const skip = (page - 1) * limit;

    const where: Prisma.AuditoriaSistemaRecordWhereInput = {};

    if (params.usuarioId?.trim()) {
      where.usuarioId = params.usuarioId.trim();
    }
    if (params.accion?.trim()) {
      where.accion = params.accion.trim();
    }
    if (params.entidad?.trim()) {
      where.entidad = params.entidad.trim();
    }
    if (params.q?.trim()) {
      where.resumen = {
        contains: params.q.trim(),
        mode: "insensitive"
      };
    }

    if (params.desde?.trim() || params.hasta?.trim()) {
      const createdAt: Prisma.DateTimeFilter = {};
      if (params.desde?.trim()) {
        const d = new Date(`${params.desde.trim()}T00:00:00-03:00`);
        if (!Number.isNaN(d.getTime())) createdAt.gte = d;
      }
      if (params.hasta?.trim()) {
        const h = new Date(`${params.hasta.trim()}T23:59:59.999-03:00`);
        if (!Number.isNaN(h.getTime())) createdAt.lte = h;
      }
      if (createdAt.gte || createdAt.lte) {
        where.createdAt = createdAt;
      }
    }

    const [total, rows] = await Promise.all([
      this.prisma.auditoriaSistemaRecord.count({ where }),
      this.prisma.auditoriaSistemaRecord.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip,
        take: limit,
        include: {
          usuario: {
            select: { id: true, email: true, rol: true }
          }
        }
      })
    ]);

    const revertidosPorIds = Array.from(
      new Set(
        rows
          .map((r) => r.revertidoPorUsuarioId)
          .filter((id): id is string => Boolean(id))
      )
    );
    const eventosReversionIds = Array.from(
      new Set(
        rows
          .map((r) => r.eventoReversionId)
          .filter((id): id is string => Boolean(id))
      )
    );

    const [usuariosReversion, eventosReversion] = await Promise.all([
      revertidosPorIds.length > 0 && this.prisma.usuarioRecord?.findMany
        ? this.prisma.usuarioRecord.findMany({
            where: { id: { in: revertidosPorIds } },
            select: { id: true, email: true }
          })
        : Promise.resolve([]),
      eventosReversionIds.length > 0
        ? this.prisma.auditoriaSistemaRecord.findMany({
            where: { id: { in: eventosReversionIds } },
            select: { id: true, metadata: true }
          })
        : Promise.resolve([])
    ]);

    const emailPorUsuarioId = new Map<string, string>(
      usuariosReversion.map((u) => [u.id, u.email])
    );
    const motivoPorEventoRevId = new Map<string, string>();
    for (const ev of eventosReversion) {
      const m =
        ev.metadata && typeof ev.metadata === "object"
          ? (ev.metadata as Record<string, unknown>).motivo
          : null;
      if (typeof m === "string" && m.trim()) {
        motivoPorEventoRevId.set(ev.id, m.trim());
      }
    }

    return {
      total,
      page,
      limit,
      items: rows.map((r) => {
        const meta = (r.metadata as Record<string, unknown> | null) ?? null;
        const puedeRevertirse = evaluarPuedeRevertirse({
          accion: r.accion,
          entidad: r.entidad,
          entidadId: r.entidadId,
          revertido: Boolean(r.revertido),
          metadata: meta
        });
        return {
          id: r.id,
          usuarioId: r.usuarioId,
          usuarioEmail: r.usuario?.email ?? "Sistema",
          usuarioRol: r.usuario?.rol ?? null,
          accion: r.accion,
          entidad: r.entidad,
          entidadId: r.entidadId,
          resumen: r.resumen,
          metadata: meta,
          reversible: Boolean(r.reversible),
          puedeRevertirse,
          cambiosInversos: puedeRevertirse
            ? calcularCambiosInversosPreview(meta)
            : [],
          revertido: Boolean(r.revertido),
          revertidoEn: r.revertidoEn ? r.revertidoEn.toISOString() : null,
          revertidoPorUsuarioId: r.revertidoPorUsuarioId ?? null,
          revertidoPorEmail: r.revertidoPorUsuarioId
            ? (emailPorUsuarioId.get(r.revertidoPorUsuarioId) ?? null)
            : null,
          eventoReversionId: r.eventoReversionId ?? null,
          motivoReversion: r.eventoReversionId
            ? (motivoPorEventoRevId.get(r.eventoReversionId) ?? null)
            : null,
          createdAt: r.createdAt.toISOString()
        };
      })
    };
  }
}
