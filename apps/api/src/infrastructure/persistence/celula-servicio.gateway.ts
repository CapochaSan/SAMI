import { Inject, Injectable } from "@nestjs/common";
import { IServicioCelulaGateway } from "@sami/application";
import { PrismaService } from "../prisma/prisma.service";

/**
 * Adaptador de infraestructura para el servicio en Células (rol ENCARGADO).
 * Los integrantes con rol ASISTENTE jamás se modifican por disciplina pastoral.
 */
@Injectable()
export class PrismaServicioCelulaGateway implements IServicioCelulaGateway {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  public async contarServicioActivo(personaId: string): Promise<number> {
    return this.prisma.integranteCelulaRecord.count({
      where: { personaId, activo: true, rolEnCelula: "ENCARGADO" }
    });
  }

  public async contarServicioSuspendido(personaId: string): Promise<number> {
    return this.prisma.integranteCelulaRecord.count({
      where: { personaId, activo: false, suspendidaPorDisciplina: true }
    });
  }

  public async suspenderServicio(personaId: string): Promise<number> {
    const res = await this.prisma.integranteCelulaRecord.updateMany({
      where: { personaId, activo: true, rolEnCelula: "ENCARGADO" },
      data: { activo: false, suspendidaPorDisciplina: true }
    });
    return res.count;
  }

  public async finalizarServicio(personaId: string): Promise<number> {
    const res = await this.prisma.integranteCelulaRecord.updateMany({
      where: { personaId, activo: true, rolEnCelula: "ENCARGADO" },
      data: { activo: false, suspendidaPorDisciplina: false }
    });
    return res.count;
  }

  public async restaurarServicio(personaId: string): Promise<number> {
    const res = await this.prisma.integranteCelulaRecord.updateMany({
      where: { personaId, activo: false, suspendidaPorDisciplina: true },
      data: { activo: true, suspendidaPorDisciplina: false }
    });
    return res.count;
  }
}
