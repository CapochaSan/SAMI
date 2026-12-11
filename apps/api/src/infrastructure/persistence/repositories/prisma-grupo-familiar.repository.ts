import { Inject, Injectable } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { GrupoFamiliar, IGrupoFamiliarRepository } from "@sami/domain";
import { randomUUID } from "crypto";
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

    // Crear o actualizar integrantes (usando SQL parametrizado con CAST para soportar ESPOSO/ESPOSA)
    for (const integrante of grupo.integrantes) {
      const rol = integrante.rolFamiliar;
      const existente = actualesDb.find(
        (r) => r.personaId === integrante.personaId
      );
      if (existente) {
        await this.prisma.$executeRaw(Prisma.sql`
          UPDATE public.integrantes_familia
          SET rol_familiar = ${rol}::"RolFamiliarDb"
          WHERE id = ${existente.id}
        `);
      } else {
        const nuevoId = randomUUID();
        await this.prisma.$executeRaw(Prisma.sql`
          INSERT INTO public.integrantes_familia (
            id, grupo_familiar_id, persona_id, rol_familiar, fecha_vinculacion
          )
          VALUES (
            ${nuevoId},
            ${grupo.id},
            ${integrante.personaId},
            ${rol}::"RolFamiliarDb",
            ${integrante.fechaVinculacion}
          )
        `);
      }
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
