import { Inject, Injectable } from "@nestjs/common";
import { EstadoTareaSeguimientoDb } from "@prisma/client";
import { ISeguimientoRepository, Seguimiento } from "@sami/domain";
import { PrismaService } from "../../prisma/prisma.service";
import { SeguimientoMapper } from "../mappers/seguimiento.mapper";
import { PrismaExecutor } from "./prisma-client.type";

@Injectable()
export class PrismaSeguimientoRepository implements ISeguimientoRepository {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaExecutor
  ) {}

  public async guardar(seguimiento: Seguimiento): Promise<void> {
    const data = SeguimientoMapper.aPersistencia(seguimiento);
    await this.prisma.seguimientoOperativo.upsert({
      where: { id: data.id },
      create: data,
      update: {
        estadoTarea: data.estadoTarea,
        nota: data.nota,
        estadoAnterior: data.estadoAnterior,
        estadoNuevo: data.estadoNuevo,
        fechaCompletado: data.fechaCompletado
      }
    });
  }

  public async buscarPorId(id: string): Promise<Seguimiento | null> {
    const registro = await this.prisma.seguimientoOperativo.findUnique({
      where: { id }
    });
    return registro ? SeguimientoMapper.aDominio(registro) : null;
  }

  public async listarPorPersona(personaId: string): Promise<Seguimiento[]> {
    const registros = await this.prisma.seguimientoOperativo.findMany({
      where: { personaId },
      orderBy: { fecha: "asc" }
    });
    return registros.map((r) => SeguimientoMapper.aDominio(r));
  }

  public async listarPorPersonas(personaIds: string[]): Promise<Seguimiento[]> {
    if (personaIds.length === 0) {
      return [];
    }
    const registros = await this.prisma.seguimientoOperativo.findMany({
      where: { personaId: { in: personaIds } },
      orderBy: { fecha: "asc" }
    });
    return registros.map((r) => SeguimientoMapper.aDominio(r));
  }

  public async listarPendientes(): Promise<Seguimiento[]> {
    const registros = await this.prisma.seguimientoOperativo.findMany({
      where: { estadoTarea: EstadoTareaSeguimientoDb.PENDIENTE },
      orderBy: { fecha: "asc" }
    });
    return registros.map((r) => SeguimientoMapper.aDominio(r));
  }
}
