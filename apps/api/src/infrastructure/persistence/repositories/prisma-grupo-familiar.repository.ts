import { Inject, Injectable } from "@nestjs/common";
import { GrupoFamiliar, IGrupoFamiliarRepository } from "@sami/domain";
import { PrismaService } from "../../prisma/prisma.service";
import { GrupoFamiliarMapper } from "../mappers/grupo-familiar.mapper";
import { PrismaExecutor } from "./prisma-client.type";

@Injectable()
export class PrismaGrupoFamiliarRepository
  implements IGrupoFamiliarRepository
{
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaExecutor
  ) {}

  public async guardar(grupo: GrupoFamiliar): Promise<void> {
    await this.prisma.grupoFamiliarRecord.upsert({
      where: { id: grupo.id },
      create: {
        id: grupo.id,
        apellidoFamilia: grupo.apellidoFamilia,
        notas: grupo.notas
      },
      update: {
        apellidoFamilia: grupo.apellidoFamilia,
        notas: grupo.notas
      }
    });

    const actualesDb = await this.prisma.integranteFamiliaRecord.findMany({
      where: { grupoFamiliarId: grupo.id }
    });

    const mapaDominio = new Map(
      grupo.integrantes.map((i) => [i.personaId, i])
    );

    // Eliminar desvinculados
    for (const reg of actualesDb) {
      if (!mapaDominio.has(reg.personaId)) {
        await this.prisma.integranteFamiliaRecord.delete({
          where: { id: reg.id }
        });
      }
    }

    // Crear o actualizar integrantes
    for (const integrante of grupo.integrantes) {
      await this.prisma.integranteFamiliaRecord.upsert({
        where: {
          grupoFamiliarId_personaId: {
            grupoFamiliarId: grupo.id,
            personaId: integrante.personaId
          }
        },
        create: {
          grupoFamiliarId: grupo.id,
          personaId: integrante.personaId,
          rolFamiliar: GrupoFamiliarMapper.rolADb(integrante.rolFamiliar),
          fechaVinculacion: integrante.fechaVinculacion
        },
        update: {
          rolFamiliar: GrupoFamiliarMapper.rolADb(integrante.rolFamiliar)
        }
      });
    }
  }

  public async buscarPorId(id: string): Promise<GrupoFamiliar | null> {
    const registro = await this.prisma.grupoFamiliarRecord.findUnique({
      where: { id },
      include: { integrantes: true }
    });
    return registro ? GrupoFamiliarMapper.aDominio(registro) : null;
  }

  public async buscarPorPersonaId(
    personaId: string
  ): Promise<GrupoFamiliar | null> {
    const registro = await this.prisma.grupoFamiliarRecord.findFirst({
      where: {
        integrantes: {
          some: { personaId }
        }
      },
      include: { integrantes: true }
    });
    return registro ? GrupoFamiliarMapper.aDominio(registro) : null;
  }

  public async listarTodos(): Promise<GrupoFamiliar[]> {
    const registros = await this.prisma.grupoFamiliarRecord.findMany({
      include: { integrantes: true },
      orderBy: { apellidoFamilia: "asc" }
    });
    return registros.map((r) => GrupoFamiliarMapper.aDominio(r));
  }

  public async eliminar(id: string): Promise<void> {
    await this.prisma.grupoFamiliarRecord.delete({ where: { id } });
  }
}
