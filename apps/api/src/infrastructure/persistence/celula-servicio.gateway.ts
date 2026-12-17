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
    const [cel, sub] = await Promise.all([
      this.prisma.integranteCelulaRecord.count({
        where: { personaId, activo: true, rolEnCelula: "ENCARGADO" }
      }),
      this.prisma.asignacionSubgrupoRecord.count({
        where: {
          personaId,
          activo: true,
          rol: { in: ["ENCARGADO_CLASE", "MAESTRO"] }
        }
      })
    ]);
    return cel + sub;
  }

  public async contarServicioSuspendido(personaId: string): Promise<number> {
    const [cel, sub] = await Promise.all([
      this.prisma.integranteCelulaRecord.count({
        where: { personaId, activo: false, suspendidaPorDisciplina: true }
      }),
      this.prisma.asignacionSubgrupoRecord.count({
        where: { personaId, activo: false, suspendidaPorDisciplina: true }
      })
    ]);
    return cel + sub;
  }

  public async suspenderServicio(personaId: string): Promise<number> {
    const [cel, sub] = await Promise.all([
      this.prisma.integranteCelulaRecord.updateMany({
        where: { personaId, activo: true, rolEnCelula: "ENCARGADO" },
        data: { activo: false, suspendidaPorDisciplina: true }
      }),
      this.prisma.asignacionSubgrupoRecord.updateMany({
        where: {
          personaId,
          activo: true,
          rol: { in: ["ENCARGADO_CLASE", "MAESTRO"] }
        },
        data: { activo: false, suspendidaPorDisciplina: true }
      })
    ]);
    return cel.count + sub.count;
  }

  public async finalizarServicio(personaId: string): Promise<number> {
    const [cel, sub] = await Promise.all([
      this.prisma.integranteCelulaRecord.updateMany({
        where: { personaId, activo: true, rolEnCelula: "ENCARGADO" },
        data: { activo: false, suspendidaPorDisciplina: false }
      }),
      this.prisma.asignacionSubgrupoRecord.updateMany({
        where: {
          personaId,
          activo: true,
          rol: { in: ["ENCARGADO_CLASE", "MAESTRO"] }
        },
        data: { activo: false, suspendidaPorDisciplina: false }
      })
    ]);
    return cel.count + sub.count;
  }

  public async restaurarServicio(personaId: string): Promise<number> {
    const [cel, sub] = await Promise.all([
      this.prisma.integranteCelulaRecord.updateMany({
        where: { personaId, activo: false, suspendidaPorDisciplina: true },
        data: { activo: true, suspendidaPorDisciplina: false }
      }),
      this.prisma.asignacionSubgrupoRecord.updateMany({
        where: { personaId, activo: false, suspendidaPorDisciplina: true },
        data: { activo: true, suspendidaPorDisciplina: false }
      })
    ]);
    return cel.count + sub.count;
  }
}
