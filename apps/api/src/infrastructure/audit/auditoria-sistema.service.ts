import { Inject, Injectable, Logger } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";

export interface RegistrarAuditoriaInput {
  usuarioId?: string | null;
  accion: string;
  entidad: string;
  entidadId?: string | null;
  resumen: string;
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

@Injectable()
export class AuditoriaSistemaService {
  private readonly logger = new Logger(AuditoriaSistemaService.name);

  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService
  ) {}

  public async registrar(input: RegistrarAuditoriaInput): Promise<void> {
    try {
      // Blindaje RN-06: nunca registrar contenido o entidades confidenciales/disciplina
      const entidadLower = input.entidad.toLowerCase();
      if (
        entidadLower.includes("confidencial") ||
        entidadLower.includes("disciplina") ||
        entidadLower.includes("proceso")
      ) {
        return;
      }

      await this.prisma.auditoriaSistemaRecord.create({
        data: {
          usuarioId: input.usuarioId ?? null,
          accion: input.accion.slice(0, 80),
          entidad: input.entidad.slice(0, 60),
          entidadId: input.entidadId ? input.entidadId.slice(0, 64) : null,
          resumen: input.resumen,
          metadata: input.metadata
            ? (input.metadata as Prisma.InputJsonValue)
            : undefined
        }
      });
    } catch (error) {
      this.logger.warn(
        `No se pudo registrar auditoría (${input.accion}): ${error instanceof Error ? error.message : String(error)}`
      );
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

    return {
      total,
      page,
      limit,
      items: rows.map((r) => ({
        id: r.id,
        usuarioId: r.usuarioId,
        usuarioEmail: r.usuario?.email ?? "Sistema",
        usuarioRol: r.usuario?.rol ?? null,
        accion: r.accion,
        entidad: r.entidad,
        entidadId: r.entidadId,
        resumen: r.resumen,
        metadata: r.metadata ?? null,
        createdAt: r.createdAt.toISOString()
      }))
    };
  }
}
